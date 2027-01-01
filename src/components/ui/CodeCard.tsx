import React, { useEffect, useRef, useState } from "react";

const DOTS = ["245", "1", "12", "14", "145", "15", "124", "1245", "125", "24"];
const ORD = [1, 4, 2, 5, 3, 6];

/** Real braille digits to hide codes from a passing glance. */
export const Braille: React.FC<{ code: string }> = ({ code }) => {
  const digits = [...String(code).replace(/\D/g, "")];
  return (
    <span className="hk-brl" aria-hidden="true">
      {digits.map((d, n) => {
        const pattern = DOTS[Number(d)] ?? "";
        return (
          <i key={n} style={{ "--k": n } as React.CSSProperties}>
            {ORD.map((p) => (
              <u key={p} className={pattern.includes(String(p)) ? "on" : undefined} />
            ))}
          </i>
        );
      })}
    </span>
  );
};

/** Ring showing how much of the 30-second window is left. */
export const TimeRing: React.FC<{ left?: number; className?: string }> = ({ left = 1, className = "" }) => (
  <svg className={`hk-ring ${className}`} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx={12} cy={12} r={9} />
    <circle
      cx={12}
      cy={12}
      r={9}
      pathLength={1}
      strokeDasharray="1 1"
      strokeDashoffset={1 - Math.max(0, Math.min(1, left))}
    />
  </svg>
);

interface CodeCardProps {
  name: string;
  code: string;
  tile: React.ReactNode;
  /** 0 to 1 remaining in the 30s window */
  left?: number;
  onCopy: (code: string) => void | Promise<void>;
  hint?: string;
}

/** A two-factor code, shown as braille until a person points or focuses. */
export const CodeCard: React.FC<CodeCardProps> = ({
  name,
  code,
  tile,
  left = 1,
  onCopy,
  hint = "Click to copy",
}) => {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick = async () => {
    await onCopy(code);
    setDone(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 1500);
  };

  const formatted = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;

  return (
    <button
      type="button"
      className={`hk-code hk-lit ${done ? "hk-code-done" : ""}`}
      aria-label={`Copy the code of ${name}`}
      onClick={handleClick}
    >
      <span className="a">
        {tile}
        <span className="truncate">{name}</span>
        <TimeRing left={left} />
      </span>
      <span className="hk-bx">
        <Braille code={code} />
        <b>{formatted}</b>
      </span>
      <small>{done ? "Copied" : hint}</small>
    </button>
  );
};
