import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cardClass } from "./styles";

/** A group of settings with a title */
export const SettingGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h2 className="mb-2 px-1 text-body-strong text-ink">{title}</h2>
    <div className={`${cardClass} divide-y divide-divider overflow-hidden`}>{children}</div>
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
      {Icon && (
        <span className={`hk-ibox ${danger ? "!text-fix" : ""}`}>
          <Icon size={18} />
        </span>
      )}
      <span className="flex-1 min-w-0">
        <span className={`block text-body-strong ${danger ? "text-fix" : "text-ink"}`}>{title}</span>
        {text && <span className="block text-label text-dim">{text}</span>}
      </span>
      {to || onOpen ? <ChevronRight size={16} className="shrink-0 text-dim" /> : children}
    </>
  );
  const className = "w-full min-h-[60px] px-[17px] py-[9px] flex items-center gap-[13px] text-left";
  const linkClass = `${className} hover:bg-hover transition-colors focus-visible:-outline-offset-[3px]`;
  if (to) return <Link to={to} className={linkClass}>{content}</Link>;
  if (onOpen) return <button type="button" onClick={onOpen} className={linkClass}>{content}</button>;
  return <div className={className}>{content}</div>;
};
