import React, { useEffect, useState } from "react";
import { Vault } from "../../types";
import { toastError } from "../stores/feedback";
import { useVaultStore } from "../stores/vaultStore";
import { VAULT_ICONS } from "./vaultLook";
import { Button } from "./ui/Button";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { FieldGroup, NameField } from "./ui/FieldGroup";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Without it, a new vault is made */
  vault?: Vault | null;
}

const ICONS = VAULT_ICONS;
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
            <NameField
              id="vault-name"
              data-autofocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameMissing(false);
              }}
              placeholder="Personal, Work, Family"
              aria-invalid={nameMissing}
              aria-describedby={nameMissing ? "vault-name-error" : undefined}
            />
            {nameMissing && (
              <p id="vault-name-error" role="alert" className="mt-1.5 text-label text-fix">
                Give the vault a name
              </p>
            )}
          </div>

          <FieldGroup>
            <label htmlFor="vault-description" className="hk-field">
              <span>What is it for? (optional)</span>
              <textarea
                id="vault-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={2}
                className="focus-visible:!shadow-none"
              />
            </label>
          </FieldGroup>

          <fieldset>
            <legend className="mb-2 text-label text-dim">Symbol</legend>
            <div className="flex flex-wrap gap-2.5">
              {Object.entries(ICONS).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={ICON_NAMES[key] ?? key}
                  aria-pressed={icon === key}
                  onClick={() => setIcon(key)}
                  className={`tap w-11 h-11 rounded-control flex items-center justify-center border transition-colors ${
                    icon === key
                      ? "bg-acc text-onacc border-acc"
                      : "bg-soft text-dim border-divider hover:text-ink hover:bg-hover"
                  }`}
                >
                  <Icon size={20} />
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="p-4 border-t border-divider flex justify-end gap-3">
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
