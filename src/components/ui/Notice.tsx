import React from "react";
import { Button } from "./Button";

/** A problem with the thing on this page, and the way to fix it. */
export const Notice: React.FC<{
  action?: string;
  onAction?: () => void;
  className?: string;
  children: React.ReactNode;
}> = ({ action, onAction, className = "", children }) => (
  <div className={`hk-note ${className}`} role="status">
    <span>{children}</span>
    {action && onAction && (
      <Button variant="primary" onClick={onAction}>
        {action}
      </Button>
    )}
  </div>
);
