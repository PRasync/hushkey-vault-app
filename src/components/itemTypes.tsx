import React from "react";
import {
  CreditCard, Database, FileText, Globe, IdCard, Landmark, Server, StickyNote, Terminal, User, Wifi,
} from "lucide-react";
import { ItemType } from "../../types";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";
import { X } from "lucide-react";

/** Every kind of item: its name, icon and Lighthouse token colour */
export const ITEM_TYPES = [
  { type: ItemType.LOGIN, label: "Login", icon: Globe, token: "var(--type-login)", color: "text-type-login", bar: "bg-type-login" },
  { type: ItemType.CARD, label: "Card", icon: CreditCard, token: "var(--type-card)", color: "text-type-card", bar: "bg-type-card" },
  { type: ItemType.NOTE, label: "Secure note", icon: StickyNote, token: "var(--type-note)", color: "text-type-note", bar: "bg-type-note" },
  { type: ItemType.WIFI, label: "Wi-Fi", icon: Wifi, token: "var(--type-wifi)", color: "text-type-wifi", bar: "bg-type-wifi" },
  { type: ItemType.IDENTITY, label: "Identity", icon: User, token: "var(--type-identity)", color: "text-type-identity", bar: "bg-type-identity" },
  { type: ItemType.BANK, label: "Bank account", icon: Landmark, token: "var(--type-bank)", color: "text-type-bank", bar: "bg-type-bank" },
  { type: ItemType.DATABASE, label: "Database", icon: Database, token: "var(--type-database)", color: "text-type-database", bar: "bg-type-database" },
  { type: ItemType.SERVER, label: "Server", icon: Server, token: "var(--type-server)", color: "text-type-server", bar: "bg-type-server" },
  { type: ItemType.SSH_KEY, label: "SSH key", icon: Terminal, token: "var(--type-ssh)", color: "text-type-ssh", bar: "bg-type-ssh" },
  { type: ItemType.ID_CARD, label: "ID card", icon: IdCard, token: "var(--type-idcard)", color: "text-type-idcard", bar: "bg-type-idcard" },
  { type: ItemType.FILE, label: "Files", icon: FileText, token: "var(--type-files)", color: "text-type-files", bar: "bg-type-files" },
];

const find = (type?: string) => ITEM_TYPES.find((option) => option.type === type);

/** The token colour for a Tile or TypeCard */
export const typeColor = (type?: string) => find(type)?.token ?? "var(--acc)";

/** The full colour, for charts */
export const typeBar = (type?: string) => find(type)?.bar ?? "bg-dim";

/** "SSH key" for SSH_KEY */
export const typeLabel = (type?: string) => find(type)?.label ?? "Item";

/** The same inside a sentence: "login", but "SSH key" and "Wi-Fi" */
export const typeInText = (type?: string) =>
  typeLabel(type).replace(/^[A-Z](?=[a-z]+( |$))/, (letter) => letter.toLowerCase());

export const ItemTypeIcon: React.FC<{ type?: string; size?: number; className?: string }> = ({
  type, size = 18, className,
}) => {
  const { icon: Icon } = find(type) ?? { icon: FileText };
  return <Icon size={size} className={className} />;
};

/** Chooses what to save. Tips slightly under the pointer. */
export const TypeCard: React.FC<{
  name: string;
  icon: React.ElementType;
  color: string;
  onClick: () => void;
}> = ({ name, icon: Icon, color, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="hk-type"
    style={{ "--c": color } as React.CSSProperties}
  >
    <Icon className="hk-type-wm" aria-hidden="true" />
    <Icon size={23} className="relative" aria-hidden="true" />
    <span className="relative">{name}</span>
  </button>
);

/** The first step of a new item: all eleven types under one question */
export const ItemTypePicker: React.FC<{
  onClose: () => void;
  onSelect: (type: ItemType) => void;
}> = ({ onClose, onSelect }) => (
  <Dialog label="New item" onClose={onClose} className="max-w-[780px]">
    <div className="relative px-6 pt-7 pb-6 overflow-y-auto">
      <IconButton label="Close" onClick={onClose} className="absolute top-3.5 right-3.5">
        <X size={20} />
      </IconButton>
      <h2 className="text-center text-window-title sm:text-title text-ink mb-6 px-8">What do you want to keep safe?</h2>
      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {ITEM_TYPES.map(({ type, label, icon, token }) => (
          <li key={type}>
            <TypeCard name={label} icon={icon} color={token} onClick={() => onSelect(type)} />
          </li>
        ))}
      </ul>
    </div>
  </Dialog>
);
