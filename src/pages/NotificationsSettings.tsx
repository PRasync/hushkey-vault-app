import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";
import { useData } from "../../App";
import DatabaseService from "../services/database";
import { sendTestAlert } from "../services/securityAlerts";
import { NOTIFICATION_COLUMNS, readNotificationSettings } from "../utils/notificationSettings";
import { ChevronLeft, Bell, Mail, Shield, Lock } from "lucide-react";
import { toastError } from "../stores/feedback";
import { Switch } from "../components/ui/Switch";

const NotificationsSettings: React.FC = () => {
  const navigate = useNavigate();
  const { user: authUser } = useAuthStore();
  const { settings, updateSettings } = useData();
  const [userSettings, setUserSettings] = React.useState<any>(null);

  React.useEffect(() => {
    const loadSettings = async () => {
      if (!authUser) return;
      try {
        const dbSettings = await DatabaseService.getUserSettings(authUser.id);
        setUserSettings(dbSettings);
        // Another device may have changed them
        updateSettings({ ...settings, notifications: readNotificationSettings(dbSettings) });
      } catch (err) {
        console.error("Error loading settings:", err);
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

  const handleNotificationChange = async (key: string, value: boolean) => {
    const dbKey = NOTIFICATION_COLUMNS[key as keyof typeof NOTIFICATION_COLUMNS];
    const newSettings = { ...userSettings, [dbKey]: value };
    await saveSettingsToDB(newSettings);
    updateSettings({
      ...settings,
      notifications: { ...settings.notifications, [key]: value },
    });
  };

  const [isTesting, setIsTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{ ok: boolean; text: string } | null>(null);
  const sendTest = async () => {
    if (!authUser) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await sendTestAlert(authUser.id);
      setTestResult({
        ok: true,
        text: result === "sent"
          ? `Email sent to ${authUser.email}. Look in your spam folder too.`
          : "Look at the bell. Email is turned off.",
      });
    } catch (err: any) {
      setTestResult({ ok: false, text: err.message });
    } finally {
      setIsTesting(false);
    }
  };

  const pushEnabled = settings.notifications.pushNotifications;
  const emailEnabled = settings.notifications.emailNotifications;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      <div className="flex items-center gap-4 mb-6">
        <button aria-label="Back"
          onClick={() => navigate("/settings")}
          className="tap p-2 hover:bg-gray-800 rounded-lg transition-colors"
        >
          <ChevronLeft size={24} className="text-gray-400" />
        </button>
        <h1 className="text-3xl font-bold text-white">Notifications</h1>
      </div>

      {/* Push & Email Toggles */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-800">
        <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
              <Bell size={18} />
            </div>
            <div>
              <span className="text-gray-200 font-medium block">
                Push Notifications
              </span>
              <span className="text-xs text-gray-400">
                Browser/Device alerts
              </span>
            </div>
          </div>
          <Switch
            label="Push notifications"
            checked={pushEnabled}
            onChange={(val) =>
              handleNotificationChange("pushNotifications", val)
            }
          />
        </div>

        <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gray-800 rounded-lg text-gray-400">
              <Mail size={18} />
            </div>
            <div>
              <span className="text-gray-200 font-medium block">
                Email Notifications
              </span>
              <span className="text-xs text-gray-400">
                Send to {authUser?.email}
              </span>
            </div>
          </div>
          <Switch
            label="Email notifications"
            checked={emailEnabled}
            onChange={(val) =>
              handleNotificationChange("emailNotifications", val)
            }
          />
        </div>
      </div>

      {testResult && (
        <p
          role="status"
          className={`p-3 rounded-lg text-sm ${testResult.ok ? "bg-emerald-900/40 text-emerald-200" : "bg-red-900/40 text-red-200"}`}
        >
          {testResult.text}
        </p>
      )}
      <div className="flex justify-end">
        <button
          onClick={sendTest}
          disabled={isTesting}
          className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors text-sm font-medium"
        >
          {isTesting ? "Sending..." : "Send Test Notification"}
        </button>
      </div>

      {/* Application Alerts */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold text-gray-400 px-2 flex items-center gap-2">
          <Lock size={14} /> Application Alerts
        </h3>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-800">
          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Weak/Reused Passwords
              </span>
              <span className="text-xs text-gray-400">
                Guardian analysis alerts for vulnerable credentials
              </span>
            </div>
            <Switch
              label="Weak or reused passwords"
              checked={settings.notifications.weakPasswordAlerts}
              onChange={(val) =>
                handleNotificationChange("weakPasswordAlerts", val)
              }
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Expiry Reminders
              </span>
              <span className="text-xs text-gray-400">
                Notify before cards or IDs expire (30 days)
              </span>
            </div>
            <Switch
              label="Expiry reminders"
              checked={settings.notifications.expiryReminders}
              onChange={(val) =>
                handleNotificationChange("expiryReminders", val)
              }
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Backup Health
              </span>
              <span className="text-xs text-gray-400">
                Alert if backup is outdated or fails
              </span>
            </div>
            <Switch
              label="Backup health"
              checked={settings.notifications.backupHealth}
              onChange={(val) => handleNotificationChange("backupHealth", val)}
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Shared Vault Updates
              </span>
              <span className="text-xs text-gray-400">
                Notify when items are changed in shared vaults
              </span>
            </div>
            <Switch
              label="Shared vault updates"
              checked={settings.notifications.sharedVaultUpdates}
              onChange={(val) =>
                handleNotificationChange("sharedVaultUpdates", val)
              }
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Monthly Security Report
              </span>
              <span className="text-xs text-gray-400">
                Regular summary of your vault health
              </span>
            </div>
            <Switch
              label="Monthly security report"
              checked={settings.notifications.monthlyReport}
              onChange={(val) => handleNotificationChange("monthlyReport", val)}
              disabled={!pushEnabled}
            />
          </div>
        </div>
      </div>

      {/* Security Alerts */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold text-gray-400 px-2 flex items-center gap-2">
          <Shield size={14} /> Security Alerts
        </h3>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-800">
          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                New Device Login Alert
              </span>
              <span className="text-xs text-gray-400">
                When your account is accessed from a new browser
              </span>
            </div>
            <Switch
              label="New device sign-in"
              checked={settings.notifications.newDeviceLogin}
              onChange={(val) =>
                handleNotificationChange("newDeviceLogin", val)
              }
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Failed Login Attempts
              </span>
              <span className="text-xs text-gray-400">
                Notify on incorrect PIN or biometric failures
              </span>
            </div>
            <Switch
              label="Failed unlock attempts"
              checked={settings.notifications.failedLoginAttempts}
              onChange={(val) =>
                handleNotificationChange("failedLoginAttempts", val)
              }
              disabled={!pushEnabled}
            />
          </div>

          <div className="p-4 flex items-center justify-between hover:bg-gray-850/50 transition-colors">
            <div className="flex-1 pr-4">
              <span className="text-gray-200 font-medium text-sm block mb-1">
                Session Monitoring
              </span>
              <span className="text-xs text-gray-400">
                Alerts for unusual session activity
              </span>
            </div>
            <Switch
              label="Session alerts"
              checked={settings.notifications.sessionAlerts}
              onChange={(val) => handleNotificationChange("sessionAlerts", val)}
              disabled={!pushEnabled}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotificationsSettings;
