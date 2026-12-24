/**
 * Auth store: sign in, unlock and lock, and the keys of the account.
 *
 * `account` and `hasPin` say which screen comes next (see useAuthRedirect):
 * - new:     no vault yet         -> setup
 * - legacy:  made before 1.2      -> PIN, then set a passphrase
 * - ready:   PIN on this device, or the passphrase on a new device
 * - unknown: the server did not answer -> try again, never setup
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../supabaseClient";
import EncryptionService from "../services/encryption";
import DatabaseService from "../services/database";
import type { UserProfile } from "../services/database";
import IndexedDBService from "../services/indexedDB";
import SecureMemoryService from "../services/secureMemory";
import RateLimiterService from "../services/rateLimiter";
import IntegrityCheckerService from "../services/integrityChecker";
import DeviceKeys from "../services/deviceKeys";
import {
  lockWithPassphrase,
  lockWithRecoveryCode,
  newVaultKey,
  openWithPassphrase,
  openWithRecoveryCode,
  sameKey,
  WrongSecretError,
} from "../services/vaultKey";
import { BiometricService } from "../services/biometric";
import { SoundService } from "../services/soundService";
import { NotificationType } from "../../types";

interface User {
  id: string;
  email: string;
  name?: string;
}

export type Account = "unknown" | "new" | "legacy" | "ready";

interface AuthState {
  user: User | null;
  isLoading: boolean;
  /** The vault key while unlocked */
  masterKey: Uint8Array | null;
  isUnlocked: boolean;
  deviceId: string;
  failedAttempts: number;
  lastActivity: number;
  autoLockMinutes: number;
  account: Account;
  /** On this device */
  hasPin: boolean;
  hasBiometric: boolean;
  /** Ask for a new passphrase: once for older accounts, or after recovery */
  protect: null | "upgrade" | "recovered";
  /** Ask for a PIN on this device, then offer the extras */
  deviceSetup: null | { isNewAccount: boolean };
}

interface AuthActions {
  signUp: (email: string, password: string) => Promise<{ requiresConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  lock: () => Promise<void>;
  /** Ask the server again which kind of account this is */
  loadAccount: () => Promise<void>;

  createVault: (name: string, passphrase: string, recoveryCode: string) => Promise<void>;
  setDevicePin: (pin: string) => Promise<void>;
  finishDeviceSetup: () => void;
  enableBiometric: () => Promise<void>;
  disableBiometric: () => Promise<void>;

  unlockWithPin: (pin: string) => Promise<void>;
  unlockWithBiometrics: () => Promise<void>;
  unlockWithPassphrase: (passphrase: string) => Promise<void>;
  unlockWithRecoveryCode: (code: string) => Promise<void>;

  startUpgrade: () => void;
  postponeUpgrade: () => void;
  protectVault: (passphrase: string, recoveryCode: string) => Promise<void>;
  /** Throws when the PIN is wrong */
  checkPin: (pin: string) => Promise<void>;
  changePin: (currentPin: string, newPin: string) => Promise<void>;
  changePassphrase: (pin: string, passphrase: string) => Promise<void>;
  changeRecoveryCode: (pin: string, recoveryCode: string) => Promise<void>;

  hydrate: () => Promise<void>;
  updateActivity: () => void;
  setAutoLockMinutes: (minutes: number) => void;
  updateUserProfile: (updates: Partial<User>) => void;
  checkNewDevice: () => Promise<boolean>;
}

const DEFAULT_SETTINGS = {
  auto_lock_minutes: 5,
  clipboard_clear_seconds: 30,
  theme: "dark",
  allow_screenshots: false,
};

const LOCKED = {
  masterKey: null,
  isUnlocked: false,
  protect: null,
  deviceSetup: null,
} as const;

const SIGNED_OUT = {
  ...LOCKED,
  user: null,
  isLoading: false,
  account: "unknown",
  hasPin: false,
  hasBiometric: false,
} as const;

export function accountOf(profile: UserProfile | null): Account {
  if (profile?.pin_verification) return "legacy";
  return profile?.passphrase_key ? "ready" : "new";
}

const deviceName = () => navigator.userAgent.substring(0, 50);

/** A slow network must not hold up an unlock that works on the device */
const atMost = <T>(ms: number, work: Promise<T>): Promise<T> =>
  Promise.race([
    work,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("The server is too slow")), ms)
    ),
  ]);

