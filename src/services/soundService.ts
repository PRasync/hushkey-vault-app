import { createUISFX, PACKS, type SfxPlayer } from "../lib/uisfx";

export const SOUND_SETS = PACKS.filter((pack) =>
  ["studio", "minimal", "soft", "glass", "mechanical", "organic", "dreamy", "zen"].includes(pack.name)
);

let player: SfxPlayer | null = null;

function getPlayer(): SfxPlayer | null {
  if (player) return player;
  if (typeof window === "undefined") return null;
  try {
    player = createUISFX({
      pack: "studio",
      volume: 0.6,
      enabled: true,
      preferences: { key: "hushkey:uisfx" },
    });
    return player;
  } catch {
    return null;
  }
}

export const SoundService = {
  play: (cue: string) => {
    try {
      getPlayer()?.play(cue);
    } catch {}
  },
  isEnabled: () => getPlayer()?.isEnabled() ?? true,
  setEnabled: (enabled: boolean) => {
    try {
      getPlayer()?.setEnabled(enabled);
    } catch {}
  },
  getPack: () => getPlayer()?.getPack() ?? "studio",
  setPack: (pack: string) => {
    try {
      getPlayer()?.setPack(pack);
    } catch {}
  },
  getVolume: () => getPlayer()?.getVolume() ?? 0.6,
  setVolume: (volume: number) => {
    try {
      getPlayer()?.setVolume(volume);
    } catch {}
  },
  stopAll: () => {
    try {
      getPlayer()?.stopAll();
    } catch {}
  },
  playTrash: () => SoundService.play("delete"),
  playVaultUnlock: () => SoundService.play("unlock"),
  playVaultLock: () => SoundService.play("lock"),
  playVaultError: () => SoundService.play("error"),
};
