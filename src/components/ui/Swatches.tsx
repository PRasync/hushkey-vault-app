import React from "react";
import { Check } from "lucide-react";

interface SwatchesProps {
  colors: readonly [name: string, value: string][];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  className?: string;
}

/** Picks a colour for a vault, a category, or the accent. */
export const Swatches: React.FC<SwatchesProps> = ({
  colors, value, onChange, label = "Colour", className = "",
}) => (
  <div className={`hk-swatches ${className}`} role="radiogroup" aria-label={label}>
    {colors.map(([name, color]) => {
      const chosen = value === color;
      return (
        <button
          key={name}
          type="button"
          role="radio"
          aria-label={name}
          aria-checked={chosen}
          title={name}
          style={{ "--k": color } as React.CSSProperties}
          onClick={() => onChange(color)}
          className="tap"
        >
          {chosen && <Check size={15} strokeWidth={2.6} />}
        </button>
      );
    })}
  </div>
);
