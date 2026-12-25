import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive, ArrowLeft, ChevronRight, Copy, Edit2, Files, FolderInput, Key, Plus, Share2, Star, Trash2, User,
} from "lucide-react";
import { useData } from "../../App";
import { copySecret } from "../stores/clipboard";
import { ask, toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { isListed, moveToArchive } from "../utils/archive";
import { itemSummary } from "../utils/itemSummary";
import { Item, ItemType, Vault } from "../../types";
import MoveToVaultModal from "../components/MoveToVaultModal";
import ShareModal from "../components/ShareModal";
import { SiteIcon } from "../components/SiteIcon";
import VaultModal from "../components/VaultModal";
import { ITEM_TYPES, ItemTypeIcon, ItemTypePicker } from "../components/itemTypes";
import { CopyButton } from "../components/ui/CopyButton";
import { IconButton } from "../components/ui/IconButton";
import { Menu } from "../components/ui/Menu";
import { ListSkeleton } from "../components/ui/Skeleton";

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
    items, vaults, categories, loadItems, loadVaults, loadCategories, updateItem, deleteItem, toggleFavorite,
    typeFilter, setTypeFilter,
  } = useItemStore();
  const deleteVault = useVaultStore((state) => state.deleteVault);
  const [searchParams] = useSearchParams();
  const vaultId = searchParams.get("vault");
  const vault = vaultId ? vaults.find(({ id }) => id === vaultId) : undefined;

  // Not "Nothing here yet" for a moment, before the first load starts
  const [ready, setReady] = useState(items.length > 0);
  const [picking, setPicking] = useState(false);
  const [editingVault, setEditingVault] = useState(false);
  const [sharing, setSharing] = useState<{ item: Item | Vault; type: "item" | "vault" } | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);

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

  const groups = useMemo(() => {
    if (!settings.groupItemsByCategory) return [{ id: "all", name: "", color: "", items: shown }];
    const known = categories.map((category) => ({
      ...category,
      items: shown.filter((item) => item.categoryId === category.id),
    }));
    const other = shown.filter((item) => !categories.some(({ id }) => id === item.categoryId));
    return [...known, { id: "none", name: "No category", color: "bg-gray-500", items: other }].filter(
      (group) => group.items.length > 0
    );
  }, [shown, settings.groupItemsByCategory, categories]);

  const addItem = (type: ItemType) =>
    navigate(`/items/new?type=${type}${vault ? `&vault=${vault.id}` : ""}`);

  const duplicate = (item: Item) =>
    navigate(`/items/new?type=${item.type}`, {
      state: {
        duplicateData: { ...item, name: `${item.name} (copy)`, id: undefined, createdAt: undefined, lastUpdated: undefined, archivedAt: undefined },
      },
    });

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

  const removeVault = async () => {
    const sure = await ask({
      title: `Delete “${vault!.name}”?`,
      message: "The vault and all its items move to Trash. You can restore them from there.",
      confirmText: "Move to Trash",
      type: "warning",
    });
    if (!sure) return;
    await deleteVault(vault!.id);
    navigate("/vaults");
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

  const renderItem = (item: Item) => {
    const [secretName, secret] = mainSecret(item);
    const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
    const copy = (field: string, value?: string) =>
      copySecret(`${item.id}-${field}`, value ?? "", settings.clipboardClearSeconds);

    return (
      <li key={item.id} className="flex items-center gap-1 pr-2 md:pr-3 hover:bg-gray-850 transition-colors">
        <Link to={`/items/${item.id}`} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 rounded-xl focus-visible:-outline-offset-2">
          <span className="w-9 h-9 rounded-full bg-gray-800 flex items-center justify-center overflow-hidden p-1 shrink-0">
            <SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} />} />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-medium text-white">
              <span className="line-clamp-2 break-words min-w-0">{item.name}</span>
              {item.isFavorite && <Star size={14} aria-label="Favourite" className="shrink-0 text-yellow-400 fill-yellow-400" />}
            </span>
            <span className="block text-sm text-gray-400 truncate">{itemSummary(item)}</span>
          </span>
        </Link>
        <IconButton
          label={item.isFavorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
          aria-pressed={item.isFavorite}
          className="hidden md:inline-flex w-8 h-8"
          onClick={() => void toggleFavorite(item.id)}
        >
          <Star size={16} className={item.isFavorite ? "text-yellow-400 fill-yellow-400" : ""} />
        </IconButton>
        <CopyButton id={`${item.id}-secret`} name={`${secretName} of ${item.name}`} value={secret} />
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

  return (
    <div className="pb-20 md:pb-0">
      <VaultModal isOpen={editingVault} onClose={() => { setEditingVault(false); void loadVaults(); }} vault={vault} />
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
        <Link to="/vaults" className="tap min-h-[36px] inline-flex items-center gap-2 text-gray-300 hover:text-white">
          <ArrowLeft size={18} /> Vaults
        </Link>
      )}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold text-white break-words">{vault?.name ?? "Items"}</h1>
          <p className="text-sm text-gray-400">
            {inVault.length === 1 ? "1 item" : `${inVault.length} items`}
            {typeFilter !== "ALL" && `, ${shown.length} shown`}
          </p>
        </div>
        {(types.length > 1 || typeFilter !== "ALL") && (
          <select
            aria-label="Show"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="h-9 max-w-[11rem] px-3 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm font-medium"
          >
            <option value="ALL">All types</option>
            {types.map(({ type, label }) => <option key={type} value={type}>{label}</option>)}
          </select>
        )}
        <button
          onClick={() => setPicking(true)}
          className="tap hidden md:inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium transition-colors"
        >
          <Plus size={18} /> New item
        </button>
        {vault && (
          <Menu
            label={`More options for ${vault.name}`}
            options={[
              { label: "Edit vault", icon: Edit2, onSelect: () => setEditingVault(true) },
              { label: "Share vault", icon: Share2, onSelect: () => setSharing({ item: vault, type: "vault" }) },
              { label: "Delete vault", icon: Trash2, danger: true, onSelect: () => void removeVault() },
            ]}
          />
        )}
      </div>

      {!ready && items.length === 0 ? (
        <ListSkeleton />
      ) : shown.length === 0 ? (
        <div className="p-6 md:p-8 bg-gray-900 border border-gray-800 rounded-2xl">
          <Key size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">{inVault.length > 0 ? "No items of this type" : "Nothing here yet"}</p>
          <p className="mt-1 mb-4 text-sm text-gray-400">
            {inVault.length > 0 ? "Other types are hidden." : "Save a password, a card or a note."}
          </p>
          <button
            onClick={() => (inVault.length > 0 ? setTypeFilter("ALL") : setPicking(true))}
            className="tap h-9 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium transition-colors"
          >
            {inVault.length > 0 ? "Show all types" : "New item"}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.id}>
              {group.name && (
                <h2 className="mb-2 flex items-center gap-2 font-bold text-white">
                  <span className={`w-2.5 h-2.5 rounded-full ${group.color}`} aria-hidden="true" />
                  {group.name} <span className="font-normal text-gray-400">{group.items.length}</span>
                </h2>
              )}
              <ul className="bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800 overflow-hidden">
                {group.items.map(renderItem)}
              </ul>
            </section>
          ))}
        </div>
      )}

      {archived > 0 && (
        <Link
          to="/archive"
          className="mt-6 px-4 py-3 flex items-center gap-3 rounded-2xl border border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 transition-colors"
        >
          <Archive size={18} /> Archive
          <span className="ml-auto text-sm text-gray-400">{archived === 1 ? "1 item" : `${archived} items`}</span>
          <ChevronRight size={18} className="text-gray-400" />
        </Link>
      )}

      <button
        aria-label="New item"
        onClick={() => setPicking(true)}
        className="md:hidden fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 w-12 h-12 bg-primary-600 active:bg-primary-700 text-white rounded-full shadow-xl flex items-center justify-center"
      >
        <Plus size={24} />
      </button>
    </div>
  );
};

export default Items;
