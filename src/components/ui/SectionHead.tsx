import React from "react";

/** Names a group of cards, with one quiet action at the right end. */
export const SectionHead: React.FC<{
  title: string;
  action?: string;
  onAction?: () => void;
  className?: string;
}> = ({ title, action, onAction, className = "" }) => (
  <div className={`hk-head ${className}`}>
    <h2>{title}</h2>
    {action && onAction && (
      <button type="button" onClick={onAction} className="tap">
        {action}
      </button>
    )}
  </div>
);
