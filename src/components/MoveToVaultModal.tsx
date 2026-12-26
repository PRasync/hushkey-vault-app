import React from "react";
import { Folder } from "lucide-react";
import type { Vault } from "../../types";
import { Dialog, DialogHeader } from "./ui/Dialog";


interface MoveToVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMove: (vaultId: string) => void;
  currentVaultId: string;
  vaults: Vault[];
}

const MoveToVaultModal: React.FC<MoveToVaultModalProps> = ({ isOpen, onClose, onMove, currentVaultId, vaults }) => {
  if (!isOpen) return null;
  const others = vaults.filter(({ id }) => id !== currentVaultId);

  return (
    <Dialog label="Move to another vault" onClose={onClose} className="max-w-md">
      <DialogHeader title="Move to another vault" onClose={onClose} />
      <div className="p-3 overflow-y-auto">
        {others.length === 0 && <p className="p-3 text-gray-300">You have only one vault. Add another one first.</p>}
        {others.map(({ id, name, description }) => (
          <button
            key={id}
            onClick={() => onMove(id)}
            className="w-full min-h-[56px] flex items-center gap-4 px-3 py-2 rounded-xl text-left hover:bg-gray-800 transition-colors"
          >
            <Folder size={20} className="shrink-0 text-gray-300" />
            <span className="min-w-0">
              <span className="block font-medium text-white break-words">{name}</span>
              {description && <span className="block text-xs text-gray-400 truncate">{description}</span>}
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
};

export default MoveToVaultModal;
