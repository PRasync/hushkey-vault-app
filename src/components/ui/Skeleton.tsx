import React from "react";
import { cardClass } from "./styles";

const WIDTHS = ["w-40", "w-56", "w-32", "w-48"];

/**
 * Placeholder rows while a page loads. They take the same space in the same
 * place, so that nothing jumps when a page loads in two steps.
 */
export const Skeleton: React.FC<{
  rows?: number;
  /** For a page that has no title yet */
  title?: boolean;
}> = ({ rows = 6, title }) => (
  <div role="status" aria-label="Loading">
    <div aria-hidden="true">
      {title && <span className="skeleton mb-5 h-7 w-36" />}
      <div className={`${cardClass} divide-y divide-divider overflow-hidden`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="px-[17px] py-3 flex items-center gap-[13px]">
            <span className="skeleton w-[34px] h-[34px] rounded-control shrink-0" />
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
