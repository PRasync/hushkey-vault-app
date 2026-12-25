import React from "react";
import { Folder, X } from "lucide-react";
import type { Vault } from "../../types";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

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
      <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">Move to another vault</h2>
        <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
      </div>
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
              {description && <span className="block text-sm text-gray-400 truncate">{description}</span>}
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
};

export default MoveToVaultModal;
