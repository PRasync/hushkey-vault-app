import React from "react";

interface ScoreCardProps {
  score: number | null;
  title: string;
  counts?: [label: string, value: number | string, hot?: boolean][];
}

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The Guardian score, over the painting. 80 and up is ok, below is fix. */
export const ScoreCard: React.FC<ScoreCardProps> = ({ score, title, counts = [] }) => {
  const value = score ?? 0;
  const ok = score !== null && score >= 80;
  return (
    <div className="hk-score hk-lit">
      <div className="hk-dial">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx={60} cy={60} r={RADIUS} style={{ stroke: "var(--line)" }} />
          {score !== null && (
            <circle
              cx={60}
              cy={60}
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - value / 100)}
              style={{ stroke: ok ? "var(--ok)" : "var(--fix)" }}
            />
          )}
        </svg>
        <div>
          <b>{score === null ? "–" : score}</b>
          <small>of 100</small>
        </div>
      </div>
      <div className="hk-counts">
        <p>{title}</p>
        {counts.map(([label, count, hot]) => (
          <div key={label} className={hot && Number(count) > 0 ? "hk-count-hot" : undefined}>
            <b>{count}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
