import React from "react";

/** One word of state beside a name. */
export const Tag: React.FC<{
  tone?: "quiet" | "fix" | "ok";
  className?: string;
  children: React.ReactNode;
}> = ({ tone = "quiet", className = "", children }) => (
  <span className={`hk-tag ${tone === "fix" ? "hk-tag-fix" : tone === "ok" ? "hk-tag-ok" : ""} ${className}`}>
    {children}
  </span>
);
