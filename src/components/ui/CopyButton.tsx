import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useData } from "../../../App";
import { SoundService } from "../../services/soundService";
import { copySecret, useClipboard } from "../../stores/clipboard";

const chipText = (name: string) => {
  const what = name.split(" of ")[0];
  if (/username/i.test(what)) return "Username";
  if (/password/i.test(what)) return "Password";
  if (/number/i.test(what)) return "Number";
  if (/key/i.test(what)) return "Key";
  if (/code/i.test(what)) return "Code";
  return "Copy";
};

/** Copies one value from a row and answers on the spot. Feedback shows when the clipboard clears. */
export const CopyButton: React.FC<{
  /** Unique in the app, for example the item and the field */
  id: string;
  /** What is copied: "password" */
  name: string;
  value?: string;
  className?: string;
  children?: React.ReactNode;
}> = ({ id, name, value, className = "", children }) => {
  const { settings } = useData();
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!value) return null;
  const label = `Copy ${name}`;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async (event) => {
        event.stopPropagation();
        await copySecret(id, value, settings.clipboardClearSeconds);
        if (useClipboard.getState().copiedId !== id) return;
        SoundService.play("copy");
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1300);
      }}
      className={`tap hk-chip ${done ? "hk-chip-done" : ""} inline-flex items-center justify-center gap-1.5 h-[var(--size-control-small)] pl-2.5 pr-3 rounded-control text-label font-semibold whitespace-nowrap shrink-0 ${className}`}
    >
      {done ? (
        <Check size={14} className="shrink-0" />
      ) : (
        <Copy size={14} className="shrink-0 text-acc" />
      )}
      <span>{done ? "Copied" : (children ?? chipText(name))}</span>
    </button>
  );
};
