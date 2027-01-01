import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Archive, Bell, Check, Folder, Home as HomeIcon, Key, LayoutGrid, Lock, LogOut, Plus, Search, Settings, Shield, Trash, Trash2,
} from "lucide-react";
import { useData } from "../../App";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { signOutWithWarning } from "../utils/signOut";
import { canLeave } from "../hooks/useUnsavedChanges";
import { useAutoLock } from "../hooks/useAutoLock";
import { useCommandBarMode } from "../hooks/useCommandBarMode";
import { toast } from "../stores/feedback";
import { NotificationType, type ItemType, type Vault } from "../../types";
import { ItemTypePicker } from "./itemTypes";
import { CommandWorkspace } from "./CommandWorkspace";
import SyncStatus from "./SyncStatus";
import SearchOverlay from "./SearchOverlay";
import { VAULT_ICONS, vaultColor } from "./vaultLook";
import { Skeleton } from "./ui/Skeleton";
import { IconButton } from "./ui/IconButton";
import { Logo } from "./ui/Logo";
import { Painting } from "./Painting";

const PAGES = [
  { to: "/home", icon: HomeIcon, label: "Home" },
  { to: "/vaults", icon: LayoutGrid, label: "Vaults" },
  { to: "/items", icon: Key, label: "Items" },
  { to: "/guardian", icon: Shield, label: "Guardian" },
  { to: "/archive", icon: Archive, label: "Archive" },
  { to: "/trash", icon: Trash2, label: "Trash" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

/** On phones, Settings leads to the archive and the trash, and Home links to Vaults. */
const TABS = PAGES.filter(({ to }) => to !== "/archive" && to !== "/trash" && to !== "/vaults");

const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

function useLock() {
  const navigate = useNavigate();
  const lock = useAuthStore((state) => state.lock);
  return () => {
    void lock();
    navigate("/", { replace: true });
  };
}

/** A quiet count at the end of a place */
const Count: React.FC<{ value?: number }> = ({ value }) =>
  value === undefined ? null : (
    <em>
      <span className="sr-only">, </span>
      {value}
    </em>
  );

/** The places of the app, on wide screens. Below 1080px it is narrower and hides the word HushKey. */
const Sidebar: React.FC<{ onSearch: () => void }> = ({ onSearch }) => {
  const navigate = useNavigate();
  const lock = useLock();
  const { pathname, search } = useLocation();
  const allVaults = useVaultStore((state) => state.vaults);
  const items = useItemStore((state) => state.items);

  const vaults = allVaults.filter((vault) => !vault.deletedAt);
  const archivedIn = (vault?: Vault) =>
    items.filter((item) => item.archivedAt && !item.deletedAt && (!vault || item.vaultId === vault.id)).length;
  /** The server counts archived items too: it cannot see which ones they are */
  const countOf = (vault: Vault) => Math.max(0, vault.itemCount - archivedIn(vault));
  const total = vaults.length > 0 ? vaults.reduce((sum, vault) => sum + countOf(vault), 0) : undefined;
  const archived = archivedIn();

  const openVault = pathname === "/items" ? new URLSearchParams(search).get("vault") : null;
  const place = ({ to, icon: Icon, label }: (typeof PAGES)[number], count?: number) => (
    <NavLink key={to} to={to} className="hk-nav">
      <Icon size={18} className="shrink-0" /> {label} <Count value={count} />
    </NavLink>
  );

  return (
    <aside className="hidden md:flex flex-col fixed left-0 top-0 z-20 h-screen w-[200px] min-[1081px]:w-[var(--size-sidebar)] px-3 py-3.5 overflow-y-auto bg-glass backdrop-blur-2xl">
      <div className="flex items-center gap-1 pl-[9px]">
        <Logo />
        <span className="flex-1 min-w-0 ml-1.5 text-body-strong text-ink">
          <span className="max-[1080px]:sr-only">HushKey</span>
        </span>
        <Notifications />
        <IconButton raised label="Lock" onClick={lock}>
          <Lock size={17} />
        </IconButton>
      </div>

      <button type="button" onClick={onSearch} className="tap hk-search my-3">
        <Search size={17} className="shrink-0" /> Search
        <kbd className="hk-key">{SHORTCUT}</kbd>
      </button>

      <nav aria-label="Main" className="flex-1 flex flex-col gap-px">
        {place(PAGES[0])}
        {place(PAGES[1])}
        <Link
          to="/items"
          className="hk-nav"
          aria-current={pathname.startsWith("/items") && !openVault ? "page" : undefined}
        >
          <Key size={18} className="shrink-0" /> Items <Count value={total} />
        </Link>
        {place(PAGES[3])}

        {vaults.length > 0 && (
          <>
            <h2 className="mt-4 mb-1 ml-[11px] text-label text-glass-dim">Vaults</h2>
            {vaults.map((vault) => {
              const Icon = VAULT_ICONS[vault.icon] ?? Folder;
              return (
                <Link
                  key={vault.id}
                  to={`/items?vault=${vault.id}`}
                  className="hk-nav"
                  aria-current={openVault === vault.id ? "page" : undefined}
                >
                  <span className="hk-dot" style={{ "--c": vaultColor(vault.id) } as React.CSSProperties}>
                    <Icon size={12} strokeWidth={2.2} />
                  </span>
                  <span className="truncate">{vault.name}</span>
                  <Count value={countOf(vault)} />
                </Link>
              );
            })}
          </>
        )}

        <h2 className="mt-4 mb-1 ml-[11px] text-label text-glass-dim">More</h2>
        {place(PAGES[4], archived > 0 ? archived : undefined)}
        {place(PAGES[5])}
        {place(PAGES[6])}
      </nav>

      <div className="mt-4 flex flex-col gap-px">
        <div className="flex items-center min-h-[36px] px-[11px]">
          <SyncStatus />
        </div>
        <button
          type="button"
          className="hk-nav"
          onClick={async () => {
            if (await signOutWithWarning()) navigate("/", { replace: true });
          }}
        >
          <LogOut size={18} className="shrink-0" /> Sign out
        </button>
      </div>
    </aside>
  );
};

const NOTIFICATION_ICONS = {
  [NotificationType.SECURITY]: <Shield size={18} className="text-fix" />,
  [NotificationType.ALERT]: <Bell size={18} className="text-lamp" />,
  [NotificationType.SUCCESS]: <Check size={18} className="text-ok" />,
  [NotificationType.INFO]: <Bell size={18} className="text-acc" />,
};

const Notifications: React.FC<{ alignRight?: boolean }> = ({ alignRight = false }) => {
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
        raised={alignRight}
        label={unreadNotificationCount > 0 ? `Notifications, ${unreadNotificationCount} new` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={18} />
        {unreadNotificationCount > 0 && (
          <span className="absolute top-[7px] right-2 w-2 h-2 rounded-full bg-lamp shadow-[0_0_0_2px_var(--canvas)]" />
        )}
      </IconButton>

      {open && (
        <div
          className={`hk-lit absolute z-50 top-full mt-2 inset-x-4 md:inset-x-auto md:w-96 bg-panel text-ink shadow-window rounded-window overflow-hidden animate-fade-in ${
            alignRight ? "md:right-0 md:left-auto" : "md:-left-2"
          }`}
        >
          <div className="pl-4 pr-2 py-2 border-b border-divider flex items-center justify-between">
            <h2 className="text-body-strong">Notifications</h2>
            {notifications.length > 0 && (
              <div className="flex gap-2">
                <IconButton label="Mark all as read" onClick={markNotificationsRead}><Check size={18} /></IconButton>
                <IconButton label="Delete all" onClick={clearNotifications}><Trash size={18} /></IconButton>
              </div>
            )}
          </div>
          <ul className="max-h-[60dvh] overflow-y-auto divide-y divide-divider">
            {notifications.length === 0 && <li className="py-8 text-center text-dim text-label">Nothing new</li>}
            {notifications.map((notification) => (
              <li key={notification.id} className="p-4 flex gap-3">
                <span className="mt-0.5">{NOTIFICATION_ICONS[notification.type] ?? NOTIFICATION_ICONS.INFO}</span>
                <div className="min-w-0">
                  <p className={notification.read ? "text-dim" : "font-semibold text-ink"}>
                    {notification.title}
                    {!notification.read && <span className="sr-only"> (new)</span>}
                  </p>
                  <p className="mt-0.5 text-dim break-words">{notification.message}</p>
                  <p className="mt-1 text-label text-dim">{new Date(notification.timestamp).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/** The top bar, on phones */
const Header: React.FC<{ onSearch: () => void }> = ({ onSearch }) => {
  const lock = useLock();
  return (
    <header className="md:hidden sticky top-0 z-30 bg-canvas pt-[env(safe-area-inset-top)]">
      <div className="relative flex items-center gap-1 h-14 pl-[18px] pr-3">
        <span className="flex items-center gap-2 mr-auto">
          <Logo />
          <span className="text-body-strong text-ink">HushKey</span>
        </span>
        <span className="mr-1"><SyncStatus /></span>
        <IconButton label="Search" onClick={onSearch}><Search size={20} /></IconButton>
        <Notifications />
        <IconButton raised label="Lock" className="ml-1" onClick={lock}><Lock size={18} /></IconButton>
      </div>
    </header>
  );
};

const AppLayout: React.FC = () => {
  const items = useItemStore((state) => state.items);
  const vaults = useVaultStore((state) => state.vaults);
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const lock = useLock();
  const [picking, setPicking] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [commandBar, setCommandBar] = useCommandBarMode();
  useAutoLock();

  useEffect(() => {
    setSearchOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (commandBar) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [commandBar]);

  const addItem = async (type: ItemType) => {
    setPicking(false);
    if (!(await canLeave())) return;
    // From the list of a vault, the item goes into that vault
    const vault = pathname === "/items" ? new URLSearchParams(search).get("vault") : null;
    navigate(`/items/new?type=${type}${vault ? `&vault=${vault}` : ""}`);
  };

  const tab = ({ to, icon: Icon, label }: (typeof PAGES)[number]) => (
    <NavLink key={to} to={to}>
      <Icon size={21} /> {label}
    </NavLink>
  );

  const isPaintingHero =
    commandBar ||
    pathname === "/home" ||
    (pathname === "/guardian" && !new URLSearchParams(search).get("view"));

  const outlet = (
    /* With the key, a new page shows its skeleton at once. Without it, the old page stays until the new one
       is there. Every new item starts with an empty form, also when a form is open already. */
    <React.Suspense key={pathname === "/items/new" ? key : pathname} fallback={<Skeleton title />}>
      <Outlet />
    </React.Suspense>
  );

  return (
    <div className="app min-h-screen bg-canvas text-ink font-sans relative">
      <Painting active={isPaintingHero} />

      {commandBar ? (
        <CommandWorkspace
          onLeaveMode={() => {
            setCommandBar(false);
            toast("Command bar mode is off");
          }}
          onAdd={() => setPicking(true)}
          onLock={lock}
          notifications={<Notifications alignRight />}
        >
          {outlet}
        </CommandWorkspace>
      ) : (
        <>
          <Sidebar onSearch={() => setSearchOpen(true)} />

          {/* The page sits on its own pane, 10px from the edges, next to the sidebar */}
          <div className="relative z-10 min-h-screen flex flex-col md:ml-[200px] min-[1081px]:ml-[var(--size-sidebar)] md:py-2.5 md:pr-2.5">
            <Header onSearch={() => setSearchOpen(true)} />
            <main
              className={`hk-lit flex-1 min-w-0 rounded-t-pane md:rounded-pane px-[clamp(18px,2.8vw,36px)] pt-7 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-9 overflow-hidden ${
                isPaintingHero ? "bg-transparent" : "bg-panel"
              }`}
            >
              {outlet}
            </main>
          </div>

          <SearchOverlay isOpen={searchOpen} onClose={() => setSearchOpen(false)} items={items} vaults={vaults} />

          {/* The places of the app on phones, within reach of the thumb */}
          <nav
            aria-label="Main"
            className="hk-tabs md:hidden fixed inset-x-0 bottom-0 z-30 flex px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]"
          >
            {TABS.slice(0, 2).map(tab)}
            <button type="button" onClick={() => setPicking(true)} className="!text-ink">
              <span className="w-10 h-[22px] flex items-center justify-center rounded-control bg-acc text-onacc">
                <Plus size={18} />
              </span>
              New item
            </button>
            {TABS.slice(2).map(tab)}
          </nav>
        </>
      )}

      {picking && <ItemTypePicker onClose={() => setPicking(false)} onSelect={addItem} />}
    </div>
  );
};

export default AppLayout;
