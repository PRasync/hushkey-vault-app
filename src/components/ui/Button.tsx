import React from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary: "hk-btn-primary",
  secondary: "hk-btn-quiet",
  quiet: "hk-btn-quiet",
  /** For the last step before something is gone */
  danger: "hk-btn-danger",
  /** Leads to something dangerous, and does nothing by itself */
  dangerOutline: "hk-btn-danger",
  ghost: "text-ink hover:bg-hover",
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  /** Shows that it works, and stops a second press */
  busy?: boolean;
  /** For the pages outside the vault, or windows */
  large?: boolean;
  size?: "small" | "large";
  icon?: React.ElementType;
}

/** Every button with a text. `tap` makes it easy to hit with a thumb. */
export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  busy = false,
  large = false,
  size,
  icon: Icon,
  disabled,
  className = "",
  children,
  ...props
}) => {
  const sizeClass =
    large || size === "large"
      ? "min-h-[var(--size-control-large)] px-[18px] text-body-strong"
      : size === "small"
        ? "min-h-[36px] px-3.5 text-button"
        : "min-h-[var(--size-control)] px-[17px] text-button";

  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`tap hk-btn ${sizeClass} inline-flex items-center justify-center gap-[7px] rounded-control whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={17} /> : null}
      {children}
    </button>
  );
};
