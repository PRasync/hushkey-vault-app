import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Briefcase, ChevronRight, CreditCard, Edit2, Folder, Link2, Plus, Share2, Shield, Trash2, User,
} from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { useShareStore } from "../stores/shareStore";
import { useVaultStore } from "../stores/vaultStore";
import { isListed } from "../utils/archive";
import { formatRelativeDate } from "../utils/dateUtils";
import { itemSummary } from "../utils/itemSummary";
import { shareStatus } from "../utils/shareStatus";
import { Vault } from "../../types";
import { BiometricOffer } from "../components/BiometricOffer";
import ConfirmationModal from "../components/ConfirmationModal";
import ShareModal from "../components/ShareModal";
import VaultModal from "../components/VaultModal";
import { ItemTypeIcon, ItemTypePicker } from "../components/itemTypes";
import { Menu } from "../components/ui/Menu";
import { CardsSkeleton } from "../components/ui/Skeleton";

const ICONS: Record<string, React.ElementType> = { Folder, Briefcase, CreditCard, User, Shield };

const Vaults: React.FC = () => {
  const navigate = useNavigate();
  const { vaults: allVaults, loadVaults, deleteVault, favoriteItems, loadFavoriteItems } = useVaultStore();
  const { shares, fetchShares } = useShareStore();
  const items = useItemStore((state) => state.items);
  const userId = useAuthStore((state) => state.user?.id);

  // `null` makes a new vault
  const [editing, setEditing] = useState<Vault | null | undefined>();
  const [sharing, setSharing] = useState<Vault>();
  const [deleting, setDeleting] = useState<Vault>();
  const [picking, setPicking] = useState(false);
  const [ready, setReady] = useState(allVaults.length > 0);

  useEffect(() => {
    if (!userId) return;
    void loadVaults().finally(() => setReady(true));
    void loadFavoriteItems();
    void useItemStore.getState().loadItems(); // for the search, and to count the archive
    void fetchShares(userId);
  }, [userId]);

  const vaults = allVaults.filter((vault) => !vault.deletedAt);
  const activeShares = shares.filter((share) => shareStatus(share) === "active");
  const favorites = favoriteItems.filter(isListed);
  /** The server counts archived items too: it cannot see which ones they are */
  const countOf = (vault: Vault) =>
    Math.max(0, vault.itemCount - items.filter((item) => item.vaultId === vault.id && item.archivedAt && !item.deletedAt).length);
  const isShared = (vault: Vault) => activeShares.some((share) => share.vaultId === vault.id);

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <VaultModal
        isOpen={editing !== undefined}
        onClose={() => {
          setEditing(undefined);
          void loadVaults();
        }}
        vault={editing}
      />
      <ShareModal isOpen={!!sharing} onClose={() => setSharing(undefined)} item={sharing} type="vault" />
      <ConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(undefined)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteVault(deleting.id);
          void loadVaults();
        }}
        title={`Delete “${deleting?.name}”?`}
        message={
          deleting?.itemCount
            ? `The vault and its ${deleting.itemCount === 1 ? "item" : `${deleting.itemCount} items`} move to Trash. You can restore them from there.`
            : "The vault moves to Trash. You can restore it from there."
        }
        confirmText="Move to Trash"
        type="warning"
      />
      {picking && (
        <ItemTypePicker onClose={() => setPicking(false)} onSelect={(type) => navigate(`/items/new?type=${type}`)} />
      )}

      <BiometricOffer />

      {favorites.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Quick access</h2>
          <ul className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x scroll-px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-3 xl:grid-cols-4 md:overflow-visible">
            {favorites.map((item) => (
              <li key={item.id} className="w-56 md:w-auto shrink-0 snap-start">
                <Link
                  to={`/items/${item.id}`}
                  className="flex items-center gap-3 p-3 bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-xl transition-colors"
                >
                  <span className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center shrink-0">
                    <ItemTypeIcon type={item.type} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-white truncate">{item.name}</span>
                    <span className="block text-sm text-gray-400 truncate">{itemSummary(item)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold text-white">Your vaults</h1>
          <button
            onClick={() => setEditing(null)}
            className="tap flex items-center gap-2 h-9 px-4 bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus size={16} /> New vault
          </button>
        </div>

        {!ready && vaults.length === 0 ? (
          <CardsSkeleton className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4" />
        ) : vaults.length === 0 ? (
          <div className="p-6 md:p-8 bg-gray-900 border border-gray-800 rounded-2xl">
            <p className="font-medium text-white">Make your first vault</p>
            <p className="mt-1 mb-4 text-sm text-gray-400">A vault is a folder for your items. For example: Personal, Family or Work.</p>
            <button
              onClick={() => setEditing(null)}
              className="tap h-9 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium transition-colors"
            >
              New vault
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
            {vaults.map((vault) => {
              const Icon = ICONS[vault.icon] ?? Folder;
              return (
                <li
                  key={vault.id}
                  className="relative flex items-center gap-1 pr-2 bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-2xl transition-colors"
                >
                  <Link to={`/items?vault=${vault.id}`} className="flex-1 min-w-0 flex items-center gap-4 p-4 rounded-2xl">
                    <span className="p-2.5 rounded-xl bg-gray-800 text-primary-300 shrink-0"><Icon size={20} /></span>
                    <span className="min-w-0">
                      <span className="block font-bold text-white break-words">{vault.name}</span>
                      <span className="block text-sm text-gray-300">
                        {countOf(vault) === 1 ? "1 item" : `${countOf(vault)} items`}
                        {isShared(vault) && (
                          <span className="ml-2 inline-flex items-center gap-1 text-primary-300"><Link2 size={14} /> Shared</span>
                        )}
                      </span>
                      <span className="block text-sm text-gray-400">
                        Changed: {formatRelativeDate(vault.updatedAt ?? vault.createdAt)}
                      </span>
                    </span>
                  </Link>
                  <Menu
                    label={`More options for ${vault.name}`}
                    options={[
                      { label: "Edit", icon: Edit2, onSelect: () => setEditing(vault) },
                      { label: "Share", icon: Share2, onSelect: () => setSharing(vault) },
                      { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(vault) },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {shares.length > 0 && (
        <Link
          to="/shares"
          className="flex items-center gap-4 p-4 bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-2xl transition-colors"
        >
          <span className="p-2.5 rounded-xl bg-gray-800 text-primary-300"><Link2 size={20} /></span>
          <span className="flex-1">
            <span className="block font-bold text-white">Shared links</span>
            <span className="block text-sm text-gray-400">
              {activeShares.length === 0 ? "None is open now" : activeShares.length === 1 ? "1 link is open" : `${activeShares.length} links are open`}
            </span>
          </span>
          <ChevronRight size={20} className="text-gray-400" />
        </Link>
      )}

      {vaults.length > 0 && (
        <button
          onClick={() => setPicking(true)}
          aria-label="New item"
          className="md:hidden fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 w-12 h-12 bg-primary-600 active:bg-primary-700 text-white rounded-full shadow-xl flex items-center justify-center"
        >
          <Plus size={24} />
        </button>
      )}
    </div>
  );
};

export default Vaults;
