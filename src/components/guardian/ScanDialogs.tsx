import React, { useState } from "react";
import { Check, Globe, Loader2, Shield, X } from "lucide-react";
import { Dialog } from "../ui/Dialog";
import { IconButton } from "../ui/IconButton";

export type ScanType = "passwords" | "breaches";

const SCANS = [
  { id: "passwords", icon: Shield, label: "Weak and reused passwords", text: "Checked on this device." },
  { id: "breaches", icon: Globe, label: "Leaked passwords", text: "Asks Have I Been Pwned. Your passwords are never sent." },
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
      <div className="pl-5 pr-3 py-3 border-b border-gray-800 flex justify-between items-center">
        <h2 className="text-lg font-bold text-white">Scan your vault</h2>
        <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
      </div>
      <div className="p-5 space-y-3">
        {SCANS.map(({ id, icon: Icon, label, text }) => {
          const on = chosen.includes(id);
          return (
            <button
              key={id}
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(id)}
              className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                on ? "bg-primary-900/30 border-primary-500" : "bg-gray-800 border-gray-700"
              }`}
            >
              <Icon size={20} className={on ? "text-primary-300" : "text-gray-400"} />
              <span className="flex-1">
                <span className="block font-medium text-white">{label}</span>
                <span className="block text-sm text-gray-400">{text}</span>
              </span>
              <Check size={18} className={on ? "text-primary-300" : "invisible"} />
            </button>
          );
        })}
        <button
          onClick={() => onScan(chosen)}
          disabled={chosen.length === 0}
          className="w-full py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
        >
          Start scan
        </button>
      </div>
    </Dialog>
  );
};

/** Percent is null while the end is not known */
export const ScanProgress: React.FC<{ percent: number | null }> = ({ percent }) => (
  <Dialog label="Scanning" className="max-w-xs p-8 items-center text-center gap-4">
    <Loader2 size={40} className="animate-spin text-primary-400" />
    <p className="text-lg font-bold text-white" role="status">
      {percent === null ? "Checking your passwords" : "Looking for leaked passwords"}
    </p>
    {percent !== null && (
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-full h-2 rounded-full bg-gray-800 overflow-hidden"
      >
        <div className="h-full bg-primary-500" style={{ width: `${percent}%` }} />
      </div>
    )}
  </Dialog>
);
