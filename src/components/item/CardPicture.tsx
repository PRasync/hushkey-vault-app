import React from "react";
import { CreditCard } from "lucide-react";
import { spaced, type ItemData } from "./fields";

export const CARD_BRANDS = ["visa", "mastercard", "amex", "rupay"] as const;
const BRAND_NAMES: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", rupay: "RuPay" };
export const brandName = (brand?: string) => (brand ? BRAND_NAMES[brand] : undefined);

/** The logo of a card company */
export const CardBrand: React.FC<{ brand?: string }> = ({ brand }) => {
  const box = "inline-flex items-center justify-center h-7 min-w-[2.75rem] px-1.5 rounded text-xs font-bold";
  switch (brand) {
    case "visa":
      return <span className={`${box} bg-white text-[#1A1F71] italic`}>VISA</span>;
    case "mastercard":
      return (
        <svg viewBox="0 0 36 24" className="h-7" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#EB001B" />
          <circle cx="24" cy="12" r="10" fill="#F79E1B" />
          <path d="M18 20a10 10 0 0 0 0-16 10 10 0 0 0 0 16Z" fill="#FF5F00" />
        </svg>
      );
    case "amex":
      return <span className={`${box} bg-[#006FCF] text-white`}>AMEX</span>;
    case "rupay":
      return <span className={`${box} bg-white`}><span className="text-[#B4500B]">Ru</span><span className="text-[#0C3D82]">Pay</span></span>;
    default:
      return <CreditCard size={24} className="text-white/80" aria-hidden="true" />;
  }
};

/** The card as it looks in the wallet. Only the last digits, unless `full`. */
export const CardPicture = React.forwardRef<HTMLDivElement, { name?: string; data: ItemData; full?: boolean }>(
  ({ name, data, full }, ref) => {
    const number = String(data.number ?? "").replace(/\s/g, "");
    return (
      <div
        ref={ref}
        className="hk-lit w-full max-w-sm aspect-[1.6] p-5 rounded-wallet bg-gradient-to-br from-harbour-light to-harbour text-white shadow-card flex flex-col justify-between"
      >
        <div className="flex items-start justify-between gap-4">
          <span className="font-bold break-words min-w-0">{name || "Card"}</span>
          <CardBrand brand={data.provider} />
        </div>
        <p className="text-lg sm:text-lg font-mono whitespace-nowrap">
          {full ? spaced(number) : number.length > 4 ? `•••• •••• •••• ${number.slice(-4)}` : "•••• •••• •••• ••••"}
        </p>
        <div className="flex items-end justify-between gap-4">
          <span className="truncate">{data.holderName}</span>
          <span className="tabular-nums">{data.expiry}</span>
        </div>
      </div>
    );
  }
);
CardPicture.displayName = "CardPicture";
