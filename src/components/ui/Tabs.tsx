import React from "react";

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
    <div role="group" aria-label={label} className={`${full ? "flex" : "inline-flex"} max-w-full gap-1 p-1 rounded-xl bg-gray-950 border border-gray-800`}>
      {tabs.map(({ value: tab, label: text, icon: Icon }) => (
        <button
          key={tab}
          type="button"
          aria-pressed={tab === value}
          onClick={() => onChange(tab)}
          className={`tap h-8 px-3 inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors ${full ? "flex-1" : ""} ${
            tab === value ? "bg-primary-600 text-white" : "text-gray-300 hover:text-white"
          }`}
        >
          {Icon && <Icon size={16} />} {text}
        </button>
      ))}
    </div>
  );
}
