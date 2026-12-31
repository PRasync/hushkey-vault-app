import React from "react";
import { Folder } from "lucide-react";
import type { Vault } from "../../types";
import { VAULT_ICONS, vaultColor } from "./vaultLook";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Tile } from "./ui/Tile";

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
        {others.length === 0 && <p className="p-3 text-body text-dim">You have only one vault. Add another one first.</p>}
        {others.map(({ id, name, description, icon }) => {
          const Icon = VAULT_ICONS[icon] ?? Folder;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onMove(id)}
              className="w-full min-h-[56px] flex items-center gap-3.5 px-3 py-2 rounded-control text-left hover:bg-hover transition-colors"
            >
              <Tile color={vaultColor(id)} icon={<Icon size={17} />} />
              <span className="min-w-0">
                <span className="block text-body-strong text-ink break-words">{name}</span>
                {description && <span className="block text-label text-dim truncate">{description}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
};

export default MoveToVaultModal;
