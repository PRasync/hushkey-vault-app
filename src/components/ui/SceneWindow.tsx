import React from "react";
import { X } from "lucide-react";
import { Button } from "./Button";
import { IconButton } from "./IconButton";

export type SceneObject = "boat" | "bottle" | "bottleSealed" | "buoy" | "lantern" | "ring";

/** One object floating on the water, matching the job of a small window. */
export const Illustration: React.FC<{ name: SceneObject; className?: string }> = ({ name, className = "" }) => {
  switch (name) {
    case "boat":
      return (
        <div className={`o o-boat ${className}`} aria-hidden="true">
          <svg viewBox="0 0 170 150">
            <path d="M86 10v98" stroke="#7a4a2a" strokeWidth="5" strokeLinecap="round" />
            <path d="M92 18c30 18 44 46 48 78H92Z" fill="#fff" />
            <path d="M92 18c30 18 44 46 48 78h-14C122 64 112 38 92 18Z" fill="#cfdff2" />
            <path d="M80 30C58 46 42 70 36 96h44Z" fill="#e2503f" />
            <path d="M80 30C66 46 56 70 53 96H36C42 70 58 46 80 30Z" fill="#b93a2c" />
            <path d="M86 10h20l-6 6 6 6H86Z" fill="#ffb547" />
            <path d="M14 106h142c-6 24-20 36-40 36H54c-20 0-34-12-40-36Z" fill="#2a5fc0" />
            <path d="M14 106h142l-3 9H17Z" fill="#fff" />
            <path d="M26 126c6 11 15 16 28 16h62c13 0 22-5 28-16Z" fill="#1c4390" />
          </svg>
        </div>
      );
    case "bottle":
      return (
        <div className={`o o-bottle ${className}`} aria-hidden="true">
          <svg viewBox="0 0 220 100">
            <defs>
              <linearGradient id="hk-bottle" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#eafff8" stopOpacity=".95" />
                <stop offset=".4" stopColor="#8fd8c8" stopOpacity=".62" />
                <stop offset="1" stopColor="#186a6c" stopOpacity=".9" />
              </linearGradient>
            </defs>
            <g transform="rotate(-9 110 50)">
              <rect x="44" y="33" width="82" height="34" rx="6" fill="#fbf0d6" />
              <path d="M52 41h34M52 48h26" stroke="#c9b58c" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="98" y="33" width="9" height="34" fill="#d5483a" />
              <path d="M44 61h82v0a6 6 0 0 1-6 6H50a6 6 0 0 1-6-6Z" fill="#d9c79c" />
              <path d="M34 20h96c12 0 16 13 30 14h22v32h-22c-14 1-18 14-30 14H34a16 16 0 0 1-16-16V36a16 16 0 0 1 16-16Z" fill="url(#hk-bottle)" stroke="#ffffffb3" strokeWidth="1.5" />
              <path d="M32 29q48-7 96 0" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".85" />
              <rect x="176" y="33" width="9" height="34" rx="3" fill="#cdeee6" />
              <g className="cork">
                <rect x="184" y="37" width="20" height="26" rx="5" fill="#b98350" />
                <path d="M188 44h12M188 54h9" stroke="#94643a" strokeWidth="2" strokeLinecap="round" />
              </g>
            </g>
          </svg>
        </div>
      );
    case "bottleSealed":
      return (
        <div className={`o o-bottle ${className}`} aria-hidden="true">
          <svg viewBox="0 0 220 100">
            <defs>
              <linearGradient id="hk-bottleSealed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#eafff8" stopOpacity=".95" />
                <stop offset=".4" stopColor="#8fd8c8" stopOpacity=".62" />
                <stop offset="1" stopColor="#186a6c" stopOpacity=".9" />
              </linearGradient>
            </defs>
            <g transform="rotate(-9 110 50)">
              <rect x="44" y="33" width="82" height="34" rx="6" fill="#fbf0d6" />
              <path d="M52 41h34M52 48h26" stroke="#c9b58c" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="98" y="33" width="9" height="34" fill="#d5483a" />
              <path d="M44 61h82v0a6 6 0 0 1-6 6H50a6 6 0 0 1-6-6Z" fill="#d9c79c" />
              <path d="M34 20h96c12 0 16 13 30 14h22v32h-22c-14 1-18 14-30 14H34a16 16 0 0 1-16-16V36a16 16 0 0 1 16-16Z" fill="url(#hk-bottleSealed)" stroke="#ffffffb3" strokeWidth="1.5" />
              <path d="M32 29q48-7 96 0" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".85" />
              <rect x="176" y="33" width="9" height="34" rx="3" fill="#cdeee6" />
              <g className="cork">
                <rect x="184" y="37" width="20" height="26" rx="5" fill="#e0912b" />
                <path d="M188 44h12M188 54h9" stroke="#b86d12" strokeWidth="2" strokeLinecap="round" />
                <circle cx="194" cy="49" r="5" fill="#fff3d8" />
                <path d="M194 47v5" stroke="#8a4d07" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            </g>
          </svg>
        </div>
      );
    case "buoy":
      return (
        <div className={`o o-buoy ${className}`} aria-hidden="true">
          <svg viewBox="0 0 120 150">
            <path d="M60 14v20" stroke="#33465f" strokeWidth="5" strokeLinecap="round" />
            <circle cx="60" cy="13" r="8" fill="#ffc861" />
            <circle cx="60" cy="13" r="14" fill="#ffc861" opacity=".35" />
            <path d="M46 34h28l16 78H30Z" fill="#7a4fd0" />
            <path d="M41 58h38l5 24H36Z" fill="#fff" />
            <path d="M66 34h8l16 78H72Z" fill="#000" opacity=".16" />
            <path d="M52 40l-10 66" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".5" />
            <path d="M14 112h92c4 0 6 4 4 8-5 13-16 20-30 20H40c-14 0-25-7-30-20-2-4 0-8 4-8Z" fill="#2b3a52" />
            <path d="M14 112h92c3 0 5 2 5 5H9c0-3 2-5 5-5Z" fill="#475b7a" />
          </svg>
        </div>
      );
    case "lantern":
      return (
        <div className={`o o-lantern ${className}`} aria-hidden="true">
          <svg viewBox="0 0 130 170">
            <circle opacity=".34" style={{ filter: "blur(13px)" }} cx="65" cy="92" r="62" fill="#ffbe5c" />
            <path d="M36 40a29 29 0 0 1 58 0" fill="none" stroke="#27374f" strokeWidth="5" />
            <path d="M42 40h46l7 16H35Z" fill="#34496a" />
            <path d="M42 40h12l-5 16H35Z" fill="#4c668f" />
            <path d="M38 56h54l5 68H33Z" fill="#ffffff2e" stroke="#ffffff80" strokeWidth="2" />
            <path className="fire" d="M65 68c12 14 17 22 17 32a17 17 0 0 1-34 0c0-10 5-18 17-32Z" fill="#ffb02e" />
            <path className="fire f2" d="M65 88c6 7 9 11 9 17a9 9 0 0 1-18 0c0-6 3-10 9-17Z" fill="#fff3c9" />
            <path d="M52 56l-5 68M78 56l5 68" stroke="#27374f" strokeWidth="3.5" />
            <path d="M30 124h70l5 12a7 7 0 0 1-7 9H32a7 7 0 0 1-7-9Z" fill="#27374f" />
            <path d="M30 124h70l2 5H28Z" fill="#4c668f" />
          </svg>
        </div>
      );
    case "ring":
      return (
        <div className={`o o-ring ${className}`} aria-hidden="true">
          <svg viewBox="0 0 150 150">
            <circle cx="75" cy="75" r="50" fill="none" stroke="#fff" strokeWidth="32" />
            <g fill="none" stroke="#e2503f" strokeWidth="32">
              <path d="M61 27a50 50 0 0 1 28 0M123 61a50 50 0 0 1 0 28M89 123a50 50 0 0 1-28 0M27 89a50 50 0 0 1 0-28" />
            </g>
            <circle cx="75" cy="75" r="65.5" fill="none" stroke="#0003" strokeWidth="2" />
            <path d="M75 109a34 34 0 0 1-34-34" stroke="#0002" strokeWidth="6" fill="none" />
            <path d="M34 40a54 54 0 0 1 30-18" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8" />
          </svg>
        </div>
      );
  }
};

