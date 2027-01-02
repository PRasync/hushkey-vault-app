import React from "react";
import { SoundService } from "../../services/soundService";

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
    onClick={() => {
      SoundService.play(!checked ? "toggle-on" : "toggle-off");
      onChange(!checked);
    }}
    className="tap hk-switch disabled:opacity-50 disabled:cursor-not-allowed"
  >
    <span />
  </button>
);
