import React from "react";
import { Check, Copy } from "lucide-react";
import { useData } from "../../../App";
import { copySecret, useClipboard } from "../../stores/clipboard";
import { IconButton } from "./IconButton";

const RING = 2 * Math.PI * 14;

/** Copies a value, then shows how long it stays on the clipboard */
export const CopyButton: React.FC<{
  /** Unique in the app, for example the item and the field */
  id: string;
  /** What is copied: "password" */
  name: string;
  value?: string;
  className?: string;
}> = ({ id, name, value, className }) => {
  const { settings } = useData();
  const { copiedId, secondsLeft, clearAfter } = useClipboard();
  if (!value) return null;

  return (
    <IconButton
      label={`Copy ${name}`}
      className={`w-9 h-9 ${className ?? ""}`}
      onClick={(event) => {
        event.stopPropagation();
        void copySecret(id, value, settings.clipboardClearSeconds);
      }}
    >
      {copiedId !== id ? (
        <Copy size={18} />
      ) : !clearAfter ? (
        <Check size={18} className="text-green-400" />
      ) : (
        <span className="relative w-7 h-7 flex items-center justify-center" aria-hidden="true">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="14" fill="none" strokeWidth="2" className="stroke-gray-700" />
            <circle
              cx="16" cy="16" r="14" fill="none" strokeWidth="2" strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - secondsLeft / clearAfter)}
              className="stroke-green-500 transition-[stroke-dashoffset] duration-1000 ease-linear"
            />
          </svg>
          <span className="relative text-[11px] font-bold text-green-400 tabular-nums">{secondsLeft}</span>
        </span>
      )}
    </IconButton>
  );
};
