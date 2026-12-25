/** Tell the user when something important happens: in the app and by email */

import { supabase } from "../supabaseClient";
import DatabaseService from "./database";
import notificationService from "./notificationService";
import { NotificationType } from "../../types";
import type { NotificationSettings } from "../../types";
import { readNotificationSettings } from "../utils/notificationSettings";
import { describeDevice } from "../utils/device";

export type AlertKind =
  | "new_device" | "failed_unlock" | "passphrase_changed" | "recovery_used" | "test";

const ALERTS: Record<
  AlertKind,
  { title: string; message: () => string; setting?: keyof NotificationSettings }
> = {
  new_device: {
    title: "New sign-in",
    message: () => `Your account was opened on a new device: ${describeDevice()}.`,
    setting: "newDeviceLogin",
  },
  failed_unlock: {
    title: "Failed unlock tries",
    message: () => `Several tries to unlock your vault failed on ${describeDevice()}.`,
    setting: "failedLoginAttempts",
  },
  passphrase_changed: {
    title: "Passphrase or recovery code changed",
    message: () => `Changed on ${describeDevice()}.`,
  },
  recovery_used: {
    title: "Recovery code used",
    message: () => `Your vault was opened with the recovery code on ${describeDevice()}.`,
  },
  test: {
    title: "Test notification",
    message: () => "Your notifications work.",
  },
};

/** What went wrong with an email, in words for the user */
const EMAIL_PROBLEMS: Record<string, string> = {
  not_configured: "Email is not set up on the server yet (RESEND_API_KEY is missing).",
  database_not_ready: "The database is not ready for emails yet (run 012_security_emails.sql).",
  sender_not_verified:
    "The email service refused this address. It needs your own domain as sender (EMAIL_FROM).",
  too_many: "An email like this was sent a moment ago. Please wait a little.",
};

/** The text matches the server function, which writes the email itself. */
async function sendEmail(kind: AlertKind): Promise<void> {
  const { error } = await supabase.functions.invoke("send-email", {
    body: { kind, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  });
  if (!error) return;
  const code = await (error as any).context?.json?.()
    .then((body: any) => body.error, () => undefined);
  throw new Error(EMAIL_PROBLEMS[code] ?? "The email could not be sent.");
}

/** Never throws: an alert must not stop what the user is doing. */
export async function sendSecurityAlert(userId: string, kind: AlertKind): Promise<void> {
  try {
    const alert = ALERTS[kind];
    const settings = readNotificationSettings(await DatabaseService.getUserSettings(userId));
    await notificationService.sendNotification(
      userId, NotificationType.SECURITY, alert.title, alert.message(), settings, alert.setting
    );
    const wanted = !alert.setting || settings[alert.setting];
    if (wanted && settings.emailNotifications) await sendEmail(kind);
  } catch (error) {
    console.error(`Security alert ${kind} failed:`, error);
  }
}

/** Send the test, and say what happened. Throws when the email was not sent. */
export async function sendTestAlert(userId: string): Promise<"sent" | "email_off"> {
  const settings = readNotificationSettings(await DatabaseService.getUserSettings(userId));
  const { title, message } = ALERTS.test;
  await notificationService.sendNotification(
    userId, NotificationType.SECURITY, title, message(), settings
  );
  if (!settings.emailNotifications) return "email_off";
  await sendEmail("test");
  return "sent";
}
