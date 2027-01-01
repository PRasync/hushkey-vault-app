import React, { useEffect, useRef, useState } from "react";
import type { SceneController } from "../lib/scene";

interface PaintingProps {
  /** Whether the WebGL scene should animate (true on lock screen and Guardian, false on work pages). */
  active?: boolean;
  /** Roughness of the sea (0 = calm, 1 = roughest). */
  rough?: number;
  /** Lamp brightness (0..1). */
  lamp?: number;
}

const getNight = () => (document.documentElement.dataset.theme === "dark" ? 1 : 0);

/**
 * The lighthouse painting behind the lock screen, sidebar, and Guardian.
 * Renders the still WebP layers immediately, then loads the WebGL 2 sea chunk after the app is ready.
 */
export const Painting: React.FC<PaintingProps> = ({
  active = true,
  rough = 0.25,
  lamp = 0.85,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrlRef = useRef<SceneController | null>(null);
  const [glReady, setGlReady] = useState(false);
  const [night, setNight] = useState(getNight);
  const [hidden, setHidden] = useState(() => document.visibilityState === "hidden");
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );

  // Track theme changes on <html data-theme>
  useEffect(() => {
    const observer = new MutationObserver(() => setNight(getNight()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // Track tab visibility and prefers-reduced-motion
  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVis);

    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onMotion = () => setReduced(media?.matches ?? false);
    media?.addEventListener("change", onMotion);

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      media?.removeEventListener("change", onMotion);
    };
  }, []);

  const paused = !active || hidden || reduced;

  // Lazy-load WebGL scene chunk after the app is ready
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled || !canvasRef.current) return;
      import("../lib/scene")
        .then(({ mountScene }) => {
          if (cancelled || !canvasRef.current) return;
          return mountScene(
            canvasRef.current,
            { night: getNight(), lamp, rough, paused },
            () => {
              if (!cancelled) setGlReady(true);
            }
          );
        })
        .then((ctrl) => {
          if (cancelled) ctrl?.destroy();
          else if (ctrl) ctrlRef.current = ctrl;
        })
        .catch(() => {
          // WebGL 2 unavailable: still painting stays
        });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ctrlRef.current?.destroy();
      ctrlRef.current = null;
    };
  }, []);

  // Push state updates to running WebGL controller
  useEffect(() => {
    ctrlRef.current?.update({ night, lamp, rough, paused });
  }, [night, lamp, rough, paused]);

  const isDark = night === 1;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-canvas select-none"
    >
      {/* Still painting fallback (always rendered first; visible before WebGL or without WebGL 2) */}
      <div
        className="absolute right-0 top-1/2 -translate-y-1/2 min-w-full min-h-full aspect-[1672/941] max-sm:right-[-18%]"
      >
        <img
          src={isDark ? "/painting/sky-and-sea-night.webp" : "/painting/sky-and-sea-day.webp"}
          alt=""
          className="absolute inset-0 w-full h-full object-fill transition-opacity duration-500"
        />
        <img
          src={isDark ? "/painting/island-night.webp" : "/painting/island-day.webp"}
          alt=""
          style={{
            left: "46.89%",
            top: "9.56%",
            width: "53.11%",
            height: "63.76%",
          }}
          className="absolute transition-opacity duration-500"
        />
      </div>
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full transition-opacity duration-500 ${
          glReady ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};
