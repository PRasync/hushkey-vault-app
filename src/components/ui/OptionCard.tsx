import React from "react";
import { Check } from "lucide-react";

interface OptionCardProps {
  icon: React.ReactNode;
  title: string;
  note?: string;
  badge?: React.ReactNode;
  checked: boolean;
  onClick: () => void;
}

/** A choice that needs a sentence to explain it, one per line. */
export const OptionCard: React.FC<OptionCardProps> = ({
  icon, title, note, badge, checked, onClick,
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={checked}
    onClick={onClick}
    className="hk-opt hk-lit"
  >
    <span className={`shrink-0 ${checked ? "text-acc" : "text-dim"}`} aria-hidden="true">
      {checked ? <Check size={20} /> : icon}
    </span>
    <span className="flex-1 min-w-0">
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-body-strong text-ink">
        {title}
        {badge}
      </span>
      {note && <span className="block text-label text-dim">{note}</span>}
    </span>
  </button>
);
