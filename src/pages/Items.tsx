import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive, ChevronRight, Copy, Edit2, Files, FolderInput, Key, List, Plus, Share2, Star, Trash2, User, WalletCards,
} from "lucide-react";
import { useData } from "../../App";
import { analyzePassword } from "../services/passwordAnalyzer";
import { copySecret } from "../stores/clipboard";
import { ask, toast, toastError } from "../stores/feedback";
import { iconHost } from "../stores/iconStore";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { isListed, moveToArchive } from "../utils/archive";
import { itemSummary, lastDigits } from "../utils/itemSummary";
import { Item, ItemType, Vault } from "../../types";
import MoveToVaultModal from "../components/MoveToVaultModal";
import ShareModal from "../components/ShareModal";
import { SiteIcon } from "../components/SiteIcon";
import VaultModal from "../components/VaultModal";
import { vaultColor } from "../components/vaultLook";
import { ITEM_TYPES, ItemTypeIcon, ItemTypePicker, typeColor, typeLabel } from "../components/itemTypes";
import { Button } from "../components/ui/Button";
import { CopyButton } from "../components/ui/CopyButton";
import { IconButton } from "../components/ui/IconButton";
import { Menu } from "../components/ui/Menu";
import { BackLink } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { Tabs } from "../components/ui/Tabs";
import { Tag } from "../components/ui/Tag";
import { Tile } from "../components/ui/Tile";
import { WalletCard } from "../components/ui/WalletCard";
import { cardClass } from "../components/ui/styles";

/** The secret that people open the item for */
const mainSecret = ({ data }: Item): [string, string | undefined] =>
  data?.password ? ["password", data.password]
  : data?.number ? ["card number", data.number]
  : data?.privateKey ? ["private key", data.privateKey]
  : data?.accountNumber ? ["account number", data.accountNumber]
  : ["", undefined];

