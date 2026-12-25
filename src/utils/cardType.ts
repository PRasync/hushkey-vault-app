import type { CardData } from "../../types";

const between = (number: string, digits: number, from: number, to: number) => {
  const start = Number(number.slice(0, digits));
  return number.length >= digits && start >= from && start <= to;
};

/** The first digits say which kind of card it is. Nothing is sent anywhere. */
export function detectCardType(number: string): CardData["provider"] | undefined {
  if (/^3[47]/.test(number)) return "amex";
  if (/^(508|353|356|60|65|81|82)/.test(number)) return "rupay";
  if (number.startsWith("4")) return "visa";
  if (between(number, 2, 51, 55) || between(number, 4, 2221, 2720)) return "mastercard";
  return undefined;
}
