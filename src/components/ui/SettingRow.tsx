import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cardClass } from "./styles";

/** A group of settings with a title */
export const SettingGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h2 className="mb-2 px-1 font-bold text-white">{title}</h2>
    <div className={`${cardClass} divide-y divide-gray-800 overflow-hidden`}>{children}</div>
  </section>
);

/** One setting. `to` or `onOpen` makes the whole row open something. */
export const SettingRow: React.FC<{
  icon?: React.ElementType;
  title: string;
  text?: React.ReactNode;
  to?: string;
  onOpen?: () => void;
  danger?: boolean;
  children?: React.ReactNode;
}> = ({ icon: Icon, title, text, to, onOpen, danger, children }) => {
  const content = (
    <>
      {Icon && <Icon size={18} className="shrink-0 text-gray-300" />}
      <span className="flex-1 min-w-0">
        <span className={`block font-medium ${danger ? "text-red-300" : "text-white"}`}>{title}</span>
        {text && <span className="block text-xs text-gray-400">{text}</span>}
      </span>
      {to || onOpen ? <ChevronRight size={18} className="shrink-0 text-gray-400" /> : children}
    </>
  );
  const className = "w-full min-h-[52px] px-4 py-2 flex items-center gap-4 text-left";
  const linkClass = `${className} hover:bg-gray-850 transition-colors focus-visible:-outline-offset-2`;
  if (to) return <Link to={to} className={linkClass}>{content}</Link>;
  if (onOpen) return <button type="button" onClick={onOpen} className={linkClass}>{content}</button>;
  return <div className={className}>{content}</div>;
};
