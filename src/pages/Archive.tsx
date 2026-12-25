import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Archive as ArchiveIcon, ArchiveRestore } from "lucide-react";
import { useItemStore } from "../stores/itemStore";
import { itemSummary } from "../utils/itemSummary";
import { putBack } from "../utils/archive";
import { ItemTypeIcon } from "../components/itemTypes";
import { ListSkeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";

/** Old items that must not get in the way. Guardian still checks them. */
const Archive: React.FC = () => {
  const { items: allItems, vaults, loadItems, loadVaults } = useItemStore();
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
        <p className="mt-1 text-sm text-gray-400">Old items you want to keep. Guardian still checks their passwords.</p>
      </div>

      {!ready ? (
        <ListSkeleton rows={3} />
      ) : items.length === 0 ? (
        <div className="p-6 md:p-8 bg-gray-900 border border-gray-800 rounded-2xl">
          <ArchiveIcon size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">The archive is empty</p>
          <p className="mt-1 text-sm text-gray-400">Choose Archive in the menu of an item. It leaves your lists and comes here.</p>
        </div>
      ) : (
        <ul className="bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800">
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
                    <span className="block text-sm text-gray-400 truncate">
                      {[itemSummary(item), vault?.name].filter(Boolean).join(" in ")}
                    </span>
                  </span>
                </Link>
                <button
                  onClick={() => void putBack(item)}
                  aria-label={`Put back ${item.name}`}
                  className="tap h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <ArchiveRestore size={16} /> Put back
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Archive;
