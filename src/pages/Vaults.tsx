import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Edit2, Link2, Share2, Trash2 } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { useShareStore } from "../stores/shareStore";
import { useVaultStore } from "../stores/vaultStore";
import { isListed } from "../utils/archive";
import { itemSummary } from "../utils/itemSummary";
import { shareStatus } from "../utils/shareStatus";
import { ItemType, Vault } from "../../types";
import { BiometricOffer, canOfferBiometric } from "../components/BiometricOffer";
import ConfirmationModal from "../components/ConfirmationModal";
import ShareModal from "../components/ShareModal";
import { SiteIcon } from "../components/SiteIcon";
import VaultModal from "../components/VaultModal";
import { vaultColor } from "../components/vaultLook";
import { ItemTypeIcon, typeColor } from "../components/itemTypes";
import { Button } from "../components/ui/Button";
import { Menu } from "../components/ui/Menu";
import { Skeleton } from "../components/ui/Skeleton";
import { Tile } from "../components/ui/Tile";
import { NewVaultCard, VaultCard } from "../components/ui/VaultCard";
import { cardClass } from "../components/ui/styles";

const SPOTS: [number, number][] = [
  [18, 56],
  [54, 68],
  [82, 52],
  [34, 74],
  [68, 44],
];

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
  const [ready, setReady] = useState(allVaults.length > 0);

  useEffect(() => {
    if (!userId) return;
    // All at once: quick access above the vaults must not push them down later
    void Promise.allSettled([loadVaults(), loadFavoriteItems(), canOfferBiometric()]).then(() => setReady(true));
    void useItemStore.getState().loadItems(); // for the search, and to count the archive
    void fetchShares(userId);
  }, [userId]);

  const vaults = allVaults.filter((vault) => !vault.deletedAt);
  const activeShares = shares.filter((share) => shareStatus(share) === "active");
  const favorites = favoriteItems.filter(isListed);
  /** The server counts archived items too: it cannot see which ones they are */
  const countOf = (vault: Vault) =>
    Math.max(0, vault.itemCount - items.filter((item) => item.vaultId === vault.id && item.archivedAt && !item.deletedAt).length);
  const totalItems = vaults.reduce((sum, vault) => sum + countOf(vault), 0);
  const isShared = (vault: Vault) => activeShares.some((share) => share.vaultId === vault.id);

  if (!ready) return <Skeleton title />;

  return (
    <div className="space-y-6">
      <VaultModal
        isOpen={editing !== undefined}
        onClose={() => {
          setEditing(undefined);
          void loadVaults();
        }}
        vault={editing}
      />
      <ShareModal isOpen={!!sharing} onClose={() => setSharing(undefined)} item={sharing ?? null} type="vault" />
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

      <BiometricOffer />

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-title text-ink">Vaults</h1>
          <p className="mt-0.5 text-label text-dim">
            {vaults.length} {vaults.length === 1 ? "vault" : "vaults"}, {totalItems} {totalItems === 1 ? "item" : "items"}
          </p>
        </div>
      </div>

      {favorites.length > 0 && (
        <section>
          <h2 className="mb-3 text-body-strong text-ink">Quick access</h2>
          <ul className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x scroll-px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-3 xl:grid-cols-4 md:overflow-visible">
            {favorites.map((item) => {
              const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
              return (
                <li key={item.id} className="w-56 md:w-auto shrink-0 snap-start">
                  <Link
                    to={`/items/${item.id}`}
                    className={`${cardClass} flex items-center gap-3 p-3 hover:bg-hover transition-colors`}
                  >
                    <Tile
                      color={typeColor(item.type)}
                      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
                    />
                    <span className="min-w-0">
                      <span className="block text-body-strong text-ink truncate">{item.name}</span>
                      <span className="block text-label text-dim truncate">{itemSummary(item)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        {vaults.length === 0 ? (
          <div className={`${cardClass} p-6 md:p-8`}>
            <p className="text-body-strong text-ink">Make your first vault</p>
            <p className="mt-1 mb-4 text-body text-dim">A vault is a folder for your items. For example: Personal, Family or Work.</p>
            <Button variant="primary" onClick={() => setEditing(null)}>
              New vault
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {vaults.map((vault, index) => {
              const count = countOf(vault);
              const detail = `${count === 1 ? "1 item" : `${count} items`}${isShared(vault) ? " · Shared" : ""}`;
              const inside = items.filter((item) => isListed(item) && item.vaultId === vault.id).slice(0, 4);
              const tiles = inside.length > 0 ? inside.map((item) => {
                const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
                return (
                  <Tile
                    key={item.id}
                    color={typeColor(item.type)}
                    icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
                  />
                );
              }) : undefined;

              return (
                <li key={vault.id}>
                  <VaultCard
                    name={vault.name}
                    detail={detail}
                    color={vaultColor(vault.id)}
                    spot={SPOTS[index % SPOTS.length]}
                    tiles={tiles}
                    onOpen={() => navigate(`/items?vault=${vault.id}`)}
                    action={
                      <Menu
                        label={`More options for ${vault.name}`}
                        options={[
                          { label: "Edit", icon: Edit2, onSelect: () => setEditing(vault) },
                          { label: "Share", icon: Share2, onSelect: () => setSharing(vault) },
                          { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(vault) },
                        ]}
                      />
                    }
                  />
                </li>
              );
            })}
            <li>
              <NewVaultCard onClick={() => setEditing(null)} />
            </li>
          </ul>
        )}
      </section>

      {shares.length > 0 && (
        <Link
          to="/shares"
          className={`${cardClass} flex items-center gap-4 p-4 hover:bg-hover transition-colors`}
        >
          <span className="hk-ibox"><Link2 size={18} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-body-strong text-ink">Shared links</span>
            <span className="block text-label text-dim">
              {activeShares.length === 0 ? "None is open now" : activeShares.length === 1 ? "1 link is open" : `${activeShares.length} links are open`}
            </span>
          </span>
          <ChevronRight size={20} className="text-dim shrink-0" />
        </Link>
      )}
    </div>
  );
};

export default Vaults;
