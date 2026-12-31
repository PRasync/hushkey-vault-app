import React from "react";

const LABELS = ["Not set", "Weak", "Fair", "Strong"] as const;
const CLASSES = ["", "hk-meter-1", "hk-meter-2", "hk-meter-3"] as const;

/** How strong a password is, in three steps. */
export const StrengthMeter: React.FC<{ level: 0 | 1 | 2 | 3; className?: string }> = ({ level, className = "" }) => (
  <span className={`hk-meter ${CLASSES[level]} ${className}`} role="img" aria-label={LABELS[level]}>
    <i />
    <i />
    <i />
  </span>
);
