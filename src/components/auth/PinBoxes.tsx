import React, { useState } from "react";

interface PinBoxesProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  visible?: boolean;
  label?: string;
  disabled?: boolean;
  error?: boolean;
  autoFocus?: boolean;
}

/** One box per character for a PIN (lamp dots) or recovery code (letters). */
export const PinBoxes: React.FC<PinBoxesProps> = ({
  length = 6,
  value,
  onChange,
  visible = false,
  label = "PIN",
  disabled = false,
  error = false,
  autoFocus = false,
}) => {
  const [focused, setFocused] = useState(autoFocus);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    const next = visible ? raw.slice(0, length) : raw.replace(/\D/g, "").slice(0, length);
    onChange(next);
  };

  return (
    <div
      className={`hk-pin ${error ? "animate-shake" : ""}`}
      style={{ "--n": length } as React.CSSProperties}
    >
      {Array.from({ length }, (_, i) => {
        const isFilled = !visible && i < value.length;
        const isCursor = focused && !disabled && i === Math.min(value.length, length - 1);
        const cls = [
          isFilled && "f",
          isCursor && "c",
          error && "err",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <i key={i} aria-hidden="true" className={cls || undefined}>
            {visible ? value[i] : undefined}
          </i>
        );
      })}
      <input
        type={visible ? "text" : "password"}
        inputMode={visible ? "text" : "numeric"}
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={error || undefined}
        maxLength={length}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={handleChange}
      />
    </div>
  );
};
