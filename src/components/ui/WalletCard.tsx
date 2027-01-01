import React from "react";

interface WalletCardProps {
  name: string;
  icon: React.ReactNode;
  watermark?: React.ReactNode;
  color: string;
  tag?: string;
  /** Monospace line on the card front (only for masked last-4 numbers or SSH command) */
  big?: string;
  /** One or two non-secret summary lines anchored at the bottom of the card */
  foot?: React.ReactNode;
  chip?: boolean;
  onOpen?: () => void;
}

/** An item as a card you could hold. Only the last four digits ever show on the front. */
export const WalletCard: React.FC<WalletCardProps> = ({
  name,
  icon,
  watermark,
  color,
  tag,
  big,
  foot,
  chip,
  onOpen,
}) => (
  <button
    type="button"
    onClick={onOpen}
    className="hk-wallet"
    style={{ "--c": color } as React.CSSProperties}
  >
    {watermark && (
      <span className="wm" aria-hidden="true">
        {watermark}
      </span>
    )}
    <div className="hd">
      <span className="w-5 h-5 shrink-0 flex items-center justify-center rounded-[5px] overflow-hidden">
        {icon}
      </span>
      <span className="truncate">{name}</span>
      {tag && <em>{tag}</em>}
    </div>
    {chip && <div className="hk-gold" aria-hidden="true" />}
    {big && <div className="big truncate">{big}</div>}
    {foot && <div className="ft">{foot}</div>}
  </button>
);
