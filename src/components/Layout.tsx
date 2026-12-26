import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Archive, Bell, Check, Key, LayoutGrid, Lock, LogOut, PanelLeft, Plus, Search, Settings, Shield, Trash, Trash2,
} from "lucide-react";
import { useData } from "../../App";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { signOutWithWarning } from "../utils/signOut";
import { canLeave } from "../hooks/useUnsavedChanges";
import { useAutoLock } from "../hooks/useAutoLock";
import { NotificationType, type ItemType } from "../../types";
import { ItemTypePicker } from "./itemTypes";
import SyncStatus from "./SyncStatus";
import SearchOverlay from "./SearchOverlay";
import { Skeleton } from "./ui/Skeleton";
import { IconButton } from "./ui/IconButton";

const PAGES = [
  { to: "/vaults", icon: LayoutGrid, label: "Vaults" },
  { to: "/items", icon: Key, label: "Items" },
  { to: "/guardian", icon: Shield, label: "Guardian" },
  { to: "/archive", icon: Archive, label: "Archive" },
  { to: "/trash", icon: Trash2, label: "Trash" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

/** On phones, Settings leads to the archive and the trash. Their place is for a new item. */
const TABS = PAGES.filter(({ to }) => to !== "/archive" && to !== "/trash");
const tabClass = "flex-1 min-w-0 flex flex-col items-center gap-1 py-2 text-xs font-medium whitespace-nowrap transition-colors";

const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

const Logo = () => (
  <span className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center shrink-0">
    <img src="/hushkey-icon.png" alt="" width={22} height={22} />
  </span>
);

function useLock() {
  const navigate = useNavigate();
  const lock = useAuthStore((state) => state.lock);
  return () => {
    void lock();
    navigate("/", { replace: true });
  };
}

/** The menu at the left, on wide screens */
const Sidebar: React.FC<{ collapsed: boolean; onToggle: () => void }> = ({ collapsed, onToggle }) => {
  const navigate = useNavigate();
  const lock = useLock();
  const rowClass = `tap flex items-center gap-3 px-3 min-h-[40px] w-full rounded-lg font-medium transition-colors ${
    collapsed ? "justify-center" : ""
  }`;
  const text = (label: string) => (collapsed ? <span className="sr-only">{label}</span> : label);

  return (
    <aside
      className={`hidden md:flex flex-col h-screen bg-gray-950 border-r border-gray-850 fixed left-0 top-0 z-20 transition-[width] duration-300 ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      <div className={`px-5 py-4 flex items-center gap-3 ${collapsed ? "flex-col" : ""}`}>
        <Logo />
        {!collapsed && <span className="flex-1 text-lg font-bold text-white">HushKey</span>}
        <IconButton label={collapsed ? "Wide menu" : "Narrow menu"} onClick={onToggle}>
          <PanelLeft size={18} />
        </IconButton>
      </div>

      <nav aria-label="Main" className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {PAGES.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `${rowClass} ${isActive ? "bg-primary-600 text-white" : "text-gray-300 hover:bg-gray-850 hover:text-white"}`
            }
          >
            <Icon size={18} className="shrink-0" /> {text(label)}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-gray-850 space-y-1">
        <button onClick={lock} title={collapsed ? "Lock" : undefined} className={`${rowClass} text-gray-300 hover:bg-gray-850 hover:text-white`}>
          <Lock size={18} className="shrink-0" /> {text("Lock")}
        </button>
        <button
          onClick={async () => {
            if (await signOutWithWarning()) navigate("/", { replace: true });
          }}
          title={collapsed ? "Sign out" : undefined}
          className={`${rowClass} text-gray-300 hover:bg-gray-850 hover:text-white`}
        >
          <LogOut size={18} className="shrink-0" /> {text("Sign out")}
        </button>
      </div>
    </aside>
  );
};

const NOTIFICATION_ICONS = {
  [NotificationType.SECURITY]: <Shield size={18} className="text-red-400" />,
  [NotificationType.ALERT]: <Bell size={18} className="text-orange-400" />,
  [NotificationType.SUCCESS]: <Check size={18} className="text-green-400" />,
  [NotificationType.INFO]: <Bell size={18} className="text-blue-400" />,
};

const Notifications: React.FC = () => {
  const { notifications, unreadNotificationCount, markNotificationsRead, clearNotifications } = useData();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPress = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="md:relative" ref={box}>
      <IconButton
        label={unreadNotificationCount > 0 ? `Notifications, ${unreadNotificationCount} new` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={20} />
        {unreadNotificationCount > 0 && (
          <span className="absolute top-1 right-1.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-gray-950" />
        )}
      </IconButton>

      {open && (
        <div className="absolute z-50 top-full mt-2 inset-x-4 md:inset-x-auto md:right-0 md:w-96 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden animate-fade-in">
          <div className="pl-4 pr-2 py-2 border-b border-gray-800 flex items-center justify-between">
            <h2 className="font-bold text-white">Notifications</h2>
            {notifications.length > 0 && (
              <div className="flex gap-2">
                <IconButton label="Mark all as read" onClick={markNotificationsRead}><Check size={18} /></IconButton>
                <IconButton label="Delete all" onClick={clearNotifications}><Trash size={18} /></IconButton>
              </div>
            )}
          </div>
          <ul className="max-h-[60dvh] overflow-y-auto divide-y divide-gray-800">
            {notifications.length === 0 && <li className="py-8 text-center text-gray-400 text-xs">Nothing new</li>}
            {notifications.map((notification) => (
              <li key={notification.id} className="p-4 flex gap-3">
                <span className="mt-0.5">{NOTIFICATION_ICONS[notification.type] ?? NOTIFICATION_ICONS.INFO}</span>
                <div className="min-w-0">
                  <p className={notification.read ? "text-gray-300" : "font-bold text-white"}>
                    {notification.title}
                    {!notification.read && <span className="sr-only"> (new)</span>}
                  </p>
                  <p className="mt-0.5 text-gray-300 break-words">{notification.message}</p>
                  <p className="mt-1 text-xs text-gray-400">{new Date(notification.timestamp).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const Header: React.FC<{ onSearch: () => void }> = ({ onSearch }) => {
  const lock = useLock();
  return (
    <header className="sticky top-0 z-30 bg-gray-950 border-b border-gray-850 pt-[env(safe-area-inset-top)]">
      <div className="relative flex items-center gap-1 h-14 px-4 md:px-8">
        <span className="md:hidden flex items-center gap-2 mr-auto">
          <Logo />
          <span className="font-bold text-lg text-white">HushKey</span>
        </span>

        <button
          onClick={onSearch}
          className="tap hidden md:flex items-center gap-3 w-full max-w-xl h-9 px-4 mr-auto rounded-lg bg-gray-900 border border-gray-800 hover:border-gray-600 text-xs text-gray-400 transition-colors"
        >
          <Search size={18} /> Search your vault
          <kbd className="ml-auto">{SHORTCUT}</kbd>
        </button>

        <span className="mr-1 md:mr-2"><SyncStatus /></span>
        <IconButton label="Search" className="md:hidden" onClick={onSearch}><Search size={20} /></IconButton>
        <Notifications />
        <IconButton label="Lock" className="md:hidden" onClick={lock}><Lock size={20} /></IconButton>
      </div>
    </header>
  );
};

const AppLayout: React.FC = () => {
  const items = useItemStore((state) => state.items);
  const vaults = useVaultStore((state) => state.vaults);
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useAutoLock();

  useEffect(() => {
    setSearchOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const addItem = async (type: ItemType) => {
    setPicking(false);
    if (!(await canLeave())) return;
    // From the list of a vault, the item goes into that vault
    const vault = pathname === "/items" ? new URLSearchParams(search).get("vault") : null;
    navigate(`/items/new?type=${type}${vault ? `&vault=${vault}` : ""}`);
  };

  const tab = ({ to, icon: Icon, label }: (typeof PAGES)[number]) => (
    <NavLink
      key={to}
      to={to}
      className={({ isActive }) => `${tabClass} ${isActive ? "text-primary-400" : "text-gray-400"}`}
    >
      <Icon size={22} /> {label}
    </NavLink>
  );

  return (
    <div className="app min-h-screen bg-gray-950 text-gray-100 font-sans">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />

      <div className={`min-h-screen flex flex-col transition-[margin] duration-300 ${collapsed ? "md:ml-20" : "md:ml-64"}`}>
        <Header onSearch={() => setSearchOpen(true)} />
        <main className="flex-1 min-w-0 p-4 md:p-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8">
          {/* With the key, a new page shows its skeleton at once. Without it, the old page stays until the new one
              is there. Every new item starts with an empty form, also when a form is open already. */}
          <React.Suspense key={pathname === "/items/new" ? key : pathname} fallback={<Skeleton title />}>
            <Outlet />
          </React.Suspense>
        </main>
      </div>

      {picking && <ItemTypePicker onClose={() => setPicking(false)} onSelect={addItem} />}
      <SearchOverlay isOpen={searchOpen} onClose={() => setSearchOpen(false)} items={items} vaults={vaults} />

      {/* The menu at the bottom, on phones */}
      <nav
        aria-label="Main"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 flex bg-gray-950 border-t border-gray-850 pb-[env(safe-area-inset-bottom)]"
      >
        {TABS.slice(0, 2).map(tab)}
        <button type="button" onClick={() => setPicking(true)} className={`${tabClass} text-gray-200`}>
          <span className="w-10 h-[22px] flex items-center justify-center rounded-lg bg-primary-600 text-white"><Plus size={18} /></span>
          New item
        </button>
        {TABS.slice(2).map(tab)}
      </nav>
    </div>
  );
};

export default AppLayout;
