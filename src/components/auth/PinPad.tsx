import React, { useEffect } from "react";
import { Delete, Loader2 } from "lucide-react";
import { SoundService } from "../../services/soundService";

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

const keepFocus = (event: React.MouseEvent) => event.preventDefault();

export const PinPad: React.FC<PinPadProps> = ({
  pin, onChange, onComplete, busy = false, error = false, extra,
}) => {
  const add = (digit: string) => {
    if (busy || pin.length >= PIN_LENGTH) return;
    SoundService.play("press");
    const next = pin + digit;
    onChange(next);
    // Let the last dot show first
    if (next.length === PIN_LENGTH) setTimeout(() => onComplete(next), 100);
  };
  const remove = () => {
    if (!busy && pin.length > 0) {
      SoundService.play("deselect");
      onChange(pin.slice(0, -1));
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      // By position too: a number pad without Num Lock sends arrows, and French
      // keyboards send "&" for 1
      const digit = /^\d$/.test(event.key)
        ? event.key
        : event.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1];
      if (digit) add(digit);
      else if (event.key === "Backspace") remove();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <div
        className={`hk-dots ${error ? "animate-shake" : ""}`}
        role="img"
        aria-label={`${pin.length} of ${PIN_LENGTH} digits`}
      >
        {busy ? (
          <Loader2 size={20} className="animate-spin text-acc" />
        ) : (
          Array.from({ length: PIN_LENGTH }, (_, i) => (
            <i
              key={i}
              className={error ? "err" : i < pin.length ? "f" : undefined}
            />
          ))
        )}
      </div>
      <div className="hk-keys" onMouseDown={keepFocus}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" onClick={() => add(digit)} disabled={busy}>
            {digit}
          </button>
        ))}
        {extra || <div />}
        <button type="button" onClick={() => add("0")} disabled={busy}>
          0
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          aria-label="Delete last digit"
          className="bare"
        >
          <Delete size={22} className="mx-auto" />
        </button>
      </div>
    </div>
  );
};
