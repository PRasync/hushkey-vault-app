import React from "react";

interface TileProps {
  icon?: React.ReactNode;
  letter?: string;
  color?: string;
  size?: "small" | "large";
  className?: string;
}

/**
 * The square that stands for an item, a vault, or a category.
 * 34px by default, 56px on the item page (`large`), 26px on a code card (`small`).
 */
export const Tile: React.FC<TileProps> = ({ icon, letter, color, size, className = "" }) => (
  <span
    aria-hidden="true"
    className={`hk-tile ${size === "large" ? "hk-tile-large" : size === "small" ? "hk-tile-small" : ""} ${
      letter ? "hk-tile-letter" : ""
    } ${className}`}
    style={color ? ({ "--c": color } as React.CSSProperties) : undefined}
  >
    {icon ?? letter}
  </span>
);
