import React from "react";

interface QuickRowProps {
  tile?: React.ReactNode;
  number?: number | string;
  name: string;
  detail?: React.ReactNode;
  fix?: boolean;
  onOpen?: () => void;
  children?: React.ReactNode;
}

/** A row that gets something done: copy, fix, or open. */
export const QuickRow: React.FC<QuickRowProps> = ({
  tile, number, name, detail, fix = false, onOpen, children,
}) => {
  const left = (
    <>
      {tile ?? <span className="hk-num">{number}</span>}
      <span className="flex-1 min-w-0">
        <span className="block text-body-strong text-ink truncate">{name}</span>
        {detail && (
          <span className={`block text-label truncate ${fix ? "text-fix" : "text-dim"}`}>
            {detail}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className="hk-line">
      {onOpen ? (
        <button type="button" onClick={onOpen} className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-control focus-visible:-outline-offset-2">
          {left}
        </button>
      ) : (
        <div className="flex items-center gap-3 flex-1 min-w-0">{left}</div>
      )}
      {children}
    </div>
  );
};
