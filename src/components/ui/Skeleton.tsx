import React from "react";

/** Read out by screen readers. The shapes themselves say nothing. */
const Loading: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => (
  <div role="status" aria-label="Loading" className={className}>
    <div aria-hidden="true">{children}</div>
  </div>
);

const Bar: React.FC<{ className: string }> = ({ className }) => <span className={`skeleton ${className}`} />;

const WIDTHS = ["w-32", "w-44", "w-28", "w-36", "w-40", "w-24"];

const Rows: React.FC<{ rows: number }> = ({ rows }) => (
  <div className="bg-gray-900 border border-gray-800 rounded-2xl divide-y divide-gray-800">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="px-4 py-3 flex items-center gap-3">
        <Bar className="w-9 h-9 rounded-full shrink-0" />
        <div className="space-y-2">
          <Bar className={`h-3.5 ${WIDTHS[i % WIDTHS.length]}`} />
          <Bar className="h-3 w-24" />
        </div>
      </div>
    ))}
  </div>
);

/** For a list with an icon and two lines in each row */
export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => <Loading><Rows rows={rows} /></Loading>;

/** For cards next to each other. `className` holds the columns. */
export const CardsSkeleton: React.FC<{ cards?: number; className: string; height?: string }> = ({
  cards = 3, className, height = "h-[5.5rem]",
}) => (
  <Loading>
    <div className={className}>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className={`p-4 flex items-start gap-4 bg-gray-900 border border-gray-800 rounded-2xl ${height}`}>
          <Bar className="w-11 h-11 rounded-xl shrink-0" />
          <div className="flex-1 pt-1 space-y-2">
            <Bar className={`h-3.5 max-w-full ${WIDTHS[i % WIDTHS.length]}`} />
            <Bar className="h-3 w-20" />
          </div>
        </div>
      ))}
    </div>
  </Loading>
);

/** The item page: values on the left, details on the right */
export const ItemSkeleton: React.FC = () => (
  <Loading className="max-w-5xl mx-auto">
    <div className="mb-3 h-9 flex items-center justify-between">
      <Bar className="h-4 w-16" />
      <Bar className="h-8 w-20 rounded-lg" />
    </div>
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <div className="lg:col-span-2 p-5 md:p-6 bg-gray-900 border border-gray-800 rounded-2xl">
        <div className="mb-6 flex items-center gap-4">
          <Bar className="w-12 h-12 rounded-xl" />
          <div className="space-y-2"><Bar className="h-5 w-40" /><Bar className="h-3 w-24" /></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-6">
          {WIDTHS.slice(0, 4).map((width) => (
            <div key={width} className="space-y-2"><Bar className="h-3 w-20" /><Bar className={`h-4 ${width}`} /></div>
          ))}
        </div>
      </div>
      <div className="p-5 space-y-4 bg-gray-900 border border-gray-800 rounded-2xl">
        {WIDTHS.slice(0, 3).map((width) => <Bar key={width} className={`h-4 ${width}`} />)}
      </div>
    </div>
  </Loading>
);

/** While the code of a page is on its way. The menu is there already. */
export const PageSkeleton: React.FC = () => (
  <Loading className="max-w-5xl mx-auto">
    <Bar className="mb-5 h-6 w-36" />
    <Rows rows={6} />
  </Loading>
);
