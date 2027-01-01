import React from "react";
import type { SkyId } from "../../hooks/useWorldSettings";

const SKIES: { id: SkyId; label: string; night: boolean }[] = [
  { id: "clear", label: "Clear day", night: false },
  { id: "gold", label: "Golden hour", night: false },
  { id: "moon", label: "Moonlight", night: true },
  { id: "storm", label: "Storm", night: true },
  { id: "aurora", label: "Northern lights", night: true },
];

export interface SkyPickerProps {
  value: SkyId;
  onChange: (sky: SkyId) => void;
  className?: string;
}

export const SkyPicker: React.FC<SkyPickerProps> = ({ value, onChange, className = "" }) => (
  <div role="radiogroup" aria-label="Sky" className={`hk-skies ${className}`}>
    {SKIES.map(({ id, label, night }) => (
      <button
        key={id}
        type="button"
        role="radio"
        aria-checked={value === id}
        onClick={() => onChange(id)}
      >
        <span className="hk-sky-thumb" data-sky={id} aria-hidden="true">
          <img
            src={night ? "/painting/sky-and-sea-night.webp" : "/painting/sky-and-sea-day.webp"}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
          <img
            src={night ? "/painting/island-night.webp" : "/painting/island-day.webp"}
            alt=""
            style={{ left: "42%", top: "10%", width: "62%", height: "66%" }}
            className="absolute object-contain"
          />
          {id === "gold" && (
            <span
              className="absolute inset-0"
              style={{
                background: "linear-gradient(#a06cc8d9, #ff9a56e6)",
                mixBlendMode: "color",
              }}
            />
          )}
          {id === "storm" && (
            <span
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(16, 24, 38, 0.72), rgba(38, 50, 68, 0.25) 60%, rgba(12, 18, 30, 0.45))",
              }}
            />
          )}
          {id === "aurora" && (
            <span
              className="absolute inset-0"
              style={{
                background: "radial-gradient(120% 60% at 30% 24%, #2bffa0b3, #6a3dff70 55%, transparent 85%)",
                mixBlendMode: "screen",
              }}
            />
          )}
        </span>
        <span className="block">{label}</span>
      </button>
    ))}
  </div>
);
