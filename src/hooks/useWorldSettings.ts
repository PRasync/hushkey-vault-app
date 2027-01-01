import { useCallback, useEffect, useState } from "react";

export type DaySky = "clear" | "gold";
export type NightSky = "moon" | "storm" | "aurora";
export type SkyId = DaySky | NightSky;

export interface SkyPreference {
  day: DaySky;
  night: NightSky;
}

const SKY_DAY_KEY = "hushkey_sky_day";
const SKY_NIGHT_KEY = "hushkey_sky_night";
const CALM_KEY = "hushkey_calm_motion";
const EVENT_NAME = "hushkey-world";

export function isDaySky(sky: SkyId): sky is DaySky {
  return sky === "clear" || sky === "gold";
}

export function readSkyPreference(): SkyPreference {
  try {
    const d = localStorage.getItem(SKY_DAY_KEY);
    const n = localStorage.getItem(SKY_NIGHT_KEY);
    return {
      day: d === "gold" ? "gold" : "clear",
      night: n === "storm" || n === "aurora" ? n : "moon",
    };
  } catch {
    return { day: "clear", night: "moon" };
  }
}

export function readCalmMotion(): boolean {
  try {
    return localStorage.getItem(CALM_KEY) === "true";
  } catch {
    return false;
  }
}

export function applyCalmAttribute(calm: boolean): void {
  if (typeof document === "undefined") return;
  if (calm) document.documentElement.dataset.calm = "true";
  else delete document.documentElement.dataset.calm;
}

export function writeSkyPreference(next: Partial<SkyPreference>): void {
  try {
    if (next.day) localStorage.setItem(SKY_DAY_KEY, next.day);
    if (next.night) localStorage.setItem(SKY_NIGHT_KEY, next.night);
  } catch {}
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function writeCalmMotion(calm: boolean): void {
  try {
    localStorage.setItem(CALM_KEY, calm ? "true" : "false");
  } catch {}
  applyCalmAttribute(calm);
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function useWorldSettings() {
  const [sky, setSkyState] = useState<SkyPreference>(readSkyPreference);
  const [calmMotion, setCalmState] = useState<boolean>(() => {
    const initial = readCalmMotion();
    applyCalmAttribute(initial);
    return initial;
  });

  useEffect(() => {
    const sync = () => {
      setSkyState(readSkyPreference());
      const calm = readCalmMotion();
      applyCalmAttribute(calm);
      setCalmState(calm);
    };
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setSky = useCallback((chosen: SkyId) => {
    if (isDaySky(chosen)) writeSkyPreference({ day: chosen });
    else writeSkyPreference({ night: chosen });
  }, []);

  const setCalmMotion = useCallback((calm: boolean) => {
    writeCalmMotion(calm);
  }, []);

  return { sky, setSky, calmMotion, setCalmMotion };
}
