import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  UserProfile,
  Item,
  Vault,
  LogEntry,
  AppSettings,
  AccentColor,
  AppNotification,
  NotificationType,
} from "./types";
import { storageService } from "./src/services/storage";
import { Feedback } from "./src/components/ui/Feedback";
import { INITIAL_USER } from "./src/services/mockData";
import { useAuthStore } from "./src/stores/auth";
import DatabaseService from "./src/services/database";
import {
  requestNotificationPermission,
  requestClipboardPermission,
} from "./src/services/pwa";
import { supabase } from "./src/supabaseClient";
import { useAuthRedirect } from "./src/hooks/useAuthRedirect";
import AppLayout from "./src/components/Layout";
import PWAUpdater from "./src/components/PWAUpdater";
import ScreenshotProtection from "./src/components/ScreenshotProtection";

const LoginV2 = React.lazy(() => import("./src/pages/LoginV2"));
const OnboardingFlow = React.lazy(() => import("./src/components/OnboardingFlow"));
const DeviceSetup = React.lazy(() => import("./src/components/DeviceSetup"));
const ProtectVault = React.lazy(() => import("./src/components/auth/ProtectVault"));
const Items = React.lazy(() => import("./src/pages/Items"));
const Vaults = React.lazy(() => import("./src/pages/Vaults"));
const Guardian = React.lazy(() => import("./src/pages/Guardian"));
const Settings = React.lazy(() => import("./src/pages/Settings"));
const NotificationsSettings = React.lazy(() => import("./src/pages/NotificationsSettings"));
const CategoriesSettings = React.lazy(() => import("./src/pages/CategoriesSettings"));
const AuditLogsSettings = React.lazy(() => import("./src/pages/AuditLogsSettings"));
const BackupSettings = React.lazy(() => import("./src/pages/BackupSettings"));
const ItemDetail = React.lazy(() => import("./src/pages/ItemDetail"));
const Trash = React.lazy(() => import("./src/pages/Trash"));
const ShareAccess = React.lazy(() => import("./src/pages/ShareAccess"));
const Shares = React.lazy(() => import("./src/pages/Shares"));
const ImportData = React.lazy(() => import("./src/pages/ImportData"));

// --- Accent colours ---
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
// The Tailwind colours. White text sits on 600 and 700: emerald, amber and cyan
// are too light for that, so from 600 on they use the next darker step.
const ACCENTS: Record<AccentColor, string> = {
  violet: "f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95",
  blue: "eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a",
  emerald: "ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 047857 065f46 064e3b 022c22",
  rose: "fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 be123c 9f1239 881337",
  amber: "fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b b45309 92400e 78350f 451a03",
  cyan: "ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0e7490 155e75 164e63 083344",
};

