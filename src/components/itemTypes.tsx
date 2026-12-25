import React from "react";
import {
  CreditCard, Database, FileText, Globe, IdCard, Landmark, Server, StickyNote, Terminal, User, Wifi, X,
} from "lucide-react";
import { ItemType } from "../../types";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

/** Every kind of item: its name, icon and colour */
export const ITEM_TYPES = [
  { type: ItemType.LOGIN, label: "Login", description: "A username and password for a website", icon: Globe, color: "text-blue-400", bg: "bg-blue-400/10", bar: "bg-blue-400" },
  { type: ItemType.CARD, label: "Card", description: "A credit or debit card", icon: CreditCard, color: "text-green-400", bg: "bg-green-400/10", bar: "bg-green-400" },
  { type: ItemType.NOTE, label: "Secure note", description: "Any text that must stay private", icon: StickyNote, color: "text-yellow-400", bg: "bg-yellow-400/10", bar: "bg-yellow-400" },
  { type: ItemType.IDENTITY, label: "Identity", description: "Name, address and contact details", icon: User, color: "text-pink-400", bg: "bg-pink-400/10", bar: "bg-pink-400" },
  { type: ItemType.WIFI, label: "Wi-Fi", description: "A network name and password", icon: Wifi, color: "text-purple-400", bg: "bg-purple-400/10", bar: "bg-purple-400" },
  { type: ItemType.BANK, label: "Bank account", description: "Account number and IFSC or IBAN", icon: Landmark, color: "text-emerald-400", bg: "bg-emerald-400/10", bar: "bg-emerald-400" },
  { type: ItemType.DATABASE, label: "Database", description: "Host, user and password", icon: Database, color: "text-cyan-400", bg: "bg-cyan-400/10", bar: "bg-cyan-400" },
  { type: ItemType.SERVER, label: "Server", description: "Address, user and password", icon: Server, color: "text-indigo-400", bg: "bg-indigo-400/10", bar: "bg-indigo-400" },
  { type: ItemType.SSH_KEY, label: "SSH key", description: "Keys and passphrase", icon: Terminal, color: "text-slate-400", bg: "bg-slate-400/10", bar: "bg-slate-400" },
  { type: ItemType.ID_CARD, label: "ID card", description: "Passport, licence or employee ID", icon: IdCard, color: "text-teal-400", bg: "bg-teal-400/10", bar: "bg-teal-400" },
  { type: ItemType.FILE, label: "Files", description: "Documents and pictures", icon: FileText, color: "text-rose-400", bg: "bg-rose-400/10", bar: "bg-rose-400" },
];

const find = (type?: string) => ITEM_TYPES.find((option) => option.type === type);

/** The full colour, for charts */
export const typeBar = (type?: string) => find(type)?.bar ?? "bg-gray-400";

/** "SSH key" for SSH_KEY */
export const typeLabel = (type?: string) => find(type)?.label ?? "Item";

/** The same inside a sentence: "login", but "SSH key" and "Wi-Fi" */
export const typeInText = (type?: string) =>
  typeLabel(type).replace(/^[A-Z](?=[a-z]+( |$))/, (letter) => letter.toLowerCase());

export const ItemTypeIcon: React.FC<{ type?: string; size?: number }> = ({ type, size = 20 }) => {
  const { icon: Icon, color } = find(type) ?? { icon: FileText, color: "text-gray-400" };
  return <Icon size={size} className={color} />;
};

/** The first step of a new item */
export const ItemTypePicker: React.FC<{
  onClose: () => void;
  onSelect: (type: ItemType) => void;
}> = ({ onClose, onSelect }) => (
  <Dialog label="New item" onClose={onClose}>
    <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex justify-between items-center shrink-0">
      <h2 className="font-bold text-white text-lg">New item</h2>
      <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
    </div>
    <div className="p-2 overflow-y-auto custom-scrollbar">
      {ITEM_TYPES.map(({ type, label, description, icon: Icon, color, bg }) => (
        <button
          key={type}
          onClick={() => onSelect(type)}
          className="w-full flex items-center gap-4 p-3 text-left hover:bg-gray-800 rounded-xl transition-colors"
        >
          <span className={`p-2.5 rounded-xl shrink-0 ${bg} ${color}`}><Icon size={22} /></span>
          <span>
            <span className="block text-sm font-bold text-white">{label}</span>
            <span className="block text-xs text-gray-400">{description}</span>
          </span>
        </button>
      ))}
    </div>
  </Dialog>
);
