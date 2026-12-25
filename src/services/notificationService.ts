import DatabaseService from "./database";
import { AppNotification, NotificationType, AppSettings } from "../../types";
import { storageService } from "./storage";
import { sendPushNotification } from "./pwa";

class NotificationService {
  /**
   * Save a notification for the bell in the app, and show it on the device
   * when that is turned on. Emails: see securityAlerts.ts
   */
  async sendNotification(
    userId: string,
    type: NotificationType,
    title: string,
    message: string,
    settings: AppSettings["notifications"],
    setting?: keyof AppSettings["notifications"]
  ): Promise<AppNotification | null> {
    let notification: AppNotification | null = null;
    try {
      notification = await DatabaseService.createNotification(userId, {
        type,
        title,
        message,
        read: false,
      });
    } catch (err) {
      console.error("Failed to save notification:", err);
    }

    if (settings.pushNotifications && (!setting || settings[setting])) {
      sendPushNotification(title, { body: message });
    }
    return notification;
  }

  /**
   * Fetch notifications (sync with DB)
   */
  async syncNotifications(userId: string): Promise<AppNotification[]> {
    try {
      const remote = await DatabaseService.getNotifications(userId);
      // Here we could merge with local if needed, but for now we trust remote
      storageService.saveNotifications(remote); // Cache locally
      return remote;
    } catch (err) {
      console.error("Sync notifications failed:", err);
      return storageService.getNotifications(); // Fallback to local
    }
  }

  async markAsRead(userId: string, notificationId: string) {
    // Optimistic update locally?
    const current = storageService.getNotifications();
    const updated = current.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    );
    storageService.saveNotifications(updated);

    // Update Remote
    try {
      await DatabaseService.markNotificationRead(notificationId);
    } catch (err) {
      console.error("Failed to mark read remote:", err);
    }
  }

  async clearAll(userId: string) {
    storageService.saveNotifications([]);
    try {
      await DatabaseService.clearNotifications(userId);
    } catch (err) {
      console.error("Failed to clear remote:", err);
    }
  }
}

export default new NotificationService();