const Items: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useData();
  const {
    items, categories, loadItems, loadCategories, updateItem, deleteItem, toggleFavorite,
    typeFilter, setTypeFilter,
  } = useItemStore();
  const { vaults, loadVaults, deleteVault } = useVaultStore();
  const [searchParams] = useSearchParams();
  const vaultId = searchParams.get("vault");
  const vault = vaultId ? vaults.find(({ id }) => id === vaultId) : undefined;

  // Not "Nothing here yet" for a moment, before the first load starts
  const [ready, setReady] = useState(items.length > 0);
  const [view, setView] = useState<"list" | "cards">(() => {
    try {
      return localStorage.getItem("hushkey_items_view") === "cards" ? "cards" : "list";
    } catch {
      return "list";
    }
  });
  /** true = current vault (or none), string = specific vault id from a stack header */
  const [picking, setPicking] = useState<boolean | string>(false);

  const changeView = (next: "list" | "cards") => {
    setView(next);
    try {
      localStorage.setItem("hushkey_items_view", next);
    } catch {}
  };
  const [editingVault, setEditingVault] = useState<Vault | null>(null);
  const [sharing, setSharing] = useState<{ item: Item | Vault; type: "item" | "vault" } | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    void loadVaults();
    void loadCategories();
    // Always all items: the search and Guardian use the same list
    void loadItems().finally(() => setReady(true));
  }, [loadItems, loadVaults, loadCategories]);

  const inVault = useMemo(
    () => items.filter((item) => isListed(item) && (!vaultId || item.vaultId === vaultId)),
    [items, vaultId]
  );
  const archived = items.filter(
    (item) => item.archivedAt && !item.deletedAt && (!vaultId || item.vaultId === vaultId)
  ).length;
  const shown = useMemo(
    () => (typeFilter === "ALL" ? inVault : inVault.filter((item) => item.type === typeFilter)),
    [inVault, typeFilter]
  );
  const types = ITEM_TYPES.filter(({ type }) => type === typeFilter || inVault.some((item) => item.type === type));

  const passwordIssues = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (!item.deletedAt && item.data?.password) {
        counts.set(item.data.password, (counts.get(item.data.password) ?? 0) + 1);
      }
    }
    const map = new Map<string, "Reused" | "Weak">();
    for (const item of shown) {
      const pw = item.data?.password;
      if (!pw) continue;
      if ((counts.get(pw) ?? 0) > 1) map.set(item.id, "Reused");
      else if (analyzePassword(pw).strength === "weak") map.set(item.id, "Weak");
    }
    return map;
  }, [items, shown]);

  const groups = useMemo(() => {
    if (!settings.groupItemsByCategory) return [{ id: "all", name: "", color: "", items: shown }];
    const known = categories.map((category) => ({
      ...category,
      items: shown.filter((item) => item.categoryId === category.id),
    }));
    const other = shown.filter((item) => !categories.some(({ id }) => id === item.categoryId));
    return [...known, { id: "none", name: "No category", color: "bg-dim", items: other }].filter(
      (group) => group.items.length > 0
    );
  }, [shown, settings.groupItemsByCategory, categories]);

  const vaultStacks = useMemo(() => {
    const sortByName = (list: Item[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (vaultId) {
      return [{ id: vaultId, name: vault?.name ?? "Items", vault, items: sortByName(shown) }];
    }
    const activeVaults = vaults.filter((v) => !v.deletedAt);
    const knownIds = new Set(activeVaults.map((v) => v.id));
    const stacks = activeVaults
      .map((v) => ({
        id: v.id,
        name: v.name,
        vault: v as Vault | undefined,
        items: sortByName(shown.filter((item) => item.vaultId === v.id)),
      }))
      .filter((stack) => stack.items.length > 0);
    const unassigned = shown.filter((item) => !knownIds.has(item.vaultId));
    if (unassigned.length > 0) {
      stacks.push({
        id: "unassigned",
        name: activeVaults.length > 0 ? "Other" : "Items",
        vault: undefined,
        items: sortByName(unassigned),
      });
    }
    return stacks;
  }, [vaultId, vault, vaults, shown]);

  const footLines = (...parts: (string | null | undefined)[]): React.ReactNode => {
    const lines = parts.map((p) => p?.trim()).filter(Boolean) as string[];
    if (lines.length === 0) return undefined;
    return lines.map((line, idx) => (
      <span key={idx} className="block truncate">
        {line}
      </span>
    ));
  };

  const cardFace = ({ type, data }: Item): { big?: string; foot?: React.ReactNode; chip?: boolean } => {
    switch (type) {
      case ItemType.CARD: {
        const clean = String(data?.number ?? "").replace(/\s/g, "");
        return {
          chip: true,
          big: clean.length > 4 ? `•••• •••• •••• ${clean.slice(-4)}` : "•••• •••• •••• ••••",
          foot: footLines([data?.holderName, data?.expiry].filter(Boolean).join("  ") || "Card"),
        };
      }
      case ItemType.BANK:
        return {
          big: lastDigits(data?.accountNumber) || undefined,
          foot: footLines(data?.bankName || "Bank account", data?.holderName || data?.accountType),
        };
      case ItemType.SSH_KEY:
        return {
          big: data?.username ? `$ ssh ${data.username}` : undefined,
          foot: footLines(data?.host || "SSH key"),
        };
      case ItemType.LOGIN:
        return {
          foot: footLines(iconHost(data?.url) || "Login", data?.username),
        };
      case ItemType.SERVER:
        return {
          foot: footLines(data?.ip || data?.hostname || "Server", data?.username || data?.os),
        };
      case ItemType.DATABASE: {
        const top = data?.host || data?.databaseName || "Database";
        const sub = data?.host
          ? [data?.databaseName, data?.username].filter(Boolean).join(" · ") || data?.dbType
          : data?.username || data?.dbType;
        return { foot: footLines(top, sub) };
      }
      case ItemType.WIFI:
        return {
          foot: footLines(
            data?.ssid ? `Network: ${data.ssid}` : "Wi-Fi",
            data?.securityType && data.securityType !== "nopass" ? data.securityType : undefined
          ),
        };
      case ItemType.IDENTITY: {
        const fullName = [data?.firstName, data?.lastName].filter(Boolean).join(" ");
        return {
          foot: footLines(
            fullName || "Identity",
            data?.email || lastDigits(data?.passportNumber) || lastDigits(data?.licenseNumber)
          ),
        };
      }
      case ItemType.ID_CARD: {
        const top = data?.fullName || data?.idName || "ID card";
        const sub = data?.validTill
          ? `Valid until ${data.validTill}`
          : data?.fullName && data?.idName
            ? data.idName
            : undefined;
        return { foot: footLines(top, sub) };
      }
      case ItemType.NOTE:
        return { foot: footLines("Secure note") };
      case ItemType.FILE:
        return { foot: footLines("Files", data?.fileName) };
      default:
        return { foot: footLines(typeLabel(type)) };
    }
  };

  const addItem = (type: ItemType) => {
    const targetVaultId = typeof picking === "string" ? picking : vault?.id;
    setPicking(false);
    navigate(`/items/new?type=${type}${targetVaultId ? `&vault=${targetVaultId}` : ""}`);
  };

  const duplicate = (item: Item) =>
    navigate(`/items/new?type=${item.type}&copy=${item.id}`);

  const remove = async (item: Item) => {
    const sure = await ask({
      title: `Delete “${item.name}”?`,
      message: "The item moves to Trash. You can restore it from there.",
      confirmText: "Move to Trash",
      type: "warning",
    });
    if (!sure) return;
    await deleteItem(item.id);
    toast("Moved to Trash");
  };

  const removeVault = async (target: Vault = vault!) => {
    const sure = await ask({
      title: `Delete “${target.name}”?`,
      message: "The vault and all its items move to Trash. You can restore them from there.",
      confirmText: "Move to Trash",
      type: "warning",
    });
    if (!sure) return;
    if (vaultId) setIsClosing(true);
    try {
      await deleteVault(target.id);
      if (vaultId) navigate("/vaults");
      else {
        void loadVaults();
        void loadItems();
      }
    } catch (error) {
      console.error("Failed to delete vault:", error);
      setIsClosing(false);
      toastError("The vault was not deleted. Please try again.");
    }
  };

  const move = async (newVaultId: string) => {
    try {
      await updateItem(moving!.id, { vaultId: newVaultId });
      toast(`Moved to ${vaults.find(({ id }) => id === newVaultId)?.name}`);
      setMoving(null);
    } catch (error) {
      console.error("Failed to move item:", error);
      toastError("The item was not moved. Please try again.");
    }
  };

  const vaultMap = useMemo(() => new Map(vaults.map((v) => [v.id, v])), [vaults]);

  const renderItem = (item: Item) => {
    const [secretName, secret] = mainSecret(item);
    const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
    const copy = (field: string, value?: string) =>
      copySecret(`${item.id}-${field}`, value ?? "", settings.clipboardClearSeconds);
    const issue = passwordIssues.get(item.id);
    const itemVault = !vaultId ? vaultMap.get(item.vaultId) : undefined;

    return (
      <li key={item.id} className="hk-item">
        <Link
          to={`/items/${item.id}`}
          className="flex-1 min-w-0 flex items-center gap-3 py-1 rounded-control focus-visible:-outline-offset-2"
        >
          <Tile
            color={typeColor(item.type)}
            icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-body-strong text-ink">
              <span className="line-clamp-2 break-words min-w-0">{item.name}</span>
              {item.isFavorite && (
                <Star size={14} aria-label="Favourite" className="md:hidden shrink-0 text-lamp fill-current" />
              )}
            </span>
            <span className="block text-label text-dim truncate">{itemSummary(item)}</span>
          </span>
        </Link>

        {itemVault && (
          <span className="hidden lg:inline-flex items-center gap-2 w-32 shrink-0 text-label text-dim truncate">
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: vaultColor(itemVault.id) }} aria-hidden="true" />
            <span className="truncate">{itemVault.name}</span>
          </span>
        )}

        {issue && <Tag tone="fix">{issue}</Tag>}

        <IconButton
          label={item.isFavorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
          aria-pressed={item.isFavorite}
          className="hidden md:inline-flex w-8 h-8"
          onClick={() => void toggleFavorite(item.id)}
        >
          <Star size={16} className={item.isFavorite ? "text-lamp fill-current" : ""} />
        </IconButton>

        <CopyButton
          id={`${item.id}-secret`}
          name={`${secretName} of ${item.name}`}
          value={secret}
          className="max-sm:px-2.5 max-sm:[&>span]:sr-only"
        />

        <Menu
          label={`More options for ${item.name}`}
          options={[
            item.data?.username && { label: "Copy username", icon: User, onSelect: () => void copy("username", item.data.username) },
            secret && { label: `Copy ${secretName}`, icon: Copy, onSelect: () => void copy("secret", secret) },
            { label: "Edit", icon: Edit2, onSelect: () => navigate(`/items/${item.id}`, { state: { isEditing: true } }) },
            { label: "Share", icon: Share2, onSelect: () => setSharing({ item, type: "item" }) },
            { label: "Duplicate", icon: Files, onSelect: () => duplicate(item) },
            {
              label: item.isFavorite ? "Remove from favourites" : "Add to favourites",
              icon: Star,
              onSelect: () => void toggleFavorite(item.id),
            },
            vaults.length > 1 && { label: "Move to another vault", icon: FolderInput, onSelect: () => setMoving(item) },
            { label: "Archive", icon: Archive, onSelect: () => void moveToArchive(item) },
            { label: "Delete", icon: Trash2, danger: true, onSelect: () => void remove(item) },
          ]}
        />
      </li>
    );
  };

  if (isClosing) return null;

  return (
    <div>
      <VaultModal isOpen={!!editingVault} onClose={() => { setEditingVault(null); void loadVaults(); }} vault={editingVault ?? undefined} />
      <ShareModal isOpen={!!sharing} onClose={() => setSharing(null)} item={sharing?.item ?? null} type={sharing?.type ?? "item"} />
      <MoveToVaultModal
        isOpen={!!moving}
        onClose={() => setMoving(null)}
        onMove={move}
        currentVaultId={moving?.vaultId ?? ""}
        vaults={vaults.filter(({ deletedAt }) => !deletedAt)}
      />
      {picking && <ItemTypePicker onClose={() => setPicking(false)} onSelect={addItem} />}

      {vaultId && (
        <BackLink to="/vaults">Vaults</BackLink>
      )}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0 flex items-baseline gap-2.5">
          <h1 className="text-title text-ink break-words">{vault?.name ?? "Items"}</h1>
          <span className="text-body text-dim tabular-nums">
            {typeFilter === "ALL" ? inVault.length : `${shown.length} of ${inVault.length}`}
          </span>
        </div>
        <Tabs
          label="View"
          value={view}
          onChange={changeView}
          tabs={[
            { value: "list", label: "List", icon: List },
            { value: "cards", label: "Cards", icon: WalletCards },
          ]}
        />
        {(types.length > 1 || typeFilter !== "ALL") && (
          <select
            aria-label="Show"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="h-9 max-w-[11rem] px-3 rounded-control bg-well shadow-well border border-divider text-button text-ink"
          >
            <option value="ALL">All types</option>
            {types.map(({ type, label }) => <option key={type} value={type}>{label}</option>)}
          </select>
        )}
        <Button variant="primary" className="hidden md:inline-flex" onClick={() => setPicking(true)}>
          <Plus size={18} /> New item
        </Button>
        {vault && (
          <Menu
            label={`More options for ${vault.name}`}
            options={[
              { label: "Edit vault", icon: Edit2, onSelect: () => setEditingVault(vault) },
              { label: "Share vault", icon: Share2, onSelect: () => setSharing({ item: vault, type: "vault" }) },
              { label: "Delete vault", icon: Trash2, danger: true, onSelect: () => void removeVault(vault) },
            ]}
          />
        )}
      </div>

      {!ready && items.length === 0 ? (
        <Skeleton />
      ) : shown.length === 0 ? (
        <div className={`${cardClass} p-6 md:p-8`}>
          <Key size={24} className="mb-3 text-acc" />
          <p className="text-body-strong text-ink">{inVault.length > 0 ? "No items of this type" : "Nothing here yet"}</p>
          <p className="mt-1 mb-4 text-body text-dim">
            {inVault.length > 0 ? "Other types are hidden." : "Save a password, a card or a note."}
          </p>
          <Button variant="primary" onClick={() => (inVault.length > 0 ? setTypeFilter("ALL") : setPicking(true))}>
            {inVault.length > 0 ? "Show all types" : "New item"}
          </Button>
        </div>
      ) : view === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
          {vaultStacks.map((stack) => (
            <section key={stack.id} className="min-w-0">
              {!vaultId && (
                <div className="flex items-center justify-between gap-2 mb-3 max-w-[360px]">
                  <h2 className="min-w-0 text-body-strong text-ink flex items-center gap-2">
                    <span className="truncate">{stack.name}</span>
                    <span className="text-dim font-normal tabular-nums">{stack.items.length}</span>
                  </h2>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton
                      label={`New item in ${stack.name}`}
                      className="w-8 h-8"
                      onClick={() => setPicking(stack.vault ? stack.id : true)}
                    >
                      <Plus size={18} />
                    </IconButton>
                    {stack.vault && (
                      <Menu
                        label={`More options for ${stack.name}`}
                        options={[
                          { label: "Edit vault", icon: Edit2, onSelect: () => setEditingVault(stack.vault!) },
                          { label: "Share vault", icon: Share2, onSelect: () => setSharing({ item: stack.vault!, type: "vault" }) },
                          { label: "Delete vault", icon: Trash2, danger: true, onSelect: () => void removeVault(stack.vault!) },
                        ]}
                      />
                    )}
                  </div>
                </div>
              )}
              <div className="hk-stack">
                {stack.items.map((item) => {
                  const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
                  const face = cardFace(item);
                  return (
                    <WalletCard
                      key={item.id}
                      name={item.name}
                      color={typeColor(item.type)}
                      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
                      watermark={<ItemTypeIcon type={item.type} size={160} />}
                      tag={passwordIssues.get(item.id)}
                      chip={face.chip}
                      big={face.big}
                      foot={face.foot}
                      onOpen={() => navigate(`/items/${item.id}`)}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.id}>
              {group.name && (
                <h2 className="mb-2 flex items-center gap-2 text-body-strong text-ink">
                  <span className={`w-2.5 h-2.5 rounded-full ${group.color}`} aria-hidden="true" />
                  {group.name} <span className="font-normal text-dim tabular-nums">{group.items.length}</span>
                </h2>
              )}
              <ul className={`${cardClass} p-1.5 divide-y divide-divider overflow-hidden`}>
                {group.items.map(renderItem)}
              </ul>
            </section>
          ))}
        </div>
      )}

      {archived > 0 && (
        <Link
          to="/archive"
          className={`${cardClass} mt-6 px-4 py-3 flex items-center gap-3 text-ink hover:bg-hover transition-colors`}
        >
          <Archive size={18} className="text-dim" />
          <span className="text-body-strong">Archive</span>
          <span className="ml-auto text-label text-dim">{archived === 1 ? "1 item" : `${archived} items`}</span>
          <ChevronRight size={18} className="text-dim" />
        </Link>
      )}
    </div>
  );
};

export default Items;
