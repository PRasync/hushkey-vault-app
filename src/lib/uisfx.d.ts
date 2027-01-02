export interface SfxPackInfo {
  name: string;
  label: string;
  description: string;
}

export interface SfxPlayback {
  stop: () => void;
  ended: Promise<void>;
}

export interface SfxPlayer {
  unlock: () => Promise<boolean>;
  play: (cue: string, options?: { volume?: number; loop?: boolean }) => SfxPlayback | null;
  setPack: (pack: string) => void;
  getPack: () => string;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  stopAll: () => void;
  destroy: () => Promise<void>;
}

export const PACKS: SfxPackInfo[];
export const packNames: string[];
export const cueNames: string[];
export function createUISFX(options?: {
  pack?: string;
  volume?: number;
  enabled?: boolean;
  preferences?: { key?: string };
}): SfxPlayer;
