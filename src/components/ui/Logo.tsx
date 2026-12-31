import React from "react";

/**
 * The HushKey mark: harbour navy by day, lamp gold by night.
 * Decorative: say the name in text next to it.
 */
export const Logo: React.FC<{ className?: string }> = ({ className = "h-[22px]" }) => (
  <svg
    viewBox="55 0 405 500"
    aria-hidden="true"
    className={`shrink-0 w-auto fill-current text-harbour [[data-theme=dark]_&]:text-lamplight ${className}`}
  >
    <path d="M237 12 442 135V362L318 437V262H203V325L165 308V142L110 172V315L242 393V335L225 316H278V488L72 362V135L203 57V228H318V158L352 182V352L410 320V182L273 92V140L290 180H237Z" />
  </svg>
);
