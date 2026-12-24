import React, { useEffect } from "react";
import { Delete, Loader2 } from "lucide-react";

const PIN_LENGTH = 6;

interface PinPadProps {
  pin: string;
  onChange: (pin: string) => void;
  /** Called with the last digit */
  onComplete: (pin: string) => void;
  busy?: boolean;
  error?: boolean;
  /** Bottom left button */
  extra?: React.ReactNode;
}

const keyClass =
  "w-16 h-16 rounded-full bg-gray-900/50 hover:bg-gray-800 border border-gray-800 text-2xl font-medium text-white transition-all active:scale-95 mx-auto disabled:opacity-50";

export const PinPad: React.FC<PinPadProps> = ({
  pin, onChange, onComplete, busy = false, error = false, extra,
}) => {
  const add = (digit: string) => {
    if (busy || pin.length >= PIN_LENGTH) return;
    const next = pin + digit;
    onChange(next);
    // Let the last dot show first
    if (next.length === PIN_LENGTH) setTimeout(() => onComplete(next), 100);
  };
  const remove = () => {
    if (!busy) onChange(pin.slice(0, -1));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) add(event.key);
      else if (event.key === "Backspace") remove();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col items-center gap-6 w-full">
      <div className={`flex gap-3 h-8 items-center ${error ? "animate-shake" : ""}`}>
        {busy ? (
          <Loader2 size={22} className="animate-spin text-primary-500" />
        ) : (
          Array.from({ length: PIN_LENGTH }, (_, i) => (
            <div
              key={i}
              className={`w-3 h-3 rounded-full transition-all duration-200 ${
                error ? "bg-red-500" : i < pin.length ? "bg-primary-500 scale-110" : "bg-gray-700"
              }`}
            />
          ))
        )}
      </div>
      <div className="grid grid-cols-3 gap-4 w-full px-4">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" onClick={() => add(digit)} disabled={busy} className={keyClass}>
            {digit}
          </button>
        ))}
        {extra || <div />}
        <button type="button" onClick={() => add("0")} disabled={busy} className={keyClass}>
          0
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          aria-label="Delete last digit"
          className="w-16 h-16 rounded-full text-gray-400 hover:text-white hover:bg-white/5 transition-all active:scale-95 mx-auto disabled:opacity-50"
        >
          <Delete size={22} className="mx-auto" />
        </button>
      </div>
    </div>
  );
};
