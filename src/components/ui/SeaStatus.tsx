import React from "react";
import { Waves } from "lucide-react";

/** The health of all passwords in one line. Rough means passwords to fix. Calm means none. */
export const SeaStatus: React.FC<{
  fixes?: number;
  note?: string;
  onClick?: () => void;
}> = ({ fixes = 0, note, onClick }) => {
  const content = (
    <>
      <Waves size={16} className="shrink-0" />
      <span>
        <b>{fixes > 0 ? "Rough sea" : "Calm sea"}</b>{" "}
        {note ?? (fixes > 0 ? `${fixes} ${fixes === 1 ? "password" : "passwords"} to fix` : "All passwords are good")}
      </span>
    </>
  );

  const classes = `hk-sea hk-lit ${fixes > 0 ? "hk-sea-rough" : "hk-sea-ok"}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${classes} hover:brightness-110 transition-[filter]`}>
        {content}
      </button>
    );
  }
  return <span className={classes}>{content}</span>;
};
