import React from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary: "bg-primary-600 hover:bg-primary-700 text-white",
  secondary: "bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white",
  /** For the last step before something is gone */
  danger: "bg-red-600 hover:bg-red-700 text-white",
  /** Leads to something dangerous, and does nothing by itself */
  dangerOutline: "border border-red-500/40 text-red-300 hover:bg-red-950/60",
  ghost: "text-gray-300 hover:text-white hover:bg-gray-800",
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  /** Shows that it works, and stops a second press */
  busy?: boolean;
  /** For the pages outside the vault */
  large?: boolean;
}

/** Every button with a text. `tap` makes it easy to hit with a thumb. */
export const Button: React.FC<ButtonProps> = ({
  variant = "secondary", busy = false, large = false, disabled, className = "", children, ...props
}) => (
  <button
    type="button"
    disabled={disabled || busy}
    className={`tap ${large ? "h-10" : "h-9"} px-4 inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    {...props}
  >
    {busy && <Loader2 size={16} className="animate-spin" />}
    {children}
  </button>
);
