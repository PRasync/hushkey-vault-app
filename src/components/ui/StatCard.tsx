import React from "react";

interface StatCardProps {
  value: React.ReactNode;
  label: string;
  note?: string;
  hot?: boolean;
  onClick: () => void;
}

/** One fact with its name. It opens the page behind it. */
export const StatCard: React.FC<StatCardProps> = ({ value, label, note, hot, onClick }) => (
  <button type="button" onClick={onClick} className="hk-stat hk-lit">
    <b className={hot ? "!text-fix" : undefined}>{value}</b>
    <span>{label}</span>
    {note && <span className="mt-0.5 text-label text-dim">{note}</span>}
  </button>
);
