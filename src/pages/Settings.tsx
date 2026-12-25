import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, useData } from "../../App";
import { useAuthStore } from "../stores/auth";
import { useCategoryStore } from "../stores/categoryStore";
import { useVaultStore } from "../stores/vaultStore";
import { useItemStore } from "../stores/itemStore";
import DatabaseService from "../services/database";
import { withNames } from "../utils/logNames";
import EncryptionService from "../services/encryption";
import { supabase } from "../supabaseClient";
import { LogEntry, AppSettings, Category, AccentColor } from "../../types";
import { storageService } from "../services/storage";
import { VaultKeyModal } from "../components/VaultKeyModal";
import { signOutWithWarning } from "../utils/signOut";
import {
  User,
  Shield,
  Clock,
  Download,
  LogOut,
  ChevronRight,
  Activity,
  Lock,
  Smartphone,
  AlertTriangle,
  FileText,
  RefreshCw,
  X,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Search,
  FileDown,
  Trash2,
  HardDrive,
  ShieldAlert,
  Monitor,
  Palette,
  Upload,
  Layers,
  Plus,
  Edit2,
  History,
  ScanFace,
  Loader2,
  Bell,
  Info,
} from "lucide-react";
import { Dialog } from "../components/ui/Dialog";
import { toast, toastError } from "../stores/feedback";
import { Switch } from "../components/ui/Switch";

// --- UI Components ---

