import React from "react";

/** Nothing here yet, said calmly. */
export const EmptyState: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div className="hk-empty">
    <i className="hk-empty-view" aria-hidden="true" />
    <b>{title}</b>
    {children && <p className="mt-1 text-body text-dim">{children}</p>}
  </div>
);
