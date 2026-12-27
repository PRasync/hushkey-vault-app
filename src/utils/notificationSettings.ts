import type { NotificationSettings } from "../../types";

/** The column in user_settings of each notification setting */
export const NOTIFICATION_COLUMNS: Record<keyof NotificationSettings, string> = {
  pushNotifications: "notify_push_notifications",
  emailNotifications: "notify_email_notifications",
  weakPasswordAlerts: "notify_weak_password_alerts",
  expiryReminders: "notify_expiry_reminders",
  backupHealth: "notify_backup_health",
  sharedVaultUpdates: "notify_shared_vault_updates",
  monthlyReport: "notify_monthly_report",
  newDeviceLogin: "notify_new_device_login",
  failedLoginAttempts: "notify_failed_login_attempts",
  sessionAlerts: "notify_session_alerts",
};

/** Off by default, like in the database. All others are on. */
const OFF = ["pushNotifications", "sessionAlerts"];

export function readNotificationSettings(row: Record<string, unknown> | null): NotificationSettings {
  return Object.fromEntries(
    Object.entries(NOTIFICATION_COLUMNS).map(([name, column]) => [
      name,
      row?.[column] ?? !OFF.includes(name),
    ])
  ) as unknown as NotificationSettings;
}