const CustomDropdown = ({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: any; icon?: any }[];
  value: any;
  onChange: (val: any) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOpt = options.find((o) => o.value === value);
  const SelectedIcon = selectedOpt?.icon;

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-200 transition-colors min-w-[150px] justify-between shadow-sm"
      >
        <div className="flex items-center gap-2">
          {SelectedIcon && <SelectedIcon size={14} className="text-gray-400" />}
          <span>{selectedOpt?.label || value}</span>
        </div>
        <ChevronDown
          size={14}
          className={`text-gray-400 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-52 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl z-50 overflow-hidden animate-fade-in origin-top-right ring-1 ring-black/5">
          {options.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={String(opt.value)}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  {Icon && <Icon size={14} className="text-gray-400" />}
                  {opt.label}
                </div>
                {value === opt.value && (
                  <Check size={14} className="text-primary-400" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ModalLayout = ({
  title,
  onClose,
  children,
  maxWidth = "max-w-md",
}: any) => (
  <Dialog label={title} onClose={onClose} className={`${maxWidth}`}>
    <div className="p-5 border-b border-gray-800 flex items-center justify-between bg-gray-950/50">
      <h3 className="text-lg font-bold text-white flex items-center gap-2">
        {title}
      </h3>
      <button aria-label="Close"
        onClick={onClose}
        className="tap text-gray-400 hover:text-white transition-colors p-1 bg-gray-800/50 rounded-lg"
      >
        <X size={20} />
      </button>
    </div>
    <div className="overflow-y-auto custom-scrollbar">{children}</div>
  </Dialog>
);

const ProfileModal = ({ onClose }: { onClose: () => void }) => {
  const { user: authUser } = useAuthStore();
  const { items, vaults } = useData();
  const { items: storeItems } = useItemStore();
  const { vaults: storeVaults } = useVaultStore();
  const [name, setName] = useState(authUser?.name || authUser?.email || "");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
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
      toastError("Master key not available");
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
      toastError("Passwords do not match");
      return;
    }
    if (newPassword.length < 8) {
      toastError("Password must be at least 8 characters");
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      // Someone who knew the old password must not stay signed in
      await supabase.auth.signOut({ scope: "others" });
      toast("Password changed successfully");
      setShowPasswordModal(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toastError("Error changing password: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalLayout title="My Profile" onClose={onClose} maxWidth="max-w-lg">
      <div className="p-6 space-y-6">
        {/* Header Stats */}
        <div className="flex items-center gap-4 pb-6 border-b border-gray-800">
          <div className="w-16 h-16 rounded-full bg-primary-600 flex items-center justify-center text-2xl font-bold text-white shadow-lg">
            {(authUser?.name || authUser?.email || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <h4 className="text-xl font-bold text-white">
              {authUser?.name || authUser?.email}
            </h4>
            <p className="text-gray-400 text-sm">{authUser?.email}</p>
            <div className="flex gap-4 mt-2 text-xs font-medium text-gray-400">
              <span className="px-2 py-0.5 bg-gray-800 rounded">
                {storeItems.length} Items
              </span>
              <span className="px-2 py-0.5 bg-gray-800 rounded">
                {storeVaults.length} Vaults
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="display-name" className="block text-xs font-bold text-gray-400 mb-1.5">
              Display Name
            </label>
            <input id="display-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={authUser?.name || authUser?.email}
              className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white focus:border-primary-500 outline-none transition-colors"
            />
          </div>
          <div>
            <label htmlFor="email-read-only" className="block text-xs font-bold text-gray-400 mb-1.5">
              Email (Read-only)
            </label>
            <input id="email-read-only"
              value={authUser?.email || ""}
              disabled
              className="w-full bg-gray-900 border border-gray-800 rounded-lg p-3 text-gray-400 cursor-not-allowed"
            />
          </div>
          <div>
            <label htmlFor="recovery-email" className="block text-xs font-bold text-gray-400 mb-1.5">
              Recovery Email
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
              <p className="text-red-400 text-xs mt-1">{emailError}</p>
            )}
          </div>
        </div>

        <div className="grid gap-3 pt-2">
          <button
            className="py-2.5 px-4 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-medium transition-colors border border-gray-700"
            onClick={() => setShowPasswordModal(true)}
          >
            Change Password
          </button>
        </div>

        {showPasswordModal && (
          <Dialog label="Change Password" onClose={() => setShowPasswordModal(false)} className="max-w-md p-6 space-y-4">
            <h4 className="text-lg font-bold text-white">Change Password</h4>
            <div>
              <label htmlFor="new-password" className="block text-xs font-bold text-gray-400 mb-1.5">
                New Password
              </label>
              <input id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white focus:border-primary-500 outline-none"
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-xs font-bold text-gray-400 mb-1.5">
                Confirm Password
              </label>
              <input id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white focus:border-primary-500 outline-none"
              />
            </div>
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
                {isLoading ? "Saving..." : "Save"}
              </button>
            </div>
          </Dialog>
        )}

        {showClearDataModal && (
          <Dialog label="Clear All Data" onClose={() => setShowClearDataModal(false)} className="max-w-md p-6 space-y-4">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-red-900/30 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={24} className="text-red-500" />
              </div>
              <h4 className="text-lg font-bold text-white mb-2">
                Clear All Data
              </h4>
              <p className="text-gray-400 text-sm mb-4">
                This will permanently delete all vaults, items, categories,
                file attachments, devices, and preferences. Auth and profile
                will be preserved.
              </p>
            </div>
            <div>
              <label htmlFor="type-yes-delete-to-confirm" className="block text-xs font-bold text-gray-400 mb-1.5">
                Type "YES, DELETE" to confirm
              </label>
              <input id="type-yes-delete-to-confirm"
                type="text"
                value={clearDataConfirmText}
                onChange={(e) => setClearDataConfirmText(e.target.value)}
                placeholder="YES, DELETE"
                className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white focus:border-primary-500 outline-none"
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
                {isLoading ? "Clearing..." : "Clear Data"}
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
              <AlertTriangle size={16} /> Danger Zone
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
                className="w-full py-3 bg-red-900/10 hover:bg-red-900/20 border border-red-900/30 text-red-400 rounded-xl text-sm font-bold transition-colors"
              >
                Clear All Data
              </button>
              <p className="text-xs text-gray-400 text-center">
                Deletes vaults, items, categories, file attachments, devices,
                and preferences. Auth and profile preserved.
              </p>
              <button
                onClick={() => setShowDeleteAccountModal(true)}
                className="w-full py-3 bg-red-600 hover:bg-red-700 border border-red-500 text-white rounded-xl text-sm font-bold transition-colors"
              >
                Delete Account Permanently
              </button>
              <p className="text-xs text-gray-400 text-center">
                Deletes your account and all data from the server. Cannot be
                recovered.
              </p>
            </div>
          )}
        </div>

        {showDeleteAccountModal && (
          <Dialog label="Delete Account?" onClose={closeDeleteAccountModal} className="max-w-sm">
            {deleteAccountStep === 1 ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-red-900/30 flex items-center justify-center mx-auto">
                  <AlertTriangle size={28} className="text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-white">Delete Account?</h3>
                <div className="text-left space-y-2 text-sm text-gray-400 bg-gray-950 border border-gray-800 rounded-xl p-4">
                  <p className="font-semibold text-red-400">This action will permanently:</p>
                  <ul className="space-y-1.5 ml-1">
                    <li className="flex items-start gap-2"><span className="text-red-500 mt-0.5">•</span>Delete all your vaults and stored items</li>
                    <li className="flex items-start gap-2"><span className="text-red-500 mt-0.5">•</span>Remove all categories and preferences</li>
                    <li className="flex items-start gap-2"><span className="text-red-500 mt-0.5">•</span>Erase your authentication account</li>
                    <li className="flex items-start gap-2"><span className="text-red-500 mt-0.5">•</span>Revoke all device sessions</li>
                  </ul>
                  <p className="text-red-400 font-semibold pt-2 border-t border-gray-800">This cannot be undone. There is no recovery.</p>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeDeleteAccountModal}
                    className="flex-1 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-semibold transition active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setDeleteAccountStep(2)}
                    className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-sm font-bold transition active:scale-95 shadow-lg"
                  >
                    I Understand
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-red-900/30 flex items-center justify-center mx-auto">
                  <ShieldAlert size={28} className="text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-white">Final Confirmation</h3>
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
                    className="flex-1 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm font-semibold transition active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={deleteConfirmText !== "DELETE MY ACCOUNT" || isDeleting}
                    className="flex-1 py-3 bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold transition active:scale-95 shadow-lg flex items-center justify-center gap-2"
                  >
                    {isDeleting ? (
                      <><Loader2 size={16} className="animate-spin" /> Deleting...</>
                    ) : (
                      "Delete Forever"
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
            className={`w-full py-3 rounded-xl font-medium shadow-lg transition active:scale-95 disabled:opacity-50 ${
              saveSuccess
                ? "bg-green-600 text-white"
                : "bg-primary-600 hover:bg-primary-700 text-white"
            }`}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="animate-spin" size={16} />
                Saving...
              </span>
            ) : saveSuccess ? (
              <span className="flex items-center justify-center gap-2">
                <Check size={16} />
                Changes Saved
              </span>
            ) : (
              "Save Changes"
            )}
          </button>
        </div>
      </div>
    </ModalLayout>
  );
};

const TextModal = ({ title, onClose, content }: any) => (
  <ModalLayout title={title} onClose={onClose} maxWidth="max-w-2xl">
    <div className="p-6 text-gray-300 text-sm leading-relaxed whitespace-pre-wrap font-sans">
      {content}
    </div>
    <div className="p-4 border-t border-gray-800 bg-gray-950/50">
      <button
        onClick={onClose}
        className="w-full py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors border border-gray-700"
      >
        Close
      </button>
    </div>
  </ModalLayout>
);

const Settings: React.FC = () => {
  const { user: oldUser, logout: oldLogout } = useAuth();
  const {
    user: authUser,
    lock,
    autoLockMinutes,
    setAutoLockMinutes,
  } = useAuthStore();
  const navigate = useNavigate();
  const { items, vaults, logs, settings, updateSettings, addLog } = useData();
  const { items: storeItems } = useItemStore();
  const { vaults: storeVaults } = useVaultStore();
  const [userSettings, setUserSettings] = useState<any>(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);

  const truncateText = (text: string, maxLength: number = 12) => {
    if (!text) return "";
    return text.length > maxLength
      ? text.substring(0, maxLength) + "..."
      : text;
  };

  useEffect(() => {
    const loadSettings = async () => {
      if (!authUser) return;
      try {
        const dbSettings = await DatabaseService.getUserSettings(authUser.id);
        setUserSettings(dbSettings);
        // Map database settings to local settings format
        if (dbSettings) {
          updateSettings({
            ...settings,
            autoLockMinutes:
              dbSettings.auto_lock_minutes ?? settings.autoLockMinutes,
            clipboardClearSeconds:
              dbSettings.clipboard_clear_seconds ??
              settings.clipboardClearSeconds,
            allowScreenshots:
              dbSettings.allow_screenshots ?? settings.allowScreenshots,
            unlockMethod: dbSettings.unlock_method ?? settings.unlockMethod,
            groupItemsByCategory:
              dbSettings.group_items_by_category ??
              settings.groupItemsByCategory,
            accentColor: dbSettings.accent_color ?? settings.accentColor,
            notifications: {
              ...settings.notifications,
              newDeviceLogin:
                dbSettings.notify_new_device_login ??
                settings.notifications.newDeviceLogin,
              failedLoginAttempts:
                dbSettings.notify_failed_login_attempts ??
                settings.notifications.failedLoginAttempts,
              weakPasswordAlerts:
                dbSettings.notify_weak_password_alerts ??
                settings.notifications.weakPasswordAlerts,
              expiryReminders:
                dbSettings.notify_expiry_reminders ??
                settings.notifications.expiryReminders,
              backupHealth:
                dbSettings.notify_backup_health ??
                settings.notifications.backupHealth,
              monthlyReport:
                dbSettings.notify_monthly_report ??
                settings.notifications.monthlyReport,
              sessionAlerts:
                dbSettings.notify_session_alerts ??
                settings.notifications.sessionAlerts,
              sharedVaultUpdates:
                dbSettings.notify_shared_vault_updates ??
                settings.notifications.sharedVaultUpdates,
              pushNotifications:
                dbSettings.notify_push_notifications ??
                settings.notifications.pushNotifications,
              emailNotifications:
                dbSettings.notify_email_notifications ??
                settings.notifications.emailNotifications,
            },
          });
        }
      } catch (err) {
        console.error("Error loading settings:", err);
      } finally {
        setIsLoadingSettings(false);
      }
    };
    loadSettings();
  }, [authUser]);

  const saveSettingsToDB = async (newSettings: any) => {
    if (!authUser) return;
    try {
      await DatabaseService.saveUserSettings(authUser.id, newSettings);
      setUserSettings(newSettings);
    } catch (err: any) {
      toastError("Error saving settings: " + err.message);
    }
  };

  // Modals
  const [activeModal, setActiveModal] = useState<
    | "profile"
    | "privacy"
    | "terms"
    | "vaultKey"
    | null
  >(null);

  // Sync State
  const [isSyncing, setIsSyncing] = useState(false);

  // Handlers
  const handleSettingChange = async (key: string, value: any) => {
    const keyMapping: Record<string, string> = {
      groupItemsByCategory: "group_items_by_category",
      accentColor: "accent_color",
    };
    const dbKey = keyMapping[key] || key;
    const newSettings = { ...userSettings, [dbKey]: value };
    await saveSettingsToDB(newSettings);
    updateSettings({ ...settings, [key]: value });

    // Update authStore for auto lock setting to reflect immediately
    if (key === "auto_lock_minutes") {
      setAutoLockMinutes(value);
    }

    // Dispatch event for screenshot setting changes
    if (key === "allow_screenshots") {
      window.dispatchEvent(
        new CustomEvent("screenshotSettingChanged", {
          detail: { allow_screenshots: value },
        })
      );
    }
  };

  const handleSync = () => {
    setIsSyncing(true);
    setTimeout(() => {
      updateSettings({ ...settings, lastSync: new Date().toISOString() });
      addLog("SYNC", "Forced manual synchronization");
      setIsSyncing(false);
    }, 1500);
  };

  const colorOptions: { label: string; value: AccentColor; color: string }[] = [
    { label: "Violet (Default)", value: "violet", color: "#8b5cf6" },
    { label: "Blue", value: "blue", color: "#3b82f6" },
    { label: "Emerald", value: "emerald", color: "#10b981" },
    { label: "Rose", value: "rose", color: "#f43f5e" },
    { label: "Amber", value: "amber", color: "#f59e0b" },
    { label: "Cyan", value: "cyan", color: "#06b6d4" },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      {/* Modals */}
      {activeModal === "profile" && (
        <ProfileModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === "privacy" && (
        <TextModal
          title="Privacy Policy"
          onClose={() => setActiveModal(null)}
          content="Privacy Policy Placeholder..."
        />
      )}
      {activeModal === "terms" && (
        <TextModal
          title="Terms of Service"
          onClose={() => setActiveModal(null)}
          content="Terms of Service Placeholder..."
        />
      )}
      {activeModal === "vaultKey" && (
        <VaultKeyModal onClose={() => setActiveModal(null)} />
      )}

      <h1 className="text-3xl font-bold text-white mb-6">Settings</h1>

      {/* 1. Profile Section */}
      <div
        onClick={() => setActiveModal("profile")}
        className="bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-2xl p-6 flex items-center justify-between cursor-pointer group transition shadow-lg hover:shadow-xl"
      >
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-full bg-primary-600 flex items-center justify-center text-2xl font-bold text-white shadow-lg group-hover:scale-105 transition-transform">
            {(authUser?.name || authUser?.email || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white group-hover:text-primary-400 transition-colors">
              <span className="hidden md:inline">
                {authUser?.name || authUser?.email}
              </span>
              <span className="md:hidden">
                {truncateText(authUser?.name || authUser?.email || "", 12)}
              </span>
            </h2>
            <p className="text-gray-400">
              <span className="hidden md:inline">{authUser?.email}</span>
              <span className="md:hidden">
                {truncateText(authUser?.email || "", 12)}
              </span>
            </p>
            <div className="flex gap-4 mt-2 text-xs font-medium text-gray-400">
              <span className="bg-gray-800 px-2 py-0.5 rounded">
                {storeItems.length} Items
              </span>
              <span className="bg-gray-800 px-2 py-0.5 rounded">
                {storeVaults.length} Vaults
              </span>
            </div>
          </div>
        </div>
        <div className="bg-gray-800 p-2 rounded-full text-gray-400 group-hover:bg-primary-600 group-hover:text-white transition">
          <ChevronRight size={20} />
        </div>
      </div>

      {/* 2. Security Section */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold text-gray-400 px-2 flex items-center gap-2">
          <Shield size={14} /> Security
        </h3>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-visible divide-y divide-gray-800">
          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Lock size={18} />
              </div>
              <div>
                <span className="text-gray-200 font-medium block">
                  Unlock Methods
                </span>
                <span className="text-xs text-gray-400 mt-0.5 block">
                  PIN, passphrase, recovery code and biometrics
                </span>
              </div>
            </div>
            <button
              onClick={() => setActiveModal("vaultKey")}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm font-medium transition-colors border border-gray-700 flex items-center gap-2"
            >
              <ScanFace size={16} />
              Manage
            </button>
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Clock size={18} />
              </div>
              <span className="text-gray-200 font-medium">Auto Lock</span>
            </div>
            <CustomDropdown
              value={userSettings?.auto_lock_minutes ?? autoLockMinutes}
              onChange={(val) => handleSettingChange("auto_lock_minutes", val)}
              options={[
                { label: "Immediately", value: 0 },
                { label: "1 Minute", value: 1 },
                { label: "5 Minutes", value: 5 },
                { label: "15 Minutes", value: 15 },
                { label: "1 Hour", value: 60 },
                { label: "Never", value: -1 },
              ]}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Copy size={18} />
              </div>
              <span className="text-gray-200 font-medium">Clear Clipboard</span>
            </div>
            <CustomDropdown
              value={
                userSettings?.clipboard_clear_seconds ??
                settings.clipboardClearSeconds
              }
              onChange={(val) =>
                handleSettingChange("clipboard_clear_seconds", val)
              }
              options={[
                { label: "10 Seconds", value: 10 },
                { label: "30 Seconds", value: 30 },
                { label: "60 Seconds", value: 60 },
                { label: "Never", value: 0 },
              ]}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Monitor size={18} />
              </div>
              <div className="flex flex-col">
                <span className="text-gray-200 font-medium">Privacy Mode</span>
                <span className="text-xs text-gray-400">
                  Android/iOS only. Hides content when app loses focus.
                </span>
              </div>
            </div>
            <Switch
              label="Privacy mode"
              checked={
                !(userSettings?.allow_screenshots ?? settings.allowScreenshots)
              }
              onChange={(val) => handleSettingChange("allow_screenshots", !val)}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors relative z-10">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Trash2 size={18} />
              </div>
              <div className="flex flex-col">
                <span className="text-gray-200 font-medium">
                  Auto-Delete Trash
                </span>
                <span className="text-xs text-gray-400">
                  Permanently delete after
                </span>
              </div>
            </div>
            <CustomDropdown
              value={userSettings?.auto_delete_days ?? 30}
              onChange={(val) => handleSettingChange("auto_delete_days", val)}
              options={[
                { label: "7 Days", value: 7 },
                { label: "14 Days", value: 14 },
                { label: "30 Days", value: 30 },
                { label: "60 Days", value: 60 },
                { label: "90 Days", value: 90 },
                { label: "Never", value: 0 },
              ]}
            />
          </div>
        </div>
      </div>

      {/* 4. Application Section */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold text-gray-400 px-2 flex items-center gap-2">
          <Smartphone size={14} /> Application
        </h3>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-800">
          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Palette size={18} />
              </div>
              <span className="text-gray-200 font-medium">Appearance</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex gap-1 bg-gray-950 p-1 rounded-lg border border-gray-800">
                {colorOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() =>
                      handleSettingChange("accentColor", opt.value)
                    }
                    className={`w-5 h-5 rounded-md transition ${
                      settings.accentColor === opt.value
                        ? "ring-2 ring-white scale-110"
                        : "opacity-60 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: opt.color }}
                    title={opt.label}
                  />
                ))}
              </div>
            </div>
          </div>

          <div
            onClick={() => navigate("/settings/notifications")}
            className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Bell size={18} />
              </div>
              <div>
                <span className="text-gray-200 font-medium block">
                  Notifications
                </span>
                <span className="text-xs text-gray-400">
                  Configure alert preferences
                </span>
              </div>
            </div>
            <ChevronRight
              size={18}
              className="text-gray-400 group-hover:text-white"
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Layers size={18} />
              </div>
              <div>
                <span className="text-gray-200 font-medium block">
                  Category Grouping
                </span>
                <span className="text-xs text-gray-400">
                  Group items by category in lists
                </span>
              </div>
            </div>
            <Switch
              label="Category grouping"
              checked={
                userSettings?.group_items_by_category ??
                settings.groupItemsByCategory
              }
              onChange={(val) =>
                handleSettingChange("groupItemsByCategory", val)
              }
            />
          </div>

          <div
            onClick={() => navigate("/settings/categories")}
            className={`p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors cursor-pointer group ${
              !(
                userSettings?.group_items_by_category ??
                settings.groupItemsByCategory
              )
                ? "opacity-50 cursor-not-allowed pointer-events-none"
                : ""
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Edit2 size={18} />
              </div>
              <span className="text-gray-200 font-medium">
                Manage Categories
              </span>
            </div>
            <ChevronRight
              size={18}
              className="text-gray-400 group-hover:text-white"
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <RefreshCw
                  size={18}
                  className={isSyncing ? "animate-spin" : ""}
                />
              </div>
              <div>
                <span className="text-gray-200 font-medium block">
                  Sync Status
                </span>
                <span className="text-xs text-gray-400">
                  Last sync: {new Date(settings.lastSync).toLocaleTimeString()}
                </span>
              </div>
            </div>
            <button
              onClick={handleSync}
              disabled={isSyncing}
              className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-xs font-bold rounded-lg text-gray-300 transition-colors border border-gray-700"
            >
              {isSyncing ? "Syncing..." : "Force Sync"}
            </button>
          </div>

          <div
            onClick={() => navigate("/settings/backup")}
            className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <HardDrive size={18} />
              </div>
              <div>
                <span className="text-gray-200 font-medium block">
                  Backup & Restore
                </span>
                <span className="text-xs text-gray-400">
                  Create and manage backups
                </span>
              </div>
            </div>
            <ChevronRight
              size={18}
              className="text-gray-400 group-hover:text-white"
            />
          </div>

          <div
            onClick={() => navigate("/settings/audit-logs")}
            className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
                <Activity size={18} />
              </div>
              <span className="text-gray-200 font-medium">Audit Logs</span>
            </div>
            <ChevronRight
              size={18}
              className="text-gray-400 group-hover:text-white"
            />
          </div>

          <div className="p-4 flex items-center gap-4">
            <button
              onClick={() => setActiveModal("privacy")}
              className="text-xs text-gray-400 hover:text-white underline"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => setActiveModal("terms")}
              className="text-xs text-gray-400 hover:text-white underline"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <button
          onClick={() => {
            lock();
            navigate("/", { replace: true });
          }}
          className="w-full flex items-center justify-center gap-2 py-4 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-xl transition-colors font-medium border border-transparent hover:border-amber-500/20"
        >
          <Lock size={20} />
          Lock Vault
        </button>

        <button
          onClick={async () => {
            if (!(await signOutWithWarning())) return;
            navigate("/", { replace: true });
          }}
          className="w-full flex items-center justify-center gap-2 py-4 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl transition-colors font-medium border border-transparent hover:border-red-500/20"
        >
          <LogOut size={20} />
          Sign Out
        </button>
      </div>

      <div className="text-center text-xs text-gray-400 pb-8 flex flex-col gap-1">
        <span className="font-bold">HUSHKEY VAULT</span>
        <span>Version {__APP_VERSION__}</span>
        <span>© {new Date().getFullYear()} Hushkey Vault</span>
      </div>
    </div>
  );
};

export default Settings;
