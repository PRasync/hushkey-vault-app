import React, { useState } from "react";
import { Check, Globe, Loader2, Shield } from "lucide-react";
import { Button } from "../ui/Button";
import { Dialog, DialogHeader } from "../ui/Dialog";

export type ScanType = "passwords" | "breaches";

const SCANS = [
  { id: "passwords", icon: Shield, label: "Weak and reused passwords", text: "" },
  { id: "breaches", icon: Globe, label: "Leaked passwords", text: "Asks Have I Been Pwned, without sending your passwords." },
] as const;

export const ScanDialog: React.FC<{
  onClose: () => void;
  onScan: (types: ScanType[]) => void;
}> = ({ onClose, onScan }) => {
  const [chosen, setChosen] = useState<ScanType[]>(["passwords", "breaches"]);
  const toggle = (id: ScanType) =>
    setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);

  return (
    <Dialog label="Scan your vault" onClose={onClose}>
      <DialogHeader title="Scan your vault" onClose={onClose} />
      <div className="p-5 space-y-3">
        {SCANS.map(({ id, icon: Icon, label, text }) => {
          const on = chosen.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(id)}
              className={`w-full flex items-center gap-3 p-3.5 rounded-control border text-left transition-colors ${
                on ? "bg-soft border-acc" : "bg-well border-divider hover:bg-hover"
              }`}
            >
              <Icon size={20} className={on ? "text-acc" : "text-dim"} />
              <span className="flex-1">
                <span className="block text-body-strong text-ink">{label}</span>
                {text && <span className="block text-label text-dim">{text}</span>}
              </span>
              <Check size={18} className={on ? "text-acc" : "invisible"} />
            </button>
          );
        })}
        <Button variant="primary" className="w-full" onClick={() => onScan(chosen)} disabled={chosen.length === 0}>
          Start scan
        </Button>
      </div>
    </Dialog>
  );
};

/** Percent is null while the end is not known */
export const ScanProgress: React.FC<{ percent: number | null }> = ({ percent }) => (
  <Dialog label="Scanning" className="max-w-xs p-8 items-center text-center gap-4">
    <Loader2 size={40} className="animate-spin text-acc" />
    <p className="text-window-title text-ink" role="status">
      {percent === null ? "Checking your passwords" : "Looking for leaked passwords"}
    </p>
    {percent !== null && (
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-full h-2 rounded-full bg-line overflow-hidden"
      >
        <div className="h-full bg-acc transition-[width]" style={{ width: `${percent}%` }} />
      </div>
    )}
  </Dialog>
);
