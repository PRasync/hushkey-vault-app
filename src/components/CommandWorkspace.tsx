import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Archive, Key, KeyRound, LayoutGrid, Lock, LogOut, PanelLeft, Plus, Settings, Share2, Shield, Trash2,
} from "lucide-react";
import { useData } from "../../App";
import { analyzePassword } from "../services/passwordAnalyzer";
import { copySecret } from "../stores/clipboard";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { canLeave } from "../hooks/useUnsavedChanges";
import { isListed } from "../utils/archive";
import { itemSummary } from "../utils/itemSummary";
import { signOutWithWarning } from "../utils/signOut";
import { ownFieldsText } from "../utils/ownFields";
import { Item, ItemType } from "../../types";
import { ItemTypeIcon, typeColor } from "./itemTypes";
import { SiteIcon } from "./SiteIcon";
import { CommandBar, type CommandHint, type CommandPlace } from "./ui/CommandBar";
import { CopyButton } from "./ui/CopyButton";
import { IconButton } from "./ui/IconButton";
import { Logo } from "./ui/Logo";
import { Tag } from "./ui/Tag";
import { Tile } from "./ui/Tile";

interface CommandWorkspaceProps {
  onLeaveMode: () => void;
  onAdd: () => void;
  onLock: () => void;
  notifications: React.ReactNode;
  children: React.ReactNode;
}

interface ActionEntry {
  kind: "action";
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  run: () => void;
}

interface ItemEntry {
  kind: "item";
  id: string;
  item: Item;
}

type ListEntry = ActionEntry | ItemEntry;

const MOD = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

const mainSecret = ({ data }: Item): [string, string | undefined] =>
  data?.password ? ["password", data.password]
  : data?.number ? ["card number", data.number]
  : data?.privateKey ? ["private key", data.privateKey]
  : data?.accountNumber ? ["account number", data.accountNumber]
  : ["", undefined];

