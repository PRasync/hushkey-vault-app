import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity, AlertTriangle, Bell, Check, ChevronDown, ChevronRight, Clock, Copy, EyeOff, HardDrive, KeyRound, Layers,
  List, Loader2, Lock, LogOut, Palette, RefreshCw, ShieldAlert, Trash2, X,
} from "lucide-react";
import { useData } from "../../App";
import DatabaseService from "../services/database";
import EncryptionService from "../services/encryption";
import { storageService } from "../services/storage";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { supabase } from "../supabaseClient";
import { readNotificationSettings } from "../utils/notificationSettings";
import { signOutWithWarning } from "../utils/signOut";
import type { AccentColor, AppSettings } from "../../types";
import { VaultKeyModal } from "../components/VaultKeyModal";
import { Dialog } from "../components/ui/Dialog";
import { IconButton } from "../components/ui/IconButton";
import { SettingGroup, SettingRow } from "../components/ui/SettingRow";
import { Switch } from "../components/ui/Switch";

const ModalLayout: React.FC<{
  title: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}> = ({ title, onClose, closeOnBackdrop, children }) => (
  <Dialog label={title} onClose={onClose} closeOnBackdrop={closeOnBackdrop} className="max-w-lg">
    <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex items-center justify-between">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
    </div>
    <div className="overflow-y-auto custom-scrollbar">{children}</div>
  </Dialog>
);

const fieldClass =
  "w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-400 focus:border-primary-500 outline-none";
const labelClass = "block mb-1.5 text-sm font-medium text-gray-200";

