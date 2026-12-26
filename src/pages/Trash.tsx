import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Folder, RotateCcw, Trash2 } from "lucide-react";
import DatabaseService from "../services/database";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useTrashStore } from "../stores/trashStore";
import type { Vault } from "../../types";
import ConfirmationModal from "../components/ConfirmationModal";
import { ItemTypeIcon, typeLabel } from "../components/itemTypes";
import { Skeleton } from "../components/ui/Skeleton";
import { BackLink } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { cardClass } from "../components/ui/styles";

const DAY = 24 * 60 * 60 * 1000;
const count = (number: number, one: string) => `${number} ${number === 1 ? one : `${one}s`}`;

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
        <span className="block text-xs text-gray-400">{text}</span>
      </span>
    </div>
    <div className="flex gap-2">
      <Button className="flex-1 sm:flex-none" onClick={onRestore} aria-label={`Restore ${name}`}>
        <RotateCcw size={16} /> Restore
      </Button>
      <Button variant="dangerOutline" className="flex-1 sm:flex-none" onClick={onDelete} aria-label={`Delete forever: ${name}`}>
        <Trash2 size={16} /> Delete forever
      </Button>
    </div>
  </li>
);

const Trash: React.FC = () => {
  const {
    deletedItems, deletedVaults, loadTrash, restoreItem, restoreVault, permanentDeleteItem, permanentDeleteVault, emptyTrash,
  } = useTrashStore();
  const userId = useAuthStore((state) => state.user?.id);
  const [ready, setReady] = useState(false);
  const [days, setDays] = useState<number | null>(null);
  const [restoring, setRestoring] = useState<Vault | null>(null);

  useEffect(() => {
    void loadTrash().finally(() => setReady(true));
    if (userId) DatabaseService.getAutoDeleteDays(userId).then(setDays, () => {});
  }, [loadTrash, userId]);

  /** Run an action, and say how it went */
  const run = async <T,>(action: () => Promise<T>, done: string | ((result: T) => string)) => {
    try {
      const result = await action();
      toast(typeof done === "string" ? done : done(result));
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
        <Button variant="ghost" className="w-full mt-3"
          onClick={() => {
            const vault = restoring!;
            setRestoring(null);
            void run(() => restoreVault(vault.id, false), "Restored without its items");
          }}>
          Only the empty vault
        </Button>
      </ConfirmationModal>

      <div className="flex flex-wrap items-center gap-4">
        <div className="mr-auto">
          <span className="md:hidden"><BackLink to="/settings">Settings</BackLink></span>
          <h1 className="text-xl md:text-2xl font-bold text-white">Trash</h1>
          <p className="mt-1 text-xs text-gray-400">
            {days === 0 ? "Stays here until you delete it."
              : days ? `Gone for good after ${count(days, "day")}.`
              : "Deleted items and vaults."}{" "}
            <Link to="/settings" className="tap underline hover:text-white">Change</Link>
          </p>
        </div>
        {!isEmpty && (
          <Button variant="dangerOutline" onClick={empty}>
            Empty trash
          </Button>
        )}
      </div>

      {!ready && isEmpty ? (
        <Skeleton rows={3} />
      ) : isEmpty ? (
        <div className={`${cardClass} p-6 md:p-8`}>
          <Trash2 size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">The trash is empty</p>
          <p className="mt-1 text-xs text-gray-400">Things you delete come here first.</p>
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
                    onRestore={() => void run(() => restoreItem(item.id), (vault) => (vault ? `Restored, with its vault “${vault}”` : "Restored"))}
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