/** "7c3aed" -> "124 58 237" */
const channels = (hex: string) =>
  [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(" ");

// --- Contexts ---

interface AuthContextType {
  user: UserProfile | null;
  updateUserProfile: (user: Partial<UserProfile>) => void;
  isAuthenticated: boolean;
  login: (pin: string) => boolean;
  loginWithBiometrics: () => Promise<boolean>;
  logout: () => void;
  reportFailedLogin: () => void;
}

interface DataContextType {
  items: Item[]; // Active items
  vaults: Vault[]; // Active vaults
  trashItems: Item[]; // Deleted items
  trashVaults: Vault[]; // Deleted vaults
  logs: LogEntry[];
  settings: AppSettings;
  notifications: AppNotification[];
  unreadNotificationCount: number;
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (id: string) => void; // Soft delete
  restoreItem: (id: string) => void;
  permanentlyDeleteItem: (id: string) => void;
  addVault: (vault: Vault) => void;
  updateVault: (vault: Vault) => void;
  deleteVault: (id: string) => void; // Soft delete
  restoreVault: (id: string) => void;
  permanentlyDeleteVault: (id: string) => void;
  updateSettings: (settings: AppSettings) => void;
  addLog: (action: LogEntry["action"], details: string) => void;
  refreshData: () => void;
  triggerNotification: (
    title: string,
    message: string,
    type: NotificationType,
    configKey?: keyof AppSettings["notifications"]
  ) => void;
  markNotificationsRead: () => void;
  clearNotifications: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const DataContext = createContext<DataContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error("useData must be used within DataProvider");
  return context;
};

// --- Providers ---

const DataProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [allVaults, setAllVaults] = useState<Vault[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(
    storageService.getSettings()
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const { isUnlocked } = useAuthStore();

  const refreshData = useCallback(() => {
    setAllItems(storageService.getItems());
    setAllVaults(storageService.getVaults());
    setLogs(storageService.getLogs());
    setSettings(storageService.getSettings());

    // Sync notifications from remote if user exists
    const { user } = useAuthStore.getState();
    if (user && user.id) {
      import("./src/services/notificationService").then(({ default: notificationService }) => {
        notificationService.syncNotifications(user.id).then((notifs) => {
          setNotifications(notifs);
        });
      });
    } else {
      // Fallback to local only if absolutely no user yet (e.g. login screen)
      // But getNotifications might return mock data if not careful.
      // Better to clear if no user.
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Re-sync notifications after unlock so login-time notifications (new device, etc.) are visible
  useEffect(() => {
    if (!isUnlocked) return;
    const { user } = useAuthStore.getState();
    if (!user?.id) return;
    import("./src/services/notificationService").then(({ default: notificationService }) => {
      notificationService.syncNotifications(user.id).then(setNotifications);
    });
  }, [isUnlocked]);

  // Check system health on load (Expiry, Backup)
  useEffect(() => {
    if (allItems.length === 0) return;

    const checkHealth = () => {
      const currentSettings = storageService.getSettings();

      // 1. Expiry Check
      if (currentSettings.notifications.expiryReminders) {
        const now = new Date();
        let expiringCount = 0;
        allItems.forEach((i) => {
          if (i.deletedAt) return;
          let expiryDate: Date | null = null;
          if (i.data.expiry) {
            const [m, y] = i.data.expiry.split("/");
            if (m && y)
              expiryDate = new Date(2000 + parseInt(y), parseInt(m) - 1);
          }
          if (i.data.validTill && !isNaN(Date.parse(i.data.validTill))) {
            expiryDate = new Date(i.data.validTill);
          }
          if (expiryDate) {
            const diffTime = expiryDate.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays > 0 && diffDays < 30) {
              expiringCount++;
            }
          }
        });

        if (expiringCount > 0) {
          // Only notify if we haven't today (simple check omitted for brevity, in real app store 'lastCheck')
          // For demo, we just trigger it once per session load
        }
      }

      // 2. Backup Check
      if (currentSettings.notifications.backupHealth) {
        const lastSync = new Date(currentSettings.lastSync);
        const daysSinceSync =
          (new Date().getTime() - lastSync.getTime()) / (1000 * 3600 * 24);
        if (daysSinceSync > 7) {
          triggerNotification(
            "Backup Overdue",
            `Your last backup was ${Math.floor(
              daysSinceSync
            )} days ago. Please sync your vault.`,
            NotificationType.ALERT,
            "backupHealth"
          );
        }
      }

      // 3. Monthly Report (Simulated)
      if (currentSettings.notifications.monthlyReport) {
        // Mock check: if it's the 1st of the month
        if (new Date().getDate() === 1) {
          triggerNotification(
            "Monthly Security Report",
            "Your monthly vault security analysis is ready to view.",
            NotificationType.INFO,
            "monthlyReport"
          );
        }
      }
    };

    // Delay check slightly to not block render
    const timer = setTimeout(checkHealth, 2000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allItems.length]);

  // Apply Accent Color Effect
  useEffect(() => {
    const palette = ACCENTS[settings.accentColor] || ACCENTS.violet;
    const root = document.documentElement;
    palette.split(" ").forEach((hex, i) => {
      root.style.setProperty(`--color-primary-${SHADES[i]}`, channels(hex));
    });
  }, [settings.accentColor]);

  const addLog = (action: LogEntry["action"], details: string) => {
    const log: LogEntry = {
      id: String((window.crypto as any).randomUUID()),
      timestamp: new Date().toISOString(),
      action,
      details,
    };
    storageService.addLog(log);
    setLogs(storageService.getLogs());
  };

  const triggerNotification = (
    title: string,
    message: string,
    type: NotificationType,
    configKey?: keyof AppSettings["notifications"]
  ) => {
    // Check if this type of notification is enabled in settings
    const currentSettings = storageService.getSettings();
    if (configKey && !currentSettings.notifications[configKey]) {
      return;
    }

    const { user } = useAuthStore.getState();
    if (!user || !user.id) return;

    import("./src/services/notificationService").then(({ default: notificationService }) => {
      notificationService
        .sendNotification(
          user.id,
          type,
          title,
          message,
          currentSettings.notifications
        )
        .then((newNotif) => {
          if (newNotif) {
            setNotifications((prev) => [newNotif, ...prev]);
            const updated = [
              newNotif,
              ...storageService.getNotifications(),
            ].slice(0, 50);
            storageService.saveNotifications(updated);
          }
        });
    });
  };

  const markNotificationsRead = () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    storageService.saveNotifications(updated);

    // Sync mark read to server
    const { user } = useAuthStore.getState();
    if (user && user.id) {
      const unread = notifications.filter((n) => !n.read);
      if (unread.length > 0) {
        import("./src/services/notificationService").then(({ default: notificationService }) => {
          unread.forEach((n) => notificationService.markAsRead(user.id, n.id));
        });
      }
    }
  };

  const clearNotifications = () => {
    setNotifications([]);
    storageService.saveNotifications([]);
    const { user } = useAuthStore.getState();
    if (user && user.id) {
      import("./src/services/notificationService").then(({ default: notificationService }) => {
        notificationService.clearAll(user.id);
      });
    }
  };

  // Derived state for consumers
  const items = useMemo(() => allItems.filter((i) => !i.deletedAt), [allItems]);
  const trashItems = useMemo(
    () => allItems.filter((i) => i.deletedAt),
    [allItems]
  );

  const vaults = useMemo(
    () => allVaults.filter((v) => !v.deletedAt),
    [allVaults]
  );
  const trashVaults = useMemo(
    () => allVaults.filter((v) => v.deletedAt),
    [allVaults]
  );
  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // --- Items ---

  const addItem = (item: Item) => {
    const newItems = [...allItems, item];
    setAllItems(newItems);
    storageService.saveItems(newItems);
    addLog("CREATE", `Created item ${String(item.name)}`);

    // Check shared vault
    const vault = allVaults.find((v) => v.id === item.vaultId);
    if (vault && vault.isShared) {
      triggerNotification(
        "Shared Vault Update",
        `New item '${item.name}' added to shared vault '${vault.name}'`,
        NotificationType.INFO,
        "sharedVaultUpdates"
      );
    }
  };

  const updateItem = (updatedItem: Item) => {
    const newItems = allItems.map((i) =>
      i.id === updatedItem.id ? updatedItem : i
    );
    setAllItems(newItems);
    storageService.saveItems(newItems);
    addLog("UPDATE", `Updated item ${updatedItem.name}`);

    // Check shared vault
    const vault = allVaults.find((v) => v.id === updatedItem.vaultId);
    if (vault && vault.isShared) {
      triggerNotification(
        "Shared Vault Update",
        `Item '${updatedItem.name}' updated in shared vault '${vault.name}'`,
        NotificationType.INFO,
        "sharedVaultUpdates"
      );
    }
  };

  const deleteItem = (id: string) => {
    // Soft delete
    const item = allItems.find((i) => i.id === id);
    if (item) {
      const updatedItem = { ...item, deletedAt: new Date().toISOString() };
      const newItems = allItems.map((i) => (i.id === id ? updatedItem : i));
      setAllItems(newItems);
      storageService.saveItems(newItems);
      addLog("DELETE", `Moved item ${item.name} to trash`);

      // Check shared vault
      const vault = allVaults.find((v) => v.id === item.vaultId);
      if (vault && vault.isShared) {
        triggerNotification(
          "Shared Vault Update",
          `Item '${item.name}' removed from shared vault '${vault.name}'`,
          NotificationType.INFO,
          "sharedVaultUpdates"
        );
      }
    }
  };

  const restoreItem = (id: string) => {
    const item = allItems.find((i) => i.id === id);
    if (item) {
      const updatedItem = { ...item, deletedAt: undefined };
      const newItems = allItems.map((i) => (i.id === id ? updatedItem : i));
      setAllItems(newItems);
      storageService.saveItems(newItems);
      addLog("RESTORE", `Restored item ${item.name}`);
    }
  };

  const permanentlyDeleteItem = (id: string) => {
    const item = allItems.find((i) => i.id === id);
    const newItems = allItems.filter((i) => i.id !== id);
    setAllItems(newItems);
    storageService.saveItems(newItems);
    if (item) {
      addLog("PERMANENT_DELETE", `Permanently deleted item ${item.name}`);
    }
  };

  // --- Vaults ---

  const addVault = (vault: Vault) => {
    const newVaults = [...allVaults, vault];
    setAllVaults(newVaults);
    storageService.saveVaults(newVaults);
    addLog("CREATE", `Created vault ${vault.name}`);
  };

  const updateVault = (updatedVault: Vault) => {
    const newVaults = allVaults.map((v) =>
      v.id === updatedVault.id ? updatedVault : v
    );
    setAllVaults(newVaults);
    storageService.saveVaults(newVaults);
    addLog("UPDATE", `Updated vault ${updatedVault.name}`);
  };

  const deleteVault = (id: string) => {
    // Soft delete
    const vault = allVaults.find((v) => v.id === id);
    if (vault) {
      const timestamp = new Date().toISOString();

      // Update Vault
      const updatedVault = { ...vault, deletedAt: timestamp };
      const newVaults = allVaults.map((v) => (v.id === id ? updatedVault : v));
      setAllVaults(newVaults);
      storageService.saveVaults(newVaults);

      // Update Items (Soft delete items in this vault)
      const newItems = allItems.map((i) => {
        if (i.vaultId === id && !i.deletedAt) {
          return { ...i, deletedAt: timestamp };
        }
        return i;
      });
      setAllItems(newItems);
      storageService.saveItems(newItems);

      addLog("DELETE", `Moved vault ${vault.name} to trash`);
    }
  };

  const restoreVault = (id: string) => {
    const vault = allVaults.find((v) => v.id === id);
    if (vault) {
      const vaultDeletedAt = vault.deletedAt;
      const updatedVault = { ...vault, deletedAt: undefined };
      const newVaults = allVaults.map((v) => (v.id === id ? updatedVault : v));
      setAllVaults(newVaults);
      storageService.saveVaults(newVaults);

      // Restore items that were deleted at the same time as the vault
      if (vaultDeletedAt) {
        const newItems = allItems.map((i) => {
          if (i.vaultId === id && i.deletedAt === vaultDeletedAt) {
            return { ...i, deletedAt: undefined };
          }
          return i;
        });
        setAllItems(newItems);
        storageService.saveItems(newItems);
      }

      addLog("RESTORE", `Restored vault ${vault.name}`);
    }
  };

  const permanentlyDeleteVault = (id: string) => {
    const vault = allVaults.find((v) => v.id === id);
    const newVaults = allVaults.filter((v) => v.id !== id);
    setAllVaults(newVaults);
    storageService.saveVaults(newVaults);

    // Also permanently delete all items in this vault (both active and trash)
    const newItems = allItems.filter((i) => i.vaultId !== id);
    setAllItems(newItems);
    storageService.saveItems(newItems);

    if (vault) {
      addLog("PERMANENT_DELETE", `Permanently deleted vault ${vault.name}`);
    }
  };

  const updateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    storageService.saveSettings(newSettings);
    // Not logging setting changes to avoid spam

    // If push notifications enabled, request permission
    if (
      newSettings.notifications.pushNotifications &&
      "Notification" in window &&
      Notification.permission !== "granted"
    ) {
      Notification.requestPermission();
    }
  };

  return (
    <DataContext.Provider
      value={{
        items,
        vaults,
        trashItems,
        trashVaults,
        logs,
        settings,
        notifications,
        unreadNotificationCount,
        addItem,
        updateItem,
        deleteItem,
        restoreItem,
        permanentlyDeleteItem,
        addVault,
        updateVault,
        deleteVault,
        restoreVault,
        permanentlyDeleteVault,
        updateSettings,
        addLog,
        refreshData,
        triggerNotification,
        markNotificationsRead,
        clearNotifications,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<UserProfile>(storageService.getUser());
  const { triggerNotification } = useData() || {
    triggerNotification: () => { },
  }; // Handle context not ready initial render
  const navigate = useNavigate();

  const login = (pin: string) => {
    if (pin === user.pinHash) {
      setIsAuthenticated(true);
      storageService.addLog({
        id: String((window.crypto as any).randomUUID()),
        timestamp: new Date().toISOString(),
        action: "LOGIN",
        details: "User logged in via PIN",
      });
      // Simulate New Device Login Check
      // In reality, check local storage for a device UUID. If new, trigger.
      const deviceId = localStorage.getItem("sentinel_device_id");
      if (!deviceId) {
        localStorage.setItem("sentinel_device_id", crypto.randomUUID());
        // Need to defer this slightly as triggerNotification relies on DataContext which is parent/sibling
        // Actually AuthProvider wraps DataProvider is WRONG order if Auth needs Data.
        // FIX: DataProvider should be inside AuthProvider, OR they should be independent.
        // Current structure: AuthProvider -> DataProvider.
        // But useData() won't work inside AuthProvider component body because it's not a child of DataProvider.
        // Refactoring: Move trigger logic for login OUT of here or restructure.
        // Alternative: Pass trigger to login function from the component calling it?
        // Simplest fix for this architecture: Handle the notification in the Login Component upon success.
      }
      return true;
    }
    return false;
  };

  const loginWithBiometrics = async () => {
    // Simulation of biometric delay
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const success = true;

    if (success) {
      setIsAuthenticated(true);
      storageService.addLog({
        id: String((window.crypto as any).randomUUID()),
        timestamp: new Date().toISOString(),
        action: "LOGIN",
        details: "User logged in via Biometrics",
      });
    }
    return success;
  };

  const reportFailedLogin = () => {
    // Logic handled in Login component to access DataContext
  };

  const logout = () => {
    setIsAuthenticated(false);
    navigate("/", { replace: true });
  };

  const updateUserProfile = (updates: Partial<UserProfile>) => {
    setUser((prev) => {
      const newUser = { ...prev, ...updates };
      storageService.saveUser(newUser);
      return newUser;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        login,
        loginWithBiometrics,
        logout,
        updateUserProfile,
        reportFailedLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// --- Main App Logic ---

export const AppRoutes = () => {
  const appView = useAuthRedirect();
  const location = useLocation();
  const navigate = useNavigate();

  // Share links work without signing in.
  // With HashRouter, location.pathname is the route path (e.g., "/share/token")
  const isShareRoute = location.pathname.startsWith("/share/");

  useEffect(() => {
    if (isShareRoute) return;
    if (appView === "app" && location.pathname === "/") {
      // Just unlocked — push into the app
      navigate("/vaults", { replace: true });
    } else if (appView !== "app" && appView !== "loading" && location.pathname !== "/") {
      // Locked, signed-out or in setup — collapse history to root so back button can't reach vault pages
      navigate("/", { replace: true });
    }
  }, [appView, isShareRoute, location.pathname, navigate]);

  // Keep this below all hooks: React needs the same hooks on every render
  if (isShareRoute) {
    return (
      <React.Suspense fallback={null}>
        <Routes>
          {/* key: start clean when another link opens in the same tab */}
          <Route
            path="/share/:token"
            element={<ShareAccess key={location.pathname + location.hash} />}
          />
        </Routes>
      </React.Suspense>
    );
  }

  if (appView === "login") return <React.Suspense fallback={null}><LoginV2 /></React.Suspense>;
  if (appView === "setup") return <React.Suspense fallback={null}><OnboardingFlow /></React.Suspense>;
  if (appView === "device") return <React.Suspense fallback={null}><DeviceSetup /></React.Suspense>;
  if (appView === "protect") return <React.Suspense fallback={null}><ProtectVault /></React.Suspense>;
  if (appView !== "app") return null;

  return (
    <React.Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<Navigate to="/vaults" replace />} />
          <Route path="vaults" element={<Vaults />} />
          <Route path="items" element={<Items />} />
          <Route path="items/:itemId" element={<ItemDetail />} />
          <Route path="items/new" element={<ItemDetail isNew />} />
          <Route path="guardian" element={<Guardian />} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/notifications" element={<NotificationsSettings />} />
          <Route path="settings/categories" element={<CategoriesSettings />} />
          <Route path="settings/audit-logs" element={<AuditLogsSettings />} />
          <Route path="settings/backup" element={<BackupSettings />} />
          <Route path="import" element={<ImportData />} />
          <Route path="trash" element={<Trash />} />
          <Route path="shares" element={<Shares />} />
        </Route>
      </Routes>
    </React.Suspense>
  );
};

const App: React.FC = () => {
  const { hydrate, isLoading, user, isUnlocked } = useAuthStore();

  useEffect(() => {
    hydrate();

    // Request PWA permissions
    requestNotificationPermission();
    requestClipboardPermission();

  }, [hydrate]);

  // Sync on app start and online events
  useEffect(() => {
    if (!user || !isUnlocked) return;

    const syncData = async () => {
      if (navigator.onLine) {
        try {
          const SyncService = (await import("./src/services/syncService"))
            .default;
          await SyncService.processSyncQueue();
        } catch (error) {
          console.error("Sync failed:", error);
        }
      }
    };

    // Sync on app start
    syncData();

    // Sync when coming back online
    const handleOnline = () => {
      console.log("Back online, syncing...");
      syncData();
    };

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [user, isUnlocked]);

  // Auto-cleanup expired trash on app launch
  // TODO: Change to cron job
  useEffect(() => {
    const cleanupTrash = async () => {
      if (!user || !isUnlocked) return;

      try {
        const { useTrashStore } = await import("./src/stores/trashStore");
        const { cleanupExpiredTrash } = useTrashStore.getState();
        const autoDeleteDays = await DatabaseService.getAutoDeleteDays(user.id);
        await cleanupExpiredTrash(autoDeleteDays);
      } catch (error) {
        console.error("Failed to cleanup expired trash:", error);
      }
    };

    if (user && isUnlocked) {
      cleanupTrash();
    }
  }, [user, isUnlocked]);

  // Same as in index.html, so that nothing jumps
  if (isLoading) {
    return (
      <div className="loading-screen">
        <img src="/hushkey-icon.png" alt="" className="loading-logo" />
        <div className="loading-text">Opening HushKey</div>
      </div>
    );
  }

  // Wrap everything in HashRouter so Login can use useNavigate
  return (
    <HashRouter>
      <DataProvider>
        <AuthProvider>
          <PWAUpdater />
          <ScreenshotProtection />
          <AppRoutes />
          <Feedback />
        </AuthProvider>
      </DataProvider>
    </HashRouter>
  );
};

export default App;
