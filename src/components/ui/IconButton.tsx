import React from "react";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** What the button does. Read out by screen readers, and shown on hover. */
  label: string;
}

/** A button with only an icon. `tap` makes it easy to hit with a thumb. */
export const IconButton: React.FC<IconButtonProps> = ({
  label, className = "", children, ...props
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`tap inline-flex items-center justify-center shrink-0 rounded-lg p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-50 ${className}`}
    {...props}
  >
    {children}
  </button>
);
