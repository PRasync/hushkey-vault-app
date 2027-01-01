import React from "react";

interface WalletCardProps {
  name: string;
  icon: React.ReactNode;
  watermark?: React.ReactNode;
  color: string;
  tag?: string;
  /** Main line on the card front (e.g. masked card number showing only last 4 digits, or host/summary) */
  big?: string;
  foot?: string;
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
      <span className="shrink-0 flex items-center">{icon}</span>
      <span className="truncate">{name}</span>
      {tag && <em>{tag}</em>}
    </div>
    {chip && <div className="hk-gold" aria-hidden="true" />}
    {big && <div className="big">{big}</div>}
    {foot && <div className="ft">{foot}</div>}
  </button>
);
