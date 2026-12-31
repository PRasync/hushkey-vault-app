import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore } from "lucide-react";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { itemSummary } from "../utils/itemSummary";
import { putBack } from "../utils/archive";
import { ItemType } from "../../types";
import { SiteIcon } from "../components/SiteIcon";
import { ItemTypeIcon, typeColor } from "../components/itemTypes";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { Tile } from "../components/ui/Tile";
import { cardClass } from "../components/ui/styles";

/** Old items that must not get in the way. Guardian still checks them. */
const Archive: React.FC = () => {
  const { items: allItems, loadItems } = useItemStore();
  const { vaults, loadVaults } = useVaultStore();
  const [ready, setReady] = useState(allItems.length > 0);

  useEffect(() => {
    void loadVaults();
    void loadItems().finally(() => setReady(true));
  }, [loadItems, loadVaults]);

  const items = allItems
    .filter((item) => item.archivedAt && !item.deletedAt)
    .sort((a, b) => b.archivedAt!.localeCompare(a.archivedAt!));

  return (
    <div className="max-w-[var(--size-page)] mx-auto space-y-5">
      <div>
        <PageHeader title="Archive" backTo="/items" backLabel="Items" />
        <p className="mt-1 text-label text-dim">Guardian still checks these passwords.</p>
      </div>

      {!ready ? (
        <Skeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState title="The archive is empty">
          Choose Archive in the menu of an item. It leaves your lists and comes here.
        </EmptyState>
      ) : (
        <ul className={`${cardClass} divide-y divide-divider overflow-hidden`}>
          {items.map((item) => {
            const vault = vaults.find(({ id }) => id === item.vaultId);
            const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
            return (
              <li key={item.id} className="flex items-center gap-2 pr-3">
                <Link to={`/items/${item.id}`} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 rounded-control focus-visible:-outline-offset-2">
                  <Tile
                    color={typeColor(item.type)}
                    icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
                  />
                  <span className="min-w-0">
                    <span className="block text-body-strong text-ink line-clamp-2 break-words">{item.name}</span>
                    <span className="block text-label text-dim truncate">
                      {[itemSummary(item), vault?.name].filter(Boolean).join(" in ")}
                    </span>
                  </span>
                </Link>
                <Button onClick={() => void putBack(item)} aria-label={`Put back ${item.name}`}>
                  <ArchiveRestore size={16} /> Put back
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Archive;
