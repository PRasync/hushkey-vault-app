import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Archive as ArchiveIcon, ArchiveRestore } from "lucide-react";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { itemSummary } from "../utils/itemSummary";
import { putBack } from "../utils/archive";
import { ItemTypeIcon } from "../components/itemTypes";
import { Skeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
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
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <PageHeader title="Archive" backTo="/items" backLabel="Items" />
        <p className="mt-1 text-xs text-gray-400">Guardian still checks these passwords.</p>
      </div>

      {!ready ? (
        <Skeleton rows={3} />
      ) : items.length === 0 ? (
        <div className={`${cardClass} p-6 md:p-8`}>
          <ArchiveIcon size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">The archive is empty</p>
          <p className="mt-1 text-xs text-gray-400">Choose Archive in the menu of an item. It leaves your lists and comes here.</p>
        </div>
      ) : (
        <ul className={`${cardClass} divide-y divide-gray-800`}>
          {items.map((item) => {
            const vault = vaults.find(({ id }) => id === item.vaultId);
            return (
              <li key={item.id} className="flex items-center gap-2 pr-3">
                <Link to={`/items/${item.id}`} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 rounded-xl focus-visible:-outline-offset-2">
                  <span className="w-9 h-9 rounded-full bg-gray-800 flex items-center justify-center shrink-0">
                    <ItemTypeIcon type={item.type} size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-white line-clamp-2 break-words">{item.name}</span>
                    <span className="block text-xs text-gray-400 truncate">
                      {[itemSummary(item), vault?.name].filter(Boolean).join(" in ")}
                    </span>
                  </span>
                </Link>
                <Button
                  onClick={() => void putBack(item)}
                  aria-label={`Put back ${item.name}`}>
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