const ProfileModal = ({ onClose }: { onClose: () => void }) => {
  const { user: authUser } = useAuthStore();
  const [name, setName] = useState(authUser?.name || authUser?.email || "");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showClearDataModal, setShowClearDataModal] = useState(false);
  const [clearDataConfirmText, setClearDataConfirmText] = useState("");
  const [isDangerZoneOpen, setIsDangerZoneOpen] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteAccountStep, setDeleteAccountStep] = useState<1 | 2>(1);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE MY ACCOUNT") return;
    setIsDeleting(true);
    try {
      const userId = useAuthStore.getState().user?.id;
      if (userId) {
        await DatabaseService.deleteUserAccount(userId);
        await useAuthStore.getState().signOut();
        window.location.href = "/";
      }
    } catch (err: any) {
      toastError("Error deleting account: " + err.message);
      setIsDeleting(false);
    }
  };

  const closeDeleteAccountModal = () => {
    setShowDeleteAccountModal(false);
    setDeleteAccountStep(1);
    setDeleteConfirmText("");
    setIsDeleting(false);
  };

  useEffect(() => {
    const loadRecoveryEmail = async () => {
      if (!authUser) return;
      try {
        const profile = await DatabaseService.getUserProfile(authUser.id);
        if (profile?.recovery_email_encrypted) {
          const masterKey = useAuthStore.getState().masterKey;
          if (masterKey) {
            const decryptedEmail = await EncryptionService.decrypt(
              profile.recovery_email_encrypted,
              masterKey
            );
            setRecoveryEmail(decryptedEmail);
          }
        }
      } catch (err) {
        console.error("Failed to load recovery email:", err);
      }
    };
    loadRecoveryEmail();
  }, [authUser]);

  const validateEmail = (email: string): boolean => {
    if (!email) return true;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleClearData = async () => {
    if (clearDataConfirmText !== "YES, DELETE") {
      toastError('Please type "YES, DELETE" to confirm');
      return;
    }

    setIsLoading(true);
    try {
      if (!authUser) throw new Error("User not authenticated");

      await DatabaseService.clearAllUserData(authUser.id);
      storageService.clearDataOnly();
      await storageService.clearIndexedDB();
      await supabase.auth.signOut();
      localStorage.clear();

      window.location.href = "/";
    } catch (err: any) {
      toastError("Error clearing data: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!authUser) return;

    if (recoveryEmail && !validateEmail(recoveryEmail)) {
      setEmailError("Please enter a valid email address");
      return;
    }
    setEmailError("");

    const masterKey = useAuthStore.getState().masterKey;
    if (!masterKey) {
      toastError("Unlock your vault first");
      return;
    }
    setIsLoading(true);
    try {
      await DatabaseService.updateUserProfileName(authUser.id, name, masterKey);

      const recoveryEmailEncrypted = recoveryEmail
        ? await EncryptionService.encrypt(recoveryEmail, masterKey)
        : null;

      const { error } = await supabase
        .from("user_profiles")
        .update({
          recovery_email_encrypted: recoveryEmailEncrypted,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", authUser.id);

      if (error) throw error;

      useAuthStore.getState().updateUserProfile({ name });
      setSaveSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      toastError("Error updating profile: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordError("The two passwords are different");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Use at least 8 characters");
      return;
    }
    setPasswordError("");
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      // Someone who knew the old password must not stay signed in
      await supabase.auth.signOut({ scope: "others" });
      toast("Your password is changed");
      setShowPasswordModal(false);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalLayout title="Your profile" onClose={onClose} closeOnBackdrop={false}>
      <div className="p-6 space-y-6">
        <div className="space-y-4">
          <div>
            <label htmlFor="display-name" className={labelClass}>
              Name
            </label>
            <input id="display-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={authUser?.name || authUser?.email}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="email-read-only" className={labelClass}>
              Email
            </label>
            <input id="email-read-only"
              value={authUser?.email || ""}
              disabled
              className="w-full bg-gray-900 border border-gray-800 rounded-lg p-3 text-gray-400 cursor-not-allowed"
            />
          </div>
          <div>
            <label htmlFor="recovery-email" className={labelClass}>
              Recovery email
            </label>
            <input id="recovery-email"
              type="email"
              value={recoveryEmail}
              onChange={(e) => {
                setRecoveryEmail(e.target.value);
                setEmailError("");
              }}
              placeholder="recovery@example.com"
              className={`w-full bg-gray-950 border rounded-lg p-3 text-white focus:border-primary-500 outline-none transition-colors ${
                emailError ? "border-red-500" : "border-gray-800"
              }`}
            />
            {emailError && (
              <p className="mt-1.5 text-sm text-red-400">{emailError}</p>
            )}
          </div>
        </div>

        <div className="grid gap-3 pt-2">
          <button
            className="py-2.5 px-4 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-medium transition-colors border border-gray-700"
            onClick={() => setShowPasswordModal(true)}
          >
            Change sign-in password
          </button>
        </div>

        {showPasswordModal && (
          <Dialog label="Change your sign-in password" onClose={() => setShowPasswordModal(false)} className="max-w-md p-6 space-y-4">
            <h4 className="text-lg font-bold text-white">Change your sign-in password</h4>
            <div>
              <label htmlFor="new-password" className={labelClass}>
                New password
              </label>
              <input id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className={labelClass}>
                Repeat password
              </label>
              <input id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={fieldClass}
              />
            </div>
            {passwordError && <p role="alert" className="text-sm text-red-400">{passwordError}</p>}
            <div className="flex gap-3">
              <button
                onClick={() => setShowPasswordModal(false)}
                className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleChangePassword}
                disabled={isLoading}
                className="flex-1 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {isLoading ? "Saving…" : "Save"}
              </button>
            </div>
          </Dialog>
        )}

        {showClearDataModal && (
          <Dialog label="Delete all data" onClose={() => setShowClearDataModal(false)} className="max-w-md p-6 space-y-4">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-red-900/30 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={24} className="text-red-500" />
              </div>
              <h4 className="text-lg font-bold text-white mb-2">
                Delete all data
              </h4>
              <p className="text-gray-400 text-sm mb-4">
                This deletes all vaults, items, categories, files and settings for good. Your account stays.
              </p>
            </div>
            <div>
              <label htmlFor="type-yes-delete-to-confirm" className={labelClass}>
                Type "YES, DELETE" to confirm
              </label>
              <input id="type-yes-delete-to-confirm"
                type="text"
                value={clearDataConfirmText}
                onChange={(e) => setClearDataConfirmText(e.target.value)}
                placeholder="YES, DELETE"
                className={fieldClass}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowClearDataModal(false);
                  setClearDataConfirmText("");
                }}
                className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleClearData}
                disabled={isLoading || clearDataConfirmText !== "YES, DELETE"}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {isLoading ? "Deleting…" : "Delete"}
              </button>
            </div>
          </Dialog>
        )}

        <div className="pt-6 border-t border-gray-800">
          <button
            onClick={() => setIsDangerZoneOpen(!isDangerZoneOpen)}
            className="w-full flex items-center justify-between text-red-400 font-bold text-sm mb-3 hover:text-red-300 transition-colors"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle size={16} /> Delete data or account
            </span>
            <ChevronDown
              size={16}
              className={`transition-transform ${
                isDangerZoneOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {isDangerZoneOpen && (
            <div className="space-y-3">
              <button
                onClick={() => setShowClearDataModal(true)}
                className="w-full py-2 bg-red-900/10 hover:bg-red-900/20 border border-red-900/30 text-red-400 rounded-lg text-sm font-bold transition-colors"
              >
                Delete all data
              </button>
              <p className="text-sm text-gray-400 text-center">
                Your account stays, but it is empty.
              </p>
              <button
                onClick={() => setShowDeleteAccountModal(true)}
                className="w-full py-2 bg-red-600 hover:bg-red-700 border border-red-500 text-white rounded-lg text-sm font-bold transition-colors"
              >
                Delete account
              </button>
              <p className="text-sm text-gray-400 text-center">
                Your account and everything in it are gone for good.
              </p>
            </div>
          )}
        </div>

        {showDeleteAccountModal && (
          <Dialog label="Delete your account?" onClose={closeDeleteAccountModal} className="max-w-sm">
            {deleteAccountStep === 1 ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-red-900/30 flex items-center justify-center mx-auto">
                  <AlertTriangle size={28} className="text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-white">Delete your account?</h3>
                <div className="text-left space-y-2 text-sm text-gray-400 bg-gray-950 border border-gray-800 rounded-xl p-4">
                  <p className="font-semibold text-red-400">This deletes for good:</p>
                  <ul className="space-y-1.5 ml-1">
                    <li className="flex items-start gap-2">All your vaults and items</li>
                    <li className="flex items-start gap-2">All categories and settings</li>
                    <li className="flex items-start gap-2">Your account</li>
                    <li className="flex items-start gap-2">The sign-in on all your devices</li>
                  </ul>
                  <p className="text-red-400 font-semibold pt-2 border-t border-gray-800">Nobody can bring it back.</p>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeDeleteAccountModal}
                    className="flex-1 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm font-semibold transition active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setDeleteAccountStep(2)}
                    className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-bold transition active:scale-95 shadow-lg"
                  >
                    Go on
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-red-900/30 flex items-center justify-center mx-auto">
                  <ShieldAlert size={28} className="text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-white">Are you sure?</h3>
                <p className="text-sm text-gray-400">
                  Type <span className="font-mono font-bold text-red-400">DELETE MY ACCOUNT</span> below to confirm.
                </p>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE MY ACCOUNT"
                  className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3 text-white text-sm focus:border-red-500 outline-none transition-colors text-center font-mono"
                  data-autofocus
                />
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeDeleteAccountModal}
                    className="flex-1 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm font-semibold transition active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={deleteConfirmText !== "DELETE MY ACCOUNT" || isDeleting}
                    className="flex-1 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-bold transition active:scale-95 shadow-lg flex items-center justify-center gap-2"
                  >
                    {isDeleting ? (
                      <><Loader2 size={16} className="animate-spin" /> Deleting…</>
                    ) : (
                      "Delete account"
                    )}
                  </button>
                </div>
              </div>
            )}
          </Dialog>
        )}

        <div className="pt-2">
          <button
            onClick={handleSave}
            disabled={isLoading || saveSuccess}
            className={`w-full py-2 rounded-lg font-medium transition active:scale-95 disabled:opacity-50 ${
              saveSuccess
                ? "bg-green-600 text-white"
                : "bg-primary-600 hover:bg-primary-700 text-white"
            }`}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="animate-spin" size={16} />
                Saving…
              </span>
            ) : saveSuccess ? (
              <span className="flex items-center justify-center gap-2">
                <Check size={16} />
                Saved
              </span>
            ) : (
              "Save"
            )}
          </button>
        </div>
      </div>
    </ModalLayout>
  );
};

const Dropdown: React.FC<{
  label: string;
  value: number;
  options: [value: number, label: string][];
  onChange: (value: number) => void;
}> = ({ label, value, options, onChange }) => (
  <select
    aria-label={label}
    value={value}
    onChange={(event) => onChange(Number(event.target.value))}
    className="h-9 max-w-[9.5rem] px-3 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm font-medium"
  >
    {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
  </select>
);

const ACCENT_NAMES: Record<AccentColor, string> = {
  violet: "Violet", blue: "Blue", emerald: "Green", rose: "Rose", amber: "Amber", cyan: "Cyan",
};
const ACCENT_DOTS: Record<AccentColor, string> = {
  violet: "bg-violet-500", blue: "bg-blue-500", emerald: "bg-emerald-500", rose: "bg-rose-500", amber: "bg-amber-500", cyan: "bg-cyan-500",
};

const Settings: React.FC = () => {
  const navigate = useNavigate();
  const { user, lock, autoLockMinutes, setAutoLockMinutes } = useAuthStore();
  const { settings, updateSettings } = useData();
  const [saved, setSaved] = useState<any>(null);
  const [modal, setModal] = useState<"profile" | "vaultKey" | "privacy" | "terms" | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (!user) return;
    DatabaseService.getUserSettings(user.id).then(
      (row) => {
        setSaved(row);
        if (!row) return;
        updateSettings({
          ...settings,
          autoLockMinutes: row.auto_lock_minutes ?? settings.autoLockMinutes,
          clipboardClearSeconds: row.clipboard_clear_seconds ?? settings.clipboardClearSeconds,
          allowScreenshots: row.allow_screenshots ?? settings.allowScreenshots,
          groupItemsByCategory: row.group_items_by_category ?? settings.groupItemsByCategory,
          accentColor: row.accent_color ?? settings.accentColor,
          notifications: readNotificationSettings(row),
        });
      },
      (error) => console.error("Error loading settings:", error)
    );
  }, [user?.id]);

  /** Use a setting at once, and save it for all devices */
  const change = async (column: string, value: unknown, local: Partial<AppSettings> = {}) => {
    if (!user) return;
    const before = { settings, saved };
    const next = { ...saved, [column]: value };
    setSaved(next);
    updateSettings({ ...settings, ...local });
    try {
      await DatabaseService.saveUserSettings(user.id, next);
      if (column === "auto_lock_minutes") setAutoLockMinutes(value as number);
      if (column === "allow_screenshots") {
        window.dispatchEvent(new CustomEvent("screenshotSettingChanged", { detail: { allow_screenshots: value } }));
      }
    } catch (error) {
      console.error("Error saving settings:", error);
      setSaved(before.saved);
      updateSettings(before.settings);
      toastError("This was not saved. Check your connection and try again.");
    }
  };

  const sync = async () => {
    setIsSyncing(true);
    try {
      if (!navigator.onLine) throw new Error("Offline");
      await useVaultStore.getState().syncWithServer();
      await useItemStore.getState().loadItems();
      updateSettings({ ...settings, lastSync: new Date().toISOString() });
      toast("Everything is up to date");
    } catch (error) {
      console.error("Sync:", error);
      toastError("Nothing was synced. Check your connection and try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const name = user?.name || user?.email || "";
  const close = () => setModal(null);
  const grouped = saved?.group_items_by_category ?? settings.groupItemsByCategory;

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {modal === "profile" && <ProfileModal onClose={close} />}
      {modal === "vaultKey" && <VaultKeyModal onClose={close} />}
      {modal === "privacy" && (
        <ModalLayout title="Privacy policy" onClose={close}>
          <p className="p-5 text-gray-300">This text is not written yet.</p>
        </ModalLayout>
      )}
      {modal === "terms" && (
        <ModalLayout title="Terms of service" onClose={close}>
          <p className="p-5 text-gray-300">This text is not written yet.</p>
        </ModalLayout>
      )}

      <h1 className="text-2xl md:text-3xl font-bold text-white">Settings</h1>

      <button
        onClick={() => setModal("profile")}
        className="w-full p-5 flex items-center gap-4 text-left bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-2xl transition-colors"
      >
        <span className="w-12 h-12 rounded-full bg-primary-600 flex items-center justify-center text-xl font-bold text-white shrink-0" aria-hidden="true">
          {(name || "?").charAt(0).toUpperCase()}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg font-bold text-white break-words">{name}</span>
          <span className="block text-sm text-gray-400 truncate">{user?.name ? user.email : "Your profile"}</span>
        </span>
        <ChevronRight size={20} className="text-gray-400 shrink-0" />
      </button>

      <SettingGroup title="Security">
        <SettingRow icon={KeyRound} title="Unlock methods" text="PIN, passphrase, recovery code and biometrics" onOpen={() => setModal("vaultKey")} />
        <SettingRow icon={Clock} title="Lock" text="After no activity">
          <Dropdown
            label="Lock after no activity"
            value={saved?.auto_lock_minutes ?? autoLockMinutes}
            onChange={(value) => change("auto_lock_minutes", value, { autoLockMinutes: value })}
            options={[[0, "When I leave"], [1, "1 minute"], [5, "5 minutes"], [15, "15 minutes"], [60, "1 hour"], [-1, "Never"]]}
          />
        </SettingRow>
        <SettingRow icon={Copy} title="Empty the clipboard" text="After you copy something">
          <Dropdown
            label="Empty the clipboard"
            value={saved?.clipboard_clear_seconds ?? settings.clipboardClearSeconds}
            onChange={(value) => change("clipboard_clear_seconds", value, { clipboardClearSeconds: value })}
            options={[[10, "10 seconds"], [30, "30 seconds"], [60, "60 seconds"], [0, "Never"]]}
          />
        </SettingRow>
        <SettingRow icon={EyeOff} title="Privacy mode" text="Covers the app when you switch to another one">
          <Switch
            label="Privacy mode"
            checked={!(saved?.allow_screenshots ?? settings.allowScreenshots)}
            onChange={(on) => change("allow_screenshots", !on, { allowScreenshots: !on })}
          />
        </SettingRow>
        <SettingRow icon={Trash2} title="Empty the trash" text="Items are gone for good after">
          <Dropdown
            label="Empty the trash after"
            value={saved?.auto_delete_days ?? 30}
            onChange={(value) => change("auto_delete_days", value)}
            options={[[7, "7 days"], [14, "14 days"], [30, "30 days"], [60, "60 days"], [90, "90 days"], [0, "Never"]]}
          />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="App">
        <SettingRow icon={Bell} title="Notifications" to="/settings/notifications" />
        <SettingRow icon={Layers} title="Categories" to="/settings/categories" />
        <SettingRow icon={List} title="Group items by category" text="In the list of items">
          <Switch
            label="Group items by category"
            checked={grouped}
            onChange={(on) => change("group_items_by_category", on, { groupItemsByCategory: on })}
          />
        </SettingRow>
        <div className="px-4 py-4">
          <p id="accent" className="flex items-center gap-4 font-medium text-white">
            <Palette size={20} className="text-gray-300" /> Colour
          </p>
          <div role="group" aria-labelledby="accent" className="mt-3 sm:pl-9 flex flex-wrap gap-4">
            {(Object.keys(ACCENT_NAMES) as AccentColor[]).map((color) => {
              const chosen = settings.accentColor === color;
              return (
                <button
                  key={color}
                  aria-label={ACCENT_NAMES[color]}
                  aria-pressed={chosen}
                  title={ACCENT_NAMES[color]}
                  onClick={() => change("accent_color", color, { accentColor: color })}
                  className={`tap w-9 h-9 rounded-full flex items-center justify-center ${ACCENT_DOTS[color]} ${
                    chosen ? "ring-2 ring-white ring-offset-2 ring-offset-gray-900" : ""
                  }`}
                >
                  {chosen && <Check size={18} className="text-gray-950" />}
                </button>
              );
            })}
          </div>
        </div>
      </SettingGroup>

      <SettingGroup title="Data">
        <SettingRow icon={HardDrive} title="Backup and import" to="/settings/backup" />
        <SettingRow icon={Activity} title="Activity" text="What happened in your account" to="/settings/audit-logs" />
        <SettingRow icon={RefreshCw} title="Sync" text="Happens by itself. Use this if something is missing.">
          <button
            onClick={sync}
            disabled={isSyncing}
            className="tap h-9 px-4 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
          >
            {isSyncing && <Loader2 size={16} className="animate-spin" />} {isSyncing ? "Syncing" : "Sync now"}
          </button>
        </SettingRow>
      </SettingGroup>

      <div className="grid sm:grid-cols-2 gap-3">
        <button
          onClick={() => {
            void lock();
            navigate("/", { replace: true });
          }}
          className="tap h-9 flex items-center justify-center gap-2 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white font-medium transition-colors"
        >
          <Lock size={18} /> Lock
        </button>
        <button
          onClick={async () => {
            if (await signOutWithWarning()) navigate("/", { replace: true });
          }}
          className="tap h-9 flex items-center justify-center gap-2 rounded-lg border border-red-500/40 text-red-300 hover:bg-red-950/60 font-medium transition-colors"
        >
          <LogOut size={18} /> Sign out
        </button>
      </div>

      <div className="pb-4 text-center text-sm text-gray-400">
        <p>HushKey Vault {__APP_VERSION__}</p>
        <p className="mt-1 flex justify-center gap-6">
          <button onClick={() => setModal("privacy")} className="tap hover:text-white underline">Privacy policy</button>
          <button onClick={() => setModal("terms")} className="tap hover:text-white underline">Terms of service</button>
        </p>
      </div>
    </div>
  );
};

export default Settings;
