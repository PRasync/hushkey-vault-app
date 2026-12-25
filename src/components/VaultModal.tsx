import React, { useEffect, useState } from "react";
import { Briefcase, CreditCard, Folder, Shield, User } from "lucide-react";
import { Vault } from "../../types";
import { toastError } from "../stores/feedback";
import { useVaultStore } from "../stores/vaultStore";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { Button } from "./ui/Button";
import { inputClass, labelClass } from "./ui/styles";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Without it, a new vault is made */
  vault?: Vault | null;
}

const ICONS = { Folder, Briefcase, CreditCard, User, Shield };
const ICON_NAMES: Record<string, string> = { CreditCard: "Card", User: "Person" };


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
        <DialogHeader title={title} onClose={onClose} />

        <div className="p-5 space-y-5 overflow-y-auto">
          <div>
            <label htmlFor="vault-name" className={labelClass}>Name</label>
            <input
              id="vault-name"
              data-autofocus
              value={name}
              onChange={(event) => { setName(event.target.value); setNameMissing(false); }}
              placeholder="Personal, Work, Family"
              aria-invalid={nameMissing}
              aria-describedby={nameMissing ? "vault-name-error" : undefined}
              className={`${inputClass} ${nameMissing ? "!border-red-500" : ""}`}
            />
            {nameMissing && <p id="vault-name-error" role="alert" className="mt-1.5 text-xs text-red-400">Give the vault a name</p>}
          </div>

          <div>
            <label htmlFor="vault-description" className={labelClass}>Description (optional)</label>
            <textarea
              id="vault-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className={`${inputClass} resize-none`}
            />
          </div>

          <fieldset>
            <legend className={labelClass}>Icon</legend>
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
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export default VaultModal;
