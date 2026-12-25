import React, { useEffect, useState } from "react";
import { Bell, HardDrive, Mail, ShieldAlert, Smartphone } from "lucide-react";
import { useData } from "../../App";
import DatabaseService from "../services/database";
import { sendTestAlert } from "../services/securityAlerts";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { NOTIFICATION_COLUMNS, readNotificationSettings } from "../utils/notificationSettings";
import type { NotificationSettings } from "../../types";
import { PageHeader } from "../components/ui/PageHeader";
import { SettingGroup, SettingRow } from "../components/ui/SettingRow";
import { Switch } from "../components/ui/Switch";

// Only what the app really sends. The other columns in the database wait for their feature.
const HOW = [
  { key: "pushNotifications", icon: Bell, title: "On this device", text: "Shows a message of the browser or phone" },
  { key: "emailNotifications", icon: Mail, title: "By email", text: "" },
] as const;
const WHAT = [
  { key: "newDeviceLogin", icon: Smartphone, title: "New device", text: "Your account was opened on another device" },
  { key: "failedLoginAttempts", icon: ShieldAlert, title: "Failed unlock tries", text: "Someone entered a wrong PIN or passphrase" },
  { key: "backupHealth", icon: HardDrive, title: "Backup reminder", text: "Your backup is old, or you have none" },
] as const;

const NotificationsSettings: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const { settings, updateSettings } = useData();
  const [row, setRow] = useState<Record<string, any> | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    if (!user) return;
    DatabaseService.getUserSettings(user.id).then(
      (saved) => {
        setRow(saved);
        // Another device may have changed them
        updateSettings({ ...settings, notifications: readNotificationSettings(saved) });
      },
      (error) => console.error("Error loading settings:", error)
    );
  }, [user?.id]);

  const change = async (key: keyof NotificationSettings, value: boolean) => {
    if (!user) return;
    const before = settings.notifications;
    const next = { ...row, [NOTIFICATION_COLUMNS[key]]: value };
    updateSettings({ ...settings, notifications: { ...before, [key]: value } });
    try {
      await DatabaseService.saveUserSettings(user.id, next as any);
      setRow(next);
    } catch (error) {
      console.error("Error saving settings:", error);
      updateSettings({ ...settings, notifications: before });
      toastError("This was not saved. Check your connection and try again.");
    }
  };

  const sendTest = async () => {
    if (!user) return;
    setIsTesting(true);
    try {
      const result = await sendTestAlert(user.id);
      toast(result === "sent" ? `Email sent to ${user.email}. Look in your spam folder too.` : "Look at the bell. Email is turned off.");
    } catch (error: any) {
      toastError(error.message);
    } finally {
      setIsTesting(false);
    }
  };

  const rows = (list: typeof HOW | typeof WHAT) =>
    list.map(({ key, icon, title, text }) => (
      <SettingRow key={key} icon={icon} title={title} text={text || `To ${user?.email}`}>
        <Switch label={title} checked={settings.notifications[key]} onChange={(value) => change(key, value)} />
      </SettingRow>
    ));

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader title="Notifications" backTo="/settings" backLabel="Settings" />
      <SettingGroup title="How">{rows(HOW)}</SettingGroup>
      <div>
        <SettingGroup title="What">{rows(WHAT)}</SettingGroup>
        <p className="mt-2 px-1 text-sm text-gray-400">
          The bell in the app always shows them. You always hear about a changed passphrase and a used recovery code.
        </p>
      </div>
      <button
        onClick={sendTest}
        disabled={isTesting}
        className="tap h-9 px-4 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white font-medium transition-colors disabled:opacity-50"
      >
        {isTesting ? "Sending…" : "Send a test"}
      </button>
    </div>
  );
};

export default NotificationsSettings;
