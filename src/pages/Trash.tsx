import React, { useEffect, useState } from "react";
import { Folder, RotateCcw, Trash2 } from "lucide-react";
import DatabaseService from "../services/database";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useTrashStore } from "../stores/trashStore";
import type { Vault } from "../../types";
import ConfirmationModal from "../components/ConfirmationModal";
import { ItemTypeIcon, typeLabel } from "../components/itemTypes";
import { Link } from "react-router-dom";

const DAY = 24 * 60 * 60 * 1000;
const count = (number: number, one: string) => `${number} ${number === 1 ? one : `${one}s`}`;

const actionClass = "min-h-[44px] flex-1 sm:flex-none px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors";

const Row: React.FC<{
  icon: React.ReactNode;
  name: string;
  text: string;
  onRestore: () => void;
  onDelete: () => void;
}> = ({ icon, name, text, onRestore, onDelete }) => (
  <li className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
    <div className="flex-1 min-w-0 flex items-center gap-4">
      <span className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block font-medium text-white break-words">{name}</span>
        <span className="block text-sm text-gray-400">{text}</span>
      </span>
    </div>
    <div className="flex gap-2">
      <button onClick={onRestore} aria-label={`Restore ${name}`} className={`${actionClass} bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white`}>
        <RotateCcw size={16} /> Restore
      </button>
      <button onClick={onDelete} aria-label={`Delete forever: ${name}`} className={`${actionClass} border border-red-500/40 text-red-300 hover:bg-red-950/60`}>
        <Trash2 size={16} /> Delete forever
      </button>
    </div>
  </li>
);

const Trash: React.FC = () => {
  const {
    deletedItems, deletedVaults, loadTrash, restoreItem, restoreVault, permanentDeleteItem, permanentDeleteVault, emptyTrash, isLoading,
  } = useTrashStore();
  const userId = useAuthStore((state) => state.user?.id);
  const [days, setDays] = useState<number | null>(null);
  const [restoring, setRestoring] = useState<Vault | null>(null);

  useEffect(() => {
    void loadTrash();
    if (userId) DatabaseService.getAutoDeleteDays(userId).then(setDays, () => {});
  }, [loadTrash, userId]);

  /** Run an action, and say how it went */
  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      toast(done);
    } catch (error) {
      console.error("Trash:", error);
      toastError("That did not work. Check your connection and try again.");
    }
  };

  const deleteForever = async (name: string, action: () => Promise<unknown>) => {
    const sure = await ask({
      title: `Delete “${name}” forever?`,
      message: "Nobody can bring it back.",
      confirmText: "Delete forever",
    });
    if (sure) await run(action, "Deleted forever");
  };

  const empty = async () => {
    const parts = [
      deletedItems.length > 0 && count(deletedItems.length, "item"),
      deletedVaults.length > 0 && count(deletedVaults.length, "vault"),
    ].filter(Boolean);
    const sure = await ask({
      title: "Empty the trash?",
      message: `${parts.join(" and ")} will be gone. Nobody can bring them back.`,
      confirmText: "Empty trash",
    });
    if (sure) await run(emptyTrash, "The trash is empty");
  };

  const timeLeft = (deletedAt?: string) => {
    if (!days || !deletedAt) return "";
    const left = Math.max(0, Math.ceil((new Date(deletedAt).getTime() + days * DAY - Date.now()) / DAY));
    return left === 0 ? ", goes away today" : `, ${count(left, "day")} left`;
  };

  const isEmpty = deletedItems.length === 0 && deletedVaults.length === 0;
  const listClass = "bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <ConfirmationModal
        isOpen={!!restoring}
        onClose={() => setRestoring(null)}
        onConfirm={() => run(() => restoreVault(restoring!.id, true), "Restored")}
        title={`Restore “${restoring?.name}”?`}
        message={`It has ${count(restoring?.itemCount ?? 0, "item")}.`}
        confirmText="Restore all"
        type="info"
      >
        <button
          onClick={() => {
            const vault = restoring!;
            setRestoring(null);
            void run(() => restoreVault(vault.id, false), "Restored without its items");
          }}
          className="w-full mt-3 h-12 rounded-xl text-gray-300 hover:text-white font-medium"
        >
          Only the empty vault
        </button>
      </ConfirmationModal>

      <div className="flex flex-wrap items-center gap-4">
        <div className="mr-auto">
          <h1 className="text-2xl md:text-3xl font-bold text-white">Trash</h1>
          <p className="mt-1 text-sm text-gray-400">
            {days === 0 ? "Stays here until you delete it."
              : days ? `Gone for good after ${count(days, "day")}.`
              : "Deleted items and vaults."}{" "}
            <Link to="/settings" className="tap underline hover:text-white">Change</Link>
          </p>
        </div>
        {!isEmpty && (
          <button onClick={empty} className="h-11 px-5 rounded-xl border border-red-500/40 text-red-300 hover:bg-red-950/60 font-medium transition-colors">
            Empty trash
          </button>
        )}
      </div>

      {isLoading && isEmpty ? (
        <div className="space-y-3" aria-label="Loading">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className="h-20 bg-gray-900 rounded-2xl animate-pulse" />)}
        </div>
      ) : isEmpty ? (
        <div className="p-6 md:p-8 bg-gray-900 border border-gray-800 rounded-2xl">
          <Trash2 size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">The trash is empty</p>
          <p className="mt-1 text-sm text-gray-400">Things you delete come here first.</p>
        </div>
      ) : (
        <>
          {deletedVaults.length > 0 && (
            <section>
              <h2 className="mb-2 font-bold text-white">Vaults</h2>
              <ul className={listClass}>
                {deletedVaults.map((vault) => (
                  <Row
                    key={vault.id}
                    icon={<Folder size={20} className="text-gray-300" />}
                    name={vault.name}
                    text={`${count(vault.itemCount, "item")}${timeLeft(vault.deletedAt)}`}
                    onRestore={() => setRestoring(vault)}
                    onDelete={() => void deleteForever(vault.name, () => permanentDeleteVault(vault.id))}
                  />
                ))}
              </ul>
            </section>
          )}
          {deletedItems.length > 0 && (
            <section>
              <h2 className="mb-2 font-bold text-white">Items</h2>
              <ul className={listClass}>
                {deletedItems.map((item) => (
                  <Row
                    key={item.id}
                    icon={<ItemTypeIcon type={item.type} />}
                    name={item.name}
                    text={`${typeLabel(item.type)}${timeLeft(item.deletedAt)}`}
                    onRestore={() => void run(() => restoreItem(item.id), "Restored")}
                    onDelete={() => void deleteForever(item.name, () => permanentDeleteItem(item.id))}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Trash;
