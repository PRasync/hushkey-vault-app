import React from "react";
import { cardClass } from "./styles";

/** A card of fields with the label inside each one. */
export const FieldGroup: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = "", children }) => (
  <div className={`${cardClass} hk-fields ${className}`}>{children}</div>
);

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  half?: boolean;
  /** Removes the top border when a half-width pair sits at the top of the group */
  top?: boolean;
  bad?: boolean;
  mono?: boolean;
  multiline?: boolean;
  rows?: number;
  action?: React.ReactNode;
  error?: string;
}

/** One field inside a FieldGroup, with the label inside. */
export const Field: React.FC<FieldProps> = ({
  label, half, top, bad, mono, multiline, rows = 3, action, error, className = "", id, ...props
}) => {
  const inputClasses = `focus-visible:!shadow-none ${mono ? "font-mono text-secret" : ""} ${action ? "pr-20" : ""} ${className}`;
  return (
    <label
      htmlFor={id}
      className={`hk-field ${half ? "hk-field-half" : ""} ${top ? "hk-field-top" : ""} ${bad || error ? "hk-field-bad" : ""}`}
    >
      <span>{label}</span>
      {multiline ? (
        <textarea
          id={id}
          rows={rows}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!(bad || error) || undefined}
          className={inputClasses}
          {...(props as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <input
          id={id}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!(bad || error) || undefined}
          className={inputClasses}
          {...props}
        />
      )}
      {action && <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">{action}</div>}
      {error && (
        <p id={id ? `${id}-error` : undefined} className="mt-1 text-label text-fix" role="alert">
          {error}
        </p>
      )}
    </label>
  );
};

/** Big and bare field at the top of an item form. */
export const NameField: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className = "", ...props }) => (
  <div className="hk-name">
    <input
      aria-label="Name"
      placeholder="Name it"
      autoComplete="off"
      className={`focus-visible:!shadow-none ${className}`}
      {...props}
    />
  </div>
);