function matchesItem(item: Item, term: string): boolean {
  const words = term.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const { data } = item;
  const hay = [
    item.name,
    item.folder,
    data?.username,
    data?.url,
    data?.ssid,
    data?.bankName,
    data?.accountNumber,
    data?.website,
    data?.databaseName,
    data?.host,
    data?.hostname,
    data?.ip,
    data?.fileName,
    data?.email,
    data?.firstName,
    data?.lastName,
    ownFieldsText(data),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}

export const CommandWorkspace: React.FC<CommandWorkspaceProps> = ({
  onLeaveMode,
  onAdd,
  onLock,
  notifications,
  children,
}) => {
  const { settings } = useData();
  const items = useItemStore((state) => state.items);
  const vaults = useVaultStore((state) => state.vaults);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<string>("all");
  const [selected, setSelected] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const activeVaults = useMemo(() => vaults.filter((v) => !v.deletedAt), [vaults]);
  const listedItems = useMemo(() => items.filter(isListed), [items]);

  const passwordIssues = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (!item.deletedAt && item.data?.password) {
        counts.set(item.data.password, (counts.get(item.data.password) ?? 0) + 1);
      }
    }
    const map = new Map<string, "Reused" | "Weak">();
    for (const item of listedItems) {
      const pw = item.data?.password;
      if (!pw) continue;
      if ((counts.get(pw) ?? 0) > 1) map.set(item.id, "Reused");
      else if (analyzePassword(pw).strength === "weak") map.set(item.id, "Weak");
    }
    return map;
  }, [items, listedItems]);

  const isHomeRoute =
    (pathname === "/home" || pathname === "/items") && !new URLSearchParams(search).get("vault");
  const isSmall = isHomeRoute && !open && !query.trim();

  // Focus search input with Ctrl/Cmd + K
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Global Esc when focus is outside inputs/dialogs returns to the small bar
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const active = document.activeElement as HTMLElement | null;
      if (active && (/INPUT|TEXTAREA|SELECT/.test(active.tagName) || active.closest("[role='dialog']"))) {
        return;
      }
      if (!isSmall) {
        event.preventDefault();
        void goHome();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isSmall, pathname]);

  const goHome = async () => {
    if (!isHomeRoute && !(await canLeave())) return;
    setQuery("");
    setOpen(false);
    setSelected(0);
    if (pathname !== "/items" || search) navigate("/items");
    inputRef.current?.focus();
  };

  const goPlace = async (id: string) => {
    if (!(await canLeave())) return;
    setQuery("");
    setSelected(0);
    if (id === "items") {
      setOpen(true);
      if (pathname !== "/items" || search) navigate("/items");
      inputRef.current?.focus();
      return;
    }
    setOpen(true);
    navigate(`/${id}`);
  };

  const cycleScope = async () => {
    if (!isHomeRoute && !(await canLeave())) return;
    const order = ["all", "fav", ...activeVaults.map((v) => v.id)];
    const next = order[(order.indexOf(scope) + 1) % order.length] ?? "all";
    setScope(next);
    setOpen(true);
    setSelected(0);
    if (pathname !== "/items" || search) navigate("/items");
    inputRef.current?.focus();
  };

  const scopeLabel = useMemo(() => {
    if (scope === "all") return "All vaults";
    if (scope === "fav") return "Favourites";
    return activeVaults.find((v) => v.id === scope)?.name ?? "All vaults";
  }, [scope, activeVaults]);

  const scopedItems = useMemo(() => {
    if (scope === "all") return listedItems;
    if (scope === "fav") return listedItems.filter((i) => i.isFavorite);
    return listedItems.filter((i) => i.vaultId === scope);
  }, [listedItems, scope]);

  const commands: ActionEntry[] = useMemo(
    () => [
      { kind: "action", id: "cmd-new", label: "New item", hint: "Add a login, card or note", icon: Plus, run: onAdd },
      { kind: "action", id: "cmd-gen", label: "Generate password", hint: "Open the password generator", icon: KeyRound, run: () => void goPlace("settings/generator") },
      { kind: "action", id: "cmd-settings", label: "Settings", hint: "Theme, security and backup", icon: Settings, run: () => void goPlace("settings") },
      { kind: "action", id: "cmd-lock", label: "Lock vault", hint: "Lock the app now", icon: Lock, run: onLock },
      { kind: "action", id: "cmd-leave", label: "Leave command bar mode", hint: "Switch back to sidebar", icon: PanelLeft, run: onLeaveMode },
      {
        kind: "action",
        id: "cmd-signout",
        label: "Sign out",
        hint: "Sign out of this device",
        icon: LogOut,
        run: () => {
          void signOutWithWarning().then((ok) => {
            if (ok) navigate("/", { replace: true });
          });
        },
      },
    ],
    [onAdd, onLock, onLeaveMode, navigate]
  );

  const sections = useMemo(() => {
    const q = query.trim();
    const out: { title: string; entries: ListEntry[] }[] = [];

    if (!q) {
      if (scope === "all" && passwordIssues.size > 0) {
        out.push({
          title: "",
          entries: [
            {
              kind: "action",
              id: "cmd-guardian",
              label: `${passwordIssues.size} password${passwordIssues.size === 1 ? "" : "s"} to fix`,
              hint: "Review in Guardian",
              icon: Shield,
              run: () => void goPlace("guardian"),
            },
          ],
        });
      }

      const recent =
        scope === "all"
          ? [...scopedItems]
              .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime())
              .slice(0, 3)
          : [];

      if (recent.length > 0) {
        out.push({
          title: "Used lately",
          entries: recent.map((item) => ({ kind: "item", id: item.id, item })),
        });
      }

      const recentIds = new Set(recent.map((i) => i.id));
      const rest = scopedItems
        .filter((i) => !recentIds.has(i.id))
        .sort((a, b) => a.name.localeCompare(b.name));

      if (rest.length > 0) {
        out.push({
          title: scope === "all" ? "All items" : scopeLabel,
          entries: rest.map((item) => ({ kind: "item", id: item.id, item })),
        });
      }

      out.push({
        title: "Do something",
        entries: commands.slice(0, 4),
      });
    } else {
      const matchedItems = scopedItems
        .filter((item) => matchesItem(item, q))
        .sort((a, b) => {
          const aStarts = a.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1;
          const bStarts = b.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1;
          return aStarts - bStarts || a.name.localeCompare(b.name);
        });

      if (matchedItems.length > 0) {
        out.push({
          title: matchedItems.length === 1 ? "1 item" : `${matchedItems.length} items`,
          entries: matchedItems.map((item) => ({ kind: "item", id: item.id, item })),
        });
      }

      const matchedCmds = commands.filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(q.toLowerCase()) ||
          (cmd.hint?.toLowerCase().includes(q.toLowerCase()) ?? false)
      );
      if (matchedCmds.length > 0) {
        out.push({
          title: "Commands",
          entries: matchedCmds,
        });
      }
    }

    return out;
  }, [query, scope, scopeLabel, scopedItems, passwordIssues.size, commands]);

  const flatEntries = useMemo(() => sections.flatMap((s) => s.entries), [sections]);

  useEffect(() => {
    setSelected((prev) => Math.max(0, Math.min(prev, Math.max(0, flatEntries.length - 1))));
  }, [flatEntries.length]);

  useEffect(() => {
    listRef.current?.querySelector("[data-selected='true']")?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const openItem = async (item: Item) => {
    if (!(await canLeave())) return;
    setQuery("");
    navigate(`/items/${item.id}`);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (query.trim()) {
        setQuery("");
        setSelected(0);
      } else if (!isSmall) {
        void goHome();
      }
      return;
    }

    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      void cycleScope();
      return;
    }

    if (!isHomeRoute) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (isSmall) {
        setOpen(true);
        setSelected(0);
      } else if (flatEntries.length > 0) {
        setSelected((prev) => (prev + 1) % flatEntries.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isSmall && flatEntries.length > 0) {
        setSelected((prev) => (prev - 1 + flatEntries.length) % flatEntries.length);
      }
      return;
    }

    if (event.key === "Enter" && !isSmall) {
      const entry = flatEntries[selected];
      if (!entry) return;
      event.preventDefault();
      if (entry.kind === "action") {
        entry.run();
      } else if (event.metaKey || event.ctrlKey) {
        void openItem(entry.item);
      } else {
        const [, secret] = mainSecret(entry.item);
        if (secret) {
          void copySecret(`${entry.item.id}-cmd`, secret, settings.clipboardClearSeconds);
        } else {
          void openItem(entry.item);
        }
      }
    }
  };

  const places: CommandPlace[] = useMemo(
    () => [
      { id: "vaults", label: "Vaults", icon: LayoutGrid },
      { id: "items", label: "Items", icon: Key },
      { id: "guardian", label: "Guardian", icon: Shield, count: passwordIssues.size || undefined },
      { id: "shares", label: "Shared", icon: Share2 },
      { id: "archive", label: "Archive", icon: Archive },
      { id: "trash", label: "Trash", icon: Trash2 },
      { id: "settings", label: "Settings", icon: Settings },
    ],
    [passwordIssues.size]
  );

  const currentPlace = useMemo(() => {
    if (isSmall) return undefined;
    if (pathname.startsWith("/vaults")) return "vaults";
    if (pathname.startsWith("/items")) return "items";
    if (pathname.startsWith("/guardian")) return "guardian";
    if (pathname.startsWith("/shares")) return "shares";
    if (pathname.startsWith("/archive")) return "archive";
    if (pathname.startsWith("/trash")) return "trash";
    if (pathname.startsWith("/settings")) return "settings";
    return undefined;
  }, [isSmall, pathname]);

  const activeEntry = flatEntries[selected];
  const hints: CommandHint[] = useMemo(() => {
    if (isSmall) {
      return [
        { label: "Show items", key: "↓", onClick: () => setOpen(true) },
        { label: "Change vault", key: "tab", onClick: () => void cycleScope() },
      ];
    }
    if (!isHomeRoute) {
      return [
        { label: "Back to search", key: "esc", onClick: () => void goHome() },
        { label: "Change vault", key: "tab", onClick: () => void cycleScope() },
      ];
    }
    if (activeEntry?.kind === "item") {
      const [secretName, secret] = mainSecret(activeEntry.item);
      return [
        ...(secret ? [{ label: `Copy ${secretName}`, key: "↵" }] : []),
        { label: "Open", key: `${MOD} ↵`, onClick: () => void openItem(activeEntry.item) },
        { label: "Change vault", key: "tab", onClick: () => void cycleScope() },
      ];
    }
    if (activeEntry?.kind === "action") {
      return [
        { label: "Open", key: "↵", onClick: activeEntry.run },
        { label: "Change vault", key: "tab", onClick: () => void cycleScope() },
      ];
    }
    return [
      { label: "Back to search", key: "esc", onClick: () => void goHome() },
      { label: "Change vault", key: "tab", onClick: () => void cycleScope() },
    ];
  }, [isSmall, isHomeRoute, activeEntry, scope]);

  const renderList = () => {
    if (flatEntries.length === 0) {
      return (
        <div className="px-6 py-8 text-center text-glass-dim">
          <p role="status">Nothing found for “{query}”</p>
        </div>
      );
    }

    let cursor = 0;
    return (
      <div ref={listRef} role="listbox" aria-label="Results" className="flex flex-col gap-0.5">
        {sections.map((section, sIdx) => (
          <React.Fragment key={section.title || sIdx}>
            {section.title && <h4>{section.title}</h4>}
            {section.entries.map((entry) => {
              const idx = cursor++;
              const isSelected = idx === selected;
              if (entry.kind === "action") {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-selected={isSelected}
                    onMouseEnter={() => setSelected(idx)}
                    onClick={entry.run}
                    className={`hk-item w-full text-left transition-colors ${
                      isSelected ? "bg-rowon shadow-row" : "hover:bg-hover"
                    }`}
                  >
                    <span className="hk-ibox"><Icon size={16} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-body-strong text-ink truncate">{entry.label}</span>
                      {entry.hint && <span className="block text-label text-glass-dim truncate">{entry.hint}</span>}
                    </span>
                  </button>
                );
              }

              const { item } = entry;
              const site =
                item.type === ItemType.LOGIN ? item.data?.url
                : item.type === ItemType.BANK ? item.data?.website
                : undefined;
              const [secretName, secret] = mainSecret(item);
              const issue = passwordIssues.get(item.id);

              return (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  data-selected={isSelected}
                  onMouseEnter={() => setSelected(idx)}
                  className={`hk-item transition-colors ${
                    isSelected ? "bg-rowon shadow-row" : "hover:bg-hover"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openItem(item)}
                    className="flex-1 min-w-0 flex items-center gap-3 py-1 text-left rounded-control focus-visible:-outline-offset-2"
                  >
                    <Tile
                      color={typeColor(item.type)}
                      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-strong text-ink truncate">{item.name}</span>
                      <span className="block text-label text-glass-dim truncate">{itemSummary(item)}</span>
                    </span>
                  </button>
                  {issue && <Tag tone="fix">{issue}</Tag>}
                  <CopyButton
                    id={`${item.id}-cmd-secret`}
                    name={`${secretName} of ${item.name}`}
                    value={secret}
                    className="max-sm:px-2.5 max-sm:[&>span]:sr-only"
                  />
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="relative z-10 h-dvh md:h-auto md:min-h-screen flex flex-col">
      <header className="flex items-center justify-between gap-2 px-4 md:px-6 pt-[calc(12px+env(safe-area-inset-top))] pb-3 shrink-0">
        <button
          type="button"
          onClick={() => void goHome()}
          className="tap flex items-center gap-2.5 text-ink rounded-control"
        >
          <Logo />
          <span className="text-body-strong">HushKey</span>
        </button>

        <div className="flex items-center gap-1.5">
          <IconButton
            raised
            label="Leave command bar mode"
            onClick={onLeaveMode}
          >
            <PanelLeft size={18} />
          </IconButton>
          {notifications}
          <IconButton raised label="Lock" onClick={onLock}>
            <Lock size={18} />
          </IconButton>
        </div>
      </header>

      <div
        className={`flex-1 min-h-0 flex flex-col md:px-4 md:pb-8 md:pt-[clamp(16px,7vh,84px)] ${
          isSmall ? "justify-end md:justify-start" : "justify-start"
        }`}
      >
        <CommandBar
          query={query}
          onQuery={(next) => {
            setQuery(next);
            setSelected(0);
            if (!isHomeRoute) navigate("/items");
            setOpen(true);
          }}
          scope={scopeLabel}
          onScope={() => void cycleScope()}
          places={places}
          current={currentPlace}
          onPlace={(id) => void goPlace(id)}
          hints={hints}
          onAdd={onAdd}
          onInputFocus={() => {
            if (window.matchMedia("(max-width: 767px)").matches && isSmall) {
              setOpen(true);
            }
          }}
          onKeyDown={handleInputKeyDown}
          inputRef={inputRef}
          expanded={!isSmall}
          className={!isSmall ? "max-md:flex-1 max-md:min-h-0" : ""}
        >
          {isSmall ? null : isHomeRoute ? (
            <div className="md:max-h-[calc(100dvh-260px)] overflow-y-auto">
              {renderList()}
            </div>
          ) : (
            <div className="md:max-h-[calc(100dvh-260px)] overflow-y-auto px-3 py-3 md:px-5 md:py-4">
              {children}
            </div>
          )}
        </CommandBar>
      </div>
    </div>
  );
};
