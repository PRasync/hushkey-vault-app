import React from "react";
import { SoundService } from "../../services/soundService";

interface Tab<T> {
  value: T;
  label: string;
  icon?: React.ElementType;
}

/** A few views of the same thing. One of them is on. */
export function Tabs<T extends string>({ label, tabs, value, onChange, full }: {
  /** Read out by screen readers */
  label: string;
  tabs: Tab<NoInfer<T>>[];
  value: T;
  onChange: (value: NoInfer<T>) => void;
  /** Over the whole width */
  full?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`${full ? "flex" : "inline-flex"} max-w-full h-[var(--size-control)] gap-1 p-[3px] rounded-control bg-well shadow-well`}
    >
      {tabs.map(({ value: tab, label: text, icon: Icon }) => (
        <button
          key={tab}
          type="button"
          aria-pressed={tab === value}
          onClick={() => {
            if (tab !== value) SoundService.play("select");
            onChange(tab);
          }}
          className={`tap h-[34px] px-3 inline-flex items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] text-button whitespace-nowrap transition-colors ${full ? "flex-1" : ""} ${
            tab === value ? "hk-seg-on" : "text-dim hover:text-ink"
          }`}
        >
          {Icon && <Icon size={16} />} {text}
        </button>
      ))}
    </div>
  );
}
