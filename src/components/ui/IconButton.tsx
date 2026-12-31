import React from "react";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** What the button does. Read out by screen readers, and shown on hover. */
  label: string;
  /** For the lock button, which must be found at once */
  raised?: boolean;
  /** Shows that something new waits behind it */
  dot?: boolean;
}

/** A button with only an icon. `tap` makes it easy to hit with a thumb. */
export const IconButton: React.FC<IconButtonProps> = ({
  label, raised = false, dot = false, className = "", children, ...props
}) => (
  <button
    type="button"
    aria-label={dot ? `${label}, new` : label}
    title={label}
    className={`tap inline-flex items-center justify-center shrink-0 w-9 h-9 rounded-control transition-[background,color,transform] duration-200 active:scale-[0.86] disabled:opacity-50 disabled:cursor-not-allowed ${
      raised ? "hk-ib-raised" : "text-dim hover:text-ink hover:bg-hover"
    } ${className}`}
    {...props}
  >
    {children}
    {dot && (
      <i
        aria-hidden="true"
        className="absolute top-[7px] right-2 w-2 h-2 rounded-full bg-lamp shadow-[0_0_0_2px_var(--panel)]"
      />
    )}
  </button>
);
