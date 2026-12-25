import React from "react";

export const Switch: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}> = ({ label, checked, onChange, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`tap w-12 h-6 p-1 rounded-full shrink-0 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
      checked ? "bg-primary-600" : "bg-gray-600"
    }`}
  >
    <span
      className={`block w-4 h-4 rounded-full bg-white transition-transform ${checked ? "translate-x-6" : ""}`}
    />
  </button>
);
