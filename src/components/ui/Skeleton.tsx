import React from "react";
import { cardClass } from "./styles";

const WIDTHS = ["w-32", "w-44", "w-28", "w-36", "w-40", "w-24"];

/**
 * Grey shapes while something loads. The whole app uses this one, in the same
 * place, so that nothing jumps when a page loads in two steps.
 */
export const Skeleton: React.FC<{
  rows?: number;
  /** For a page that has no title yet */
  title?: boolean;
}> = ({ rows = 6, title }) => (
  <div role="status" aria-label="Loading">
    <div aria-hidden="true">
      {title && <span className="skeleton mb-5 h-6 w-36" />}
      <div className={`${cardClass} divide-y divide-gray-800`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="px-4 py-3 flex items-center gap-3">
            <span className="skeleton w-9 h-9 rounded-full shrink-0" />
            <span className="space-y-2">
              <span className={`skeleton h-3.5 ${WIDTHS[i % WIDTHS.length]}`} />
              <span className="skeleton h-3 w-24" />
            </span>
          </div>
        ))}
      </div>
    </div>
  </div>
);
