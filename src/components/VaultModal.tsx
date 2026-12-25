import React, { useEffect, useState } from "react";
import { Briefcase, CreditCard, Folder, Shield, User, X } from "lucide-react";
import { Vault } from "../../types";
import { toastError } from "../stores/feedback";
import { useVaultStore } from "../stores/vaultStore";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Without it, a new vault is made */
  vault?: Vault | null;
}

const ICONS = { Folder, Briefcase, CreditCard, User, Shield };
const ICON_NAMES: Record<string, string> = { CreditCard: "Card", User: "Person" };

const fieldClass =
  "w-full mt-1.5 bg-gray-950 border border-gray-700 rounded-xl p-3 text-white placeholder-gray-400 focus:border-primary-500 outline-none";

const VaultModal: React.FC<VaultModalProps> = ({ isOpen, onClose, vault }) => {
  const { createVault, updateVault } = useVaultStore();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("Folder");
  const [nameMissing, setNameMissing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(vault?.name ?? "");
    setDescription(vault?.description ?? "");
    setIcon(vault?.icon ?? "Folder");
    setNameMissing(false);
  }, [isOpen, vault]);

  if (!isOpen) return null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNameMissing(true);
      document.getElementById("vault-name")?.focus();
      return;
    }
    try {
      if (vault) await updateVault(vault.id, { name: name.trim(), description, icon });
      else await createVault(name.trim(), icon, description);
      onClose();
    } catch (error) {
      console.error("Failed to save vault:", error);
      toastError("The vault was not saved. Please try again.");
    }
  };

  const title = vault ? "Edit vault" : "New vault";
  return (
    <Dialog label={title} onClose={onClose} closeOnBackdrop={false}>
      <form onSubmit={save} noValidate className="flex flex-col min-h-0">
        <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div>
            <label htmlFor="vault-name" className="text-sm font-medium text-gray-200">Name</label>
            <input
              id="vault-name"
              data-autofocus
              value={name}
              onChange={(event) => { setName(event.target.value); setNameMissing(false); }}
              placeholder="Personal, Work, Family"
              aria-invalid={nameMissing}
              aria-describedby={nameMissing ? "vault-name-error" : undefined}
              className={`${fieldClass} ${nameMissing ? "!border-red-500" : ""}`}
            />
            {nameMissing && <p id="vault-name-error" role="alert" className="mt-1.5 text-sm text-red-400">Give the vault a name</p>}
          </div>

          <div>
            <label htmlFor="vault-description" className="text-sm font-medium text-gray-200">Description (optional)</label>
            <textarea
              id="vault-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className={`${fieldClass} resize-none`}
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-gray-200 mb-2">Icon</legend>
            <div className="flex gap-3">
              {Object.entries(ICONS).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={ICON_NAMES[key] ?? key}
                  aria-pressed={icon === key}
                  onClick={() => setIcon(key)}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                    icon === key ? "bg-primary-600 text-white" : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                  }`}
                >
                  <Icon size={20} />
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="p-4 border-t border-gray-800 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="tap h-9 px-4 rounded-lg font-medium text-gray-300 hover:text-white">
            Cancel
          </button>
          <button type="submit" className="tap h-9 px-4 rounded-lg font-medium bg-primary-600 hover:bg-primary-700 text-white transition-colors">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
};

export default VaultModal;
