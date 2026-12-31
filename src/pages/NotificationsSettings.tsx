import React, { useEffect, useState } from "react";
import { Bell, HardDrive, Mail, ShieldAlert, Smartphone } from "lucide-react";
import { useData } from "../../App";
import DatabaseService, { type UserSettingsRow } from "../services/database";
import { sendTestAlert } from "../services/securityAlerts";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { NOTIFICATION_COLUMNS, readNotificationSettings } from "../utils/notificationSettings";
import type { NotificationSettings } from "../../types";
import { PageHeader } from "../components/ui/PageHeader";
import { SettingGroup, SettingRow } from "../components/ui/SettingRow";
import { Switch } from "../components/ui/Switch";
import { Button } from "../components/ui/Button";

// Only what the app really sends. The other columns in the database wait for their feature.
const HOW = [
  { key: "pushNotifications", icon: Bell, title: "On this device" },
  { key: "emailNotifications", icon: Mail, title: "By email" },
] as const;
const WHAT = [
  { key: "newDeviceLogin", icon: Smartphone, title: "Sign-in on a new device" },
  { key: "failedLoginAttempts", icon: ShieldAlert, title: "Failed unlock tries" },
  { key: "backupHealth", icon: HardDrive, title: "Backup reminder" },
] as const;

const NotificationsSettings: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const { settings, updateSettings } = useData();
  const [row, setRow] = useState<UserSettingsRow | null>(null);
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
      await DatabaseService.saveUserSettings(user.id, next);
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
    list.map(({ key, icon, title }) => (
      <SettingRow key={key} icon={icon} title={title} text={key === "emailNotifications" ? user?.email : undefined}>
        <Switch label={title} checked={settings.notifications[key]} onChange={(value) => change(key, value)} />
      </SettingRow>
    ));

  return (
    <div className="max-w-[var(--size-page)] mx-auto space-y-6">
      <PageHeader title="Notifications" backTo="/settings" backLabel="Settings" />
      <SettingGroup title="How">{rows(HOW)}</SettingGroup>
      <div>
        <SettingGroup title="What">{rows(WHAT)}</SettingGroup>
        <p className="mt-2 px-1 text-label text-dim">
          A changed passphrase or a used recovery code is always sent.
        </p>
      </div>
      <Button
        onClick={sendTest}
        disabled={isTesting}>
        {isTesting ? "Sending…" : "Send a test"}
      </Button>
    </div>
  );
};

export default NotificationsSettings;
