import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { inputClass } from "./AuthCard";

interface PassphraseInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  disabled?: boolean;
}

export const PassphraseInput: React.FC<PassphraseInputProps> = ({
  value, onChange, placeholder, autoFocus, disabled,
}) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${inputClass} pr-12`}
        autoFocus={autoFocus}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? "Hide passphrase" : "Show passphrase"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-1"
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
};