/** The water strip at the top of a small window, with a floating object and optional close button. */
export const SceneBanner: React.FC<{
  object: SceneObject;
  onClose?: () => void;
  className?: string;
}> = ({ object, onClose, className = "" }) => (
  <div className={`hk-scene ${className}`}>
    {onClose && (
      <IconButton
        label="Close"
        onClick={onClose}
        className="absolute top-3 right-3 z-10 bg-panel/80 text-ink"
      >
        <X size={18} />
      </IconButton>
    )}
    <Illustration name={object} />
  </div>
);

/** A small window with its own little scene on the water. */
export const SceneWindow: React.FC<{
  title: string;
  sub?: string;
  object?: SceneObject;
  children?: React.ReactNode;
  action?: string;
  onAction?: () => void;
  cancel?: string;
  onClose: () => void;
}> = ({ title, sub, object, children, action, onAction, cancel = "Cancel", onClose }) => (
  <div className="hk-window" role="dialog" aria-label={title}>
    <IconButton
      label="Close"
      onClick={onClose}
      className="x"
    >
      <X size={18} />
    </IconButton>
    {object && <SceneBanner object={object} />}
    <div className="b">
      <h2>{title}</h2>
      {sub && <p className="s">{sub}</p>}
      {children}
      <div className="hk-acts">
        {action && onAction && (
          <Button variant="primary" large onClick={onAction}>
            {action}
          </Button>
        )}
        <Button large onClick={onClose}>
          {cancel}
        </Button>
      </div>
    </div>
  </div>
);
