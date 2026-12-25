import React from "react";

interface BackupOptionProps {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  selected: boolean;
  onSelect: (id: string) => void;
  recommended?: boolean;
  warning?: boolean;
}

const BackupOptionCard: React.FC<BackupOptionProps> = ({
  id, title, description, icon, selected, onSelect, recommended, warning,
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={() => onSelect(id)}
    className={`w-full flex items-start gap-4 p-4 rounded-xl border text-left transition-colors ${
      selected ? "bg-primary-900/30 border-primary-500" : "bg-gray-800 border-gray-700 hover:border-gray-500"
    }`}
  >
    <span className={`mt-0.5 ${selected ? "text-primary-300" : "text-gray-300"}`}>{icon}</span>
    <span className="flex-1">
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-bold text-white">
        {title}
        {recommended && <span className="text-sm font-medium text-primary-300">Best choice</span>}
        {warning && <span className="text-sm font-medium text-amber-300">Not protected</span>}
      </span>
      <span className="block mt-1 text-sm text-gray-300">{description}</span>
    </span>
    <span
      className={`mt-1 w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center ${selected ? "border-primary-400" : "border-gray-500"}`}
      aria-hidden="true"
    >
      {selected && <span className="w-2.5 h-2.5 rounded-full bg-primary-400" />}
    </span>
  </button>
);

export default BackupOptionCard;