async function fetchProfile(userId: string): Promise<UserProfile | null> {
  try {
    return await DatabaseService.getUserProfile(userId);
  } catch (error) {
    console.error("Failed to load the profile:", error);
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
}

async function log(userId: string, action: string, details: string): Promise<void> {
  try {
    await IndexedDBService.logActivity(userId, action, details);
    if (navigator.onLine) await DatabaseService.logActivity(userId, action, details);
  } catch (error) {
    console.warn("Activity was not logged:", error);
  }
}

async function warnFailedAttempt(userId: string, method: string, count: number) {
  await log(userId, "FAILED_LOGIN", `Failed ${method} attempt #${count} from ${deviceName()}`);
  if (!navigator.onLine) return;
  try {
    const settings = await DatabaseService.getUserSettings(userId);
    if (!settings) return;
    const { default: notificationService } = await import("../services/notificationService");
    notificationService.sendNotification(
      userId,
      NotificationType.SECURITY,
      "Failed Login Attempt",
      `A failed ${method} attempt was detected from ${deviceName()}.`,
      settings.notifications
    );
  } catch { /* offline */ }
}

/** Read the saved locks back and open them, before anything depends on them */
async function verifyKeys(
  userId: string,
  vaultKey: Uint8Array,
  secrets: { passphrase?: string; recoveryCode?: string }
): Promise<void> {
  const profile = await fetchProfile(userId);
  const { passphrase, recoveryCode } = secrets;
  const opened = [
    passphrase && (await openWithPassphrase(profile!.passphrase_key!, passphrase, userId)),
    recoveryCode && (await openWithRecoveryCode(profile!.recovery_key!, recoveryCode, userId)),
  ];
  if (!opened.every((key) => !key || sameKey(key, vaultKey))) {
    throw new Error("The saved key does not match. Please try again.");
  }
}

export const useAuthStore = create<AuthState & AuthActions>()(
  persist(
    (set, get) => {
      const currentUser = () => {
        const { user } = get();
        if (!user) throw new Error("No user logged in");
        return user;
      };

      const currentKey = () => {
        const { masterKey } = get();
        if (!masterKey) throw new Error("Unlock your vault first");
        return masterKey;
      };

      /** Which keys this device has, and which kind of account it is */
      const readState = async (user: User, account: Account) => {
        const hasPin = await DeviceKeys.hasPin(user.id);
        const hasBiometric = await BiometricService.isEnabled(user.id);
        // With a PIN on the device, unlocking works without the server
        if (!hasPin) {
          account = await fetchProfile(user.id).then(accountOf, () => "unknown" as const);
        }
        return { ...LOCKED, user, account, hasPin, hasBiometric, isLoading: false };
      };

      /** Run `open`, and count it as a failed try only if the secret is wrong */
      const openKey = async (
        method: string,
        open: (user: User) => Promise<Uint8Array>
      ): Promise<Uint8Array> => {
        const user = currentUser();
        const limit = RateLimiterService.canAttempt(user.id);
        if (!limit.allowed) throw new Error(limit.reason || "Too many attempts");
        try {
          const key = await open(user);
          RateLimiterService.recordSuccessfulAttempt(user.id);
          return key;
        } catch (error) {
          if (!(error instanceof WrongSecretError)) throw error;
          RateLimiterService.recordFailedAttempt(user.id);
          const failedAttempts = get().failedAttempts + 1;
          set({ failedAttempts });
          void warnFailedAttempt(user.id, method, failedAttempts);
          const left = RateLimiterService.getRemainingAttempts(user.id);
          throw new WrongSecretError(`Wrong ${method}. ${left} attempts remaining.`);
        }
      };

      const confirmPin = (pin: string) =>
        openKey("PIN", (user) => DeviceKeys.openWithPin(user.id, pin));

      /** The vault key is open: load what the app needs, then let the user in */
      const finishUnlock = async (
        masterKey: Uint8Array,
        method: string,
        next: Partial<AuthState> = {}
      ) => {
        let user = currentUser();
        await IntegrityCheckerService.initialize(masterKey);
        IndexedDBService.setMasterKey(masterKey, user.id);

        let { account } = get();
        let settings = await IndexedDBService.getSettings(user.id).catch(() => null);
        if (navigator.onLine) {
          const [profile, saved] = await Promise.allSettled([
            atMost(5000, DatabaseService.getUserProfile(user.id)),
            atMost(5000, DatabaseService.getUserSettings(user.id)),
          ]);
          if (profile.status === "fulfilled" && profile.value) {
            account = accountOf(profile.value);
            const encryptedName = profile.value.name_encrypted;
            const name =
              encryptedName &&
              (await EncryptionService.decrypt(encryptedName, masterKey).catch(() => null));
            if (name) user = { ...user, name };
          }
          if (saved.status === "fulfilled") {
            settings = saved.value ?? DEFAULT_SETTINGS;
            if (!saved.value) {
              DatabaseService.saveUserSettings(user.id, DEFAULT_SETTINGS).catch(console.error);
            }
            await IndexedDBService.saveSettings(user.id, settings).catch(console.error);
          }
        }

        SoundService.playVaultUnlock();
        set({
          user,
          account,
          masterKey,
          isUnlocked: true,
          failedAttempts: 0,
          lastActivity: Date.now(),
          autoLockMinutes: settings?.auto_lock_minutes ?? 5,
          protect: account === "legacy" ? "upgrade" : null,
          deviceSetup: null,
          ...next,
        });

        // Not needed to enter, so a problem here must not stop the unlock
        void (async () => {
          await log(user.id, "LOGIN", `Vault unlocked via ${method} from ${deviceName()}`);
          await get().checkNewDevice();
          if (navigator.onLine) {
            const { useItemStore } = await import("./itemStore");
            await useItemStore.getState().loadItems();
          }
        })().catch((error) => console.error("After unlock:", error));
      };

      return {
        ...SIGNED_OUT,
        isLoading: true,
        deviceId: "",
        failedAttempts: 0,
        lastActivity: Date.now(),
        autoLockMinutes: 5,

        setAutoLockMinutes: (minutes) => set({ autoLockMinutes: minutes }),
        updateActivity: () => set({ lastActivity: Date.now() }),
        updateUserProfile: (updates) =>
          set((state) => ({
            user: state.user ? { ...state.user, ...updates } : null,
          })),

        // --- Sign in and out ---

        async signUp(email, password) {
          const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: appUrl },
          });
          const exists = "An account with this email already exists. Please sign in instead.";
          if (error) {
            throw /already (been )?registered/.test(error.message) ? new Error(exists) : error;
          }
          if (!data.user) throw new Error("Signup failed");
          // Supabase hides an existing email: no error, but no identity either
          if (data.user.identities?.length === 0) throw new Error(exists);
          if (!data.session) return { requiresConfirmation: true };

          set(await readState({ id: data.user.id, email: data.user.email! }, "unknown"));
          return { requiresConfirmation: false };
        },

        async signIn(email, password) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) {
            if (error.message === "Invalid login credentials") {
              throw new Error("Incorrect email or password. Please try again.");
            }
            if (error.message === "Email not confirmed") {
              throw new Error("Please confirm your email address before signing in. Check your inbox for the confirmation link.");
            }
            throw error;
          }
          if (!data.user) throw new Error("Login failed");

          const user = { id: data.user.id, email: data.user.email! };
          void log(user.id, "LOGIN", `User signed in from ${deviceName()}`);
          set(await readState(user, "unknown"));
        },

        async signOut() {
          const { user, masterKey } = get();
          if (masterKey) SecureMemoryService.secureWipe(masterKey);
          IntegrityCheckerService.clear();
          IndexedDBService.clearMasterKey();
          await DeviceKeys.clear();
          RateLimiterService.clearAll();
          if (user) await log(user.id, "LOGOUT", "User signed out");
          await supabase.auth.signOut();
          await IndexedDBService.clearAll();
          set(SIGNED_OUT);
        },

        async lock() {
          const { user, masterKey } = get();
          if (masterKey) SecureMemoryService.secureWipe(masterKey);
          IntegrityCheckerService.clear();
          IndexedDBService.clearMasterKey();
          set({ ...LOCKED, lastActivity: Date.now() });
          SoundService.playVaultLock();
          if (user) await log(user.id, "LOCK", "Vault locked");
        },

        async loadAccount() {
          set({ account: accountOf(await fetchProfile(currentUser().id)) });
        },

        // --- Setup ---

        async createVault(name, passphrase, recoveryCode) {
          const user = currentUser();
          let vaultKey: Uint8Array = newVaultKey();
          const lockedWithCode = () => lockWithRecoveryCode(vaultKey, recoveryCode, user.id);
          const lockedName = () => EncryptionService.encrypt(name, vaultKey);

          const created = await DatabaseService.createUserProfile(user.id, {
            passphrase_key: await lockWithPassphrase(vaultKey, passphrase, user.id),
            recovery_key: await lockedWithCode(),
            name_encrypted: await lockedName(),
          });
          if (!created) {
            // There is a vault already. It is ours if an earlier try saved it,
            // but the answer got lost. Then the same passphrase opens it.
            const profile = await fetchProfile(user.id);
            const account = accountOf(profile);
            try {
              if (account !== "ready") throw new WrongSecretError();
              vaultKey = await openWithPassphrase(profile!.passphrase_key!, passphrase, user.id);
            } catch (error) {
              if (!(error instanceof WrongSecretError)) throw error;
              set({ account });
              throw new Error("This account already has a vault. Please unlock it.");
            }
            await DatabaseService.updateVaultKeys(user.id, {
              recovery_key: await lockedWithCode(),
              name_encrypted: await lockedName(),
            });
          }
          await verifyKeys(user.id, vaultKey, { passphrase, recoveryCode });
          await finishUnlock(vaultKey, "new passphrase", {
            account: "ready",
            protect: null,
            deviceSetup: { isNewAccount: true },
          });
        },

        async setDevicePin(pin) {
          const { id } = currentUser();
          await DeviceKeys.savePin(id, pin, currentKey());
          if (!sameKey(await DeviceKeys.openWithPin(id, pin), currentKey())) {
            throw new Error("The PIN was not saved. Please try again.");
          }
          set({
            hasPin: true,
            deviceSetup: get().deviceSetup ?? { isNewAccount: false },
            lastActivity: Date.now(),
          });
          await log(id, "UPDATE", "PIN set on this device");
        },

        finishDeviceSetup: () => set({ deviceSetup: null, lastActivity: Date.now() }),

        async enableBiometric() {
          await BiometricService.enable(currentUser(), currentKey());
          set({ hasBiometric: true });
        },

        async disableBiometric() {
          await BiometricService.disable(currentUser().id);
          set({ hasBiometric: false });
        },

        // --- Unlock ---

        async unlockWithPin(pin) {
          const key = await openKey("PIN", async ({ id }) => {
            const { account, hasPin } = get();
            if (hasPin) {
              try {
                return await DeviceKeys.openWithPin(id, pin);
              } catch (error) {
                if (error instanceof WrongSecretError || account !== "legacy") throw error;
              }
            }

            // Accounts from before 1.2: the server still knows how to check the PIN
            const profile = await fetchProfile(id);
            if (accountOf(profile) !== "legacy") {
              set({ account: accountOf(profile), hasPin: false });
              throw new Error("Use your passphrase to unlock this device");
            }
            const oldKey = await EncryptionService.deriveMasterKey(pin, profile!.salt!);
            if (!(await EncryptionService.verifyPin(profile!.pin_verification!, oldKey))) {
              throw new WrongSecretError();
            }
            await DeviceKeys.savePin(id, pin, oldKey);
            set({ hasPin: true });
            return oldKey;
          });
          await finishUnlock(key, "PIN");
        },

        async unlockWithBiometrics() {
          const key = await openKey("biometric", ({ id }) => BiometricService.unlock(id));
          await finishUnlock(key, "biometrics");
        },

        async unlockWithPassphrase(passphrase) {
          const key = await openKey("passphrase", async ({ id }) => {
            const lock = (await fetchProfile(id))?.passphrase_key;
            if (!lock) throw new Error("This account has no passphrase yet");
            return openWithPassphrase(lock, passphrase, id);
          });
          await finishUnlock(key, "passphrase", { deviceSetup: { isNewAccount: false } });
        },

        async unlockWithRecoveryCode(code) {
          const key = await openKey("recovery code", async ({ id }) => {
            const lock = (await fetchProfile(id))?.recovery_key;
            if (!lock) throw new Error("This account has no recovery code yet");
            return openWithRecoveryCode(lock, code, id);
          });
          await finishUnlock(key, "recovery code", {
            protect: "recovered",
            deviceSetup: { isNewAccount: false },
          });
        },

        // --- Change the ways to unlock. The vault key and the data stay. ---

        startUpgrade: () => set({ protect: "upgrade" }),
        postponeUpgrade: () => {
          if (get().protect === "upgrade") set({ protect: null });
        },

        async protectVault(passphrase, recoveryCode) {
          const user = currentUser();
          // The vault can lock meanwhile, which wipes the shared key
          const vaultKey = currentKey().slice();
          try {
            if (get().protect === "upgrade") {
              const account = accountOf(await fetchProfile(user.id));
              if (account === "ready") {
                set({ account, protect: null });
                alert(
                  "You already set a passphrase on another device. That one stays valid. The passphrase and code you just made are not used."
                );
                return;
              }
            }
            await DatabaseService.updateVaultKeys(user.id, {
              passphrase_key: await lockWithPassphrase(vaultKey, passphrase, user.id),
              recovery_key: await lockWithRecoveryCode(vaultKey, recoveryCode, user.id),
            });
            await verifyKeys(user.id, vaultKey, { passphrase, recoveryCode });
            // Only now is it safe to remove the old way in
            await DatabaseService.removeServerPin(user.id);
            set({ account: "ready", protect: null, lastActivity: Date.now() });
            await log(user.id, "UPDATE", "Passphrase and recovery code set");
          } finally {
            vaultKey.fill(0);
          }
        },

        async checkPin(pin) {
          (await confirmPin(pin)).fill(0);
        },

        async changePin(currentPin, newPin) {
          const vaultKey = await confirmPin(currentPin);
          await DeviceKeys.savePin(currentUser().id, newPin, vaultKey);
          await log(currentUser().id, "UPDATE", "PIN changed on this device");
        },

        async changePassphrase(pin, passphrase) {
          const { id } = currentUser();
          const vaultKey = await confirmPin(pin);
          await DatabaseService.updateVaultKeys(id, {
            passphrase_key: await lockWithPassphrase(vaultKey, passphrase, id),
          });
          await verifyKeys(id, vaultKey, { passphrase });
          await log(id, "UPDATE", "Passphrase changed");
        },

        async changeRecoveryCode(pin, recoveryCode) {
          const { id } = currentUser();
          const vaultKey = await confirmPin(pin);
          await DatabaseService.updateVaultKeys(id, {
            recovery_key: await lockWithRecoveryCode(vaultKey, recoveryCode, id),
          });
          await verifyKeys(id, vaultKey, { recoveryCode });
          await log(id, "UPDATE", "Recovery code changed");
        },

        // --- Devices ---

        async checkNewDevice() {
          const { user } = get();
          if (!user) return false;

          let storedDeviceId = localStorage.getItem("hushkey_device_id");
          const screenRes = `${window.screen.width}x${window.screen.height}`;
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          const fingerprintBase = `${screenRes}-${timezone}-${navigator.language}-${navigator.platform}-${navigator.hardwareConcurrency || 1}`;
          let hash = 0;
          for (let i = 0; i < fingerprintBase.length; i++) {
            const char = fingerprintBase.charCodeAt(i);
            hash = (hash << 5) - hash + char;
            hash = hash & hash;
          }
          const fingerprint = Math.abs(hash).toString(16);
          const deviceName = navigator.userAgent.substring(0, 50);
          const metadata = { fingerprint, userAgent: navigator.userAgent };

          if (!storedDeviceId) {
            let knownFingerprint = false;
            try {
              if (navigator.onLine) knownFingerprint = await DatabaseService.isFingerprintKnown(user.id, fingerprint);
            } catch { /* ignore */ }

            storedDeviceId = EncryptionService.generateRandomString();
            localStorage.setItem("hushkey_device_id", storedDeviceId);
            set({ deviceId: storedDeviceId });
            await DatabaseService.saveDevice(user.id, storedDeviceId, deviceName, metadata);
            await IndexedDBService.saveDevice(user.id, storedDeviceId, deviceName);

            if (!knownFingerprint) {
              await DatabaseService.logActivity(user.id, "SECURITY", "New device login detected (Fingerprint: " + fingerprint + ")");
              await IndexedDBService.logActivity(user.id, "SECURITY", "New device login detected");
              try {
                const settings = await DatabaseService.getUserSettings(user.id);
                if (settings) {
                  const { default: notificationService } = await import("../services/notificationService");
                  notificationService.sendNotification(user.id, NotificationType.SECURITY, "New Device Detected", `Your account was accessed from a new device: ${deviceName}.`, settings.notifications);
                }
              } catch { /* ignore */ }
              return true;
            }
            return false;
          } else {
            set({ deviceId: storedDeviceId });
            if (navigator.onLine) {
              DatabaseService.saveDevice(user.id, storedDeviceId, deviceName, metadata).catch(console.error);
            }
          }
          return false;
        },

        async hydrate() {
          const state = get();
          DeviceKeys.removeOldKey().catch(() => {});

          const { data: { session }, error } = await supabase.auth.getSession();
          const known = state.user;
          if (session?.user) {
            const { id, email } = session.user;
            const same = known?.id === id;
            const user = same ? known : { id, email: email! };
            set(await readState(user, same ? state.account : "unknown"));
          } else if (known && error && !navigator.onLine && (await DeviceKeys.hasPin(known.id))) {
            // Offline, so the session could not be renewed. The PIN still works.
            set(await readState(known, state.account));
          } else {
            set(SIGNED_OUT);
          }
        },
      };
    },
    {
      name: "hushkey-auth",
      version: 1,
      // Older versions also stored a copy of the vault key here. Drop it.
      migrate: (old: any) => ({
        user: old?.user ?? null,
        deviceId: old?.deviceId ?? "",
        lastActivity: old?.lastActivity ?? 0,
        autoLockMinutes: old?.autoLockMinutes ?? 5,
      }) as any,
      partialize: (state) => ({
        user: state.user,
        deviceId: state.deviceId,
        lastActivity: state.lastActivity,
        autoLockMinutes: state.autoLockMinutes,
        account: state.account,
      }),
    }
  )
);
