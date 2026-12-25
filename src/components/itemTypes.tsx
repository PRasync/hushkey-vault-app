import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown, CreditCard, Database, FileText, Globe, IdCard, Landmark, Server, StickyNote, Terminal, User, Wifi, X,
} from "lucide-react";
import { ItemType } from "../../types";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

/** Every kind of item: its name, icon and colour */
export const ITEM_TYPES = [
  { type: ItemType.LOGIN, label: "Login", icon: Globe, color: "text-blue-400", bg: "bg-blue-400/10", bar: "bg-blue-400" },
  { type: ItemType.CARD, label: "Card", icon: CreditCard, color: "text-green-400", bg: "bg-green-400/10", bar: "bg-green-400" },
  { type: ItemType.NOTE, label: "Secure note", icon: StickyNote, color: "text-yellow-400", bg: "bg-yellow-400/10", bar: "bg-yellow-400" },
  { type: ItemType.IDENTITY, label: "Identity", icon: User, color: "text-pink-400", bg: "bg-pink-400/10", bar: "bg-pink-400" },
  { type: ItemType.WIFI, label: "Wi-Fi", icon: Wifi, color: "text-purple-400", bg: "bg-purple-400/10", bar: "bg-purple-400" },
  { type: ItemType.BANK, label: "Bank account", icon: Landmark, color: "text-emerald-400", bg: "bg-emerald-400/10", bar: "bg-emerald-400" },
  { type: ItemType.DATABASE, label: "Database", icon: Database, color: "text-cyan-400", bg: "bg-cyan-400/10", bar: "bg-cyan-400" },
  { type: ItemType.SERVER, label: "Server", icon: Server, color: "text-indigo-400", bg: "bg-indigo-400/10", bar: "bg-indigo-400" },
  { type: ItemType.SSH_KEY, label: "SSH key", icon: Terminal, color: "text-slate-400", bg: "bg-slate-400/10", bar: "bg-slate-400" },
  { type: ItemType.ID_CARD, label: "ID card", icon: IdCard, color: "text-teal-400", bg: "bg-teal-400/10", bar: "bg-teal-400" },
  { type: ItemType.FILE, label: "Files", icon: FileText, color: "text-rose-400", bg: "bg-rose-400/10", bar: "bg-rose-400" },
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

const MAIN: ItemType[] = [ItemType.LOGIN, ItemType.CARD, ItemType.NOTE, ItemType.WIFI];

/** The first step of a new item: the common ones, then the rest */
export const ItemTypePicker: React.FC<{
  onClose: () => void;
  onSelect: (type: ItemType) => void;
}> = ({ onClose, onSelect }) => {
  const [showAll, setShowAll] = useState(false);
  const others = useRef<HTMLUListElement>(null);

  // The keyboard goes on in the list that just opened
  useEffect(() => {
    if (showAll) others.current?.querySelector("button")?.focus();
  }, [showAll]);

  return (
    <Dialog label="New item" onClose={onClose}>
      <div className="pl-5 pr-3 py-2.5 border-b border-gray-800 flex justify-between items-center shrink-0">
        <h2 className="font-bold text-white text-lg">New item</h2>
        <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
      </div>
      <div className="p-4 overflow-y-auto custom-scrollbar">
        <ul className="grid grid-cols-2 gap-3">
          {ITEM_TYPES.filter(({ type }) => MAIN.includes(type)).map(({ type, label, icon: Icon, color, bg }) => (
            <li key={type}>
              <button
                onClick={() => onSelect(type)}
                className="w-full p-4 flex flex-col items-start gap-3 text-left font-medium text-white bg-gray-800/60 hover:bg-gray-800 border border-gray-800 hover:border-gray-600 rounded-xl transition-colors"
              >
                <span className={`p-2 rounded-lg ${bg} ${color}`}><Icon size={20} /></span> {label}
              </button>
            </li>
          ))}
        </ul>
        {!showAll ? (
          <button
            aria-expanded={false}
            onClick={() => setShowAll(true)}
            className="tap mt-3 w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800 font-medium transition-colors"
          >
            More <ChevronDown size={16} />
          </button>
        ) : (
          <ul ref={others} className="mt-3 grid sm:grid-cols-2 gap-1">
            {ITEM_TYPES.filter(({ type }) => !MAIN.includes(type)).map(({ type, label, icon: Icon, color }) => (
              <li key={type}>
                <button
                  onClick={() => onSelect(type)}
                  className="w-full min-h-[44px] px-3 flex items-center gap-3 text-left text-gray-100 hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <Icon size={18} className={color} /> {label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
};
