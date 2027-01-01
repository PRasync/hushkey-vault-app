import React, { useEffect, useMemo, useRef, useState } from "react";
import type { SceneController } from "../lib/scene";
import { analyzePassword } from "../services/passwordAnalyzer";
import { useItemStore } from "../stores/itemStore";
import { useWorldSettings } from "../hooks/useWorldSettings";

interface PaintingProps {
  /** Whether the WebGL scene should animate (true on lock screen and Guardian, false on work pages). */
  active?: boolean;
  /** Roughness of the sea (0 = calm, 1 = roughest). Defaults to password health. */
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
  rough: roughProp,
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
  const { sky, calmMotion } = useWorldSettings();
  const items = useItemStore((state) => state.items);

  const fixCount = useMemo(() => {
    const activeItems = items.filter((item) => !item.deletedAt && !item.archivedAt && item.data?.password);
    const counts = new Map<string, number>();
    for (const item of activeItems) {
      counts.set(item.data.password!, (counts.get(item.data.password!) ?? 0) + 1);
    }
    let fixes = 0;
    for (const item of activeItems) {
      const pw = item.data.password!;
      if ((counts.get(pw) ?? 0) > 1 || analyzePassword(pw).strength === "weak") {
        fixes++;
      }
    }
    return fixes;
  }, [items]);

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

  const activeSky = night === 1 ? sky.night : sky.day;
  const gold = activeSky === "gold" ? 1 : 0;
  const storm = activeSky === "storm" ? 1 : 0;
  const aur = activeSky === "aurora" ? 1 : 0;
  const rough =
    roughProp ??
    (activeSky === "storm"
      ? fixCount > 0
        ? Math.max(0.55, Math.min(1, fixCount / 6))
        : 0.25
      : Math.min(1, Math.max(0.12, fixCount / 6)));
  const paused = !active || hidden || reduced || calmMotion;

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
            { night: getNight(), lamp, rough, gold, storm, aur, paused },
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
    ctrlRef.current?.update({ night, lamp, rough, gold, storm, aur, paused });
  }, [night, lamp, rough, gold, storm, aur, paused]);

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
        {gold > 0 && (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(#a06cc8d9, #ff9a56e6)", mixBlendMode: "color", opacity: 0.72 }}
          />
        )}
        {storm > 0 && (
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(16, 24, 38, 0.68), rgba(38, 50, 68, 0.25) 60%, rgba(12, 18, 30, 0.45))",
            }}
          />
        )}
        {aur > 0 && (
          <div
            className="absolute inset-0"
            style={{
              background: "radial-gradient(120% 60% at 30% 24%, #2bffa0b3, #6a3dff70 55%, transparent 85%)",
              mixBlendMode: "screen",
              opacity: 0.72,
            }}
          />
        )}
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
