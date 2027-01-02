import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity, Archive, Bell, ChevronRight, Clock, Copy, EyeOff, HardDrive, KeyRound, Layers, List, Lock, LogOut,
  Palette, RefreshCw, Sparkles, Sun, SunMoon, Terminal, Trash2, Volume2,
} from "lucide-react";
import { useData } from "../../App";
import DatabaseService, { type UserSettingsRow } from "../services/database";
import { SOUND_SETS, SoundService } from "../services/soundService";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { syncWithServer } from "../stores/connection";
import { useCommandBarMode } from "../hooks/useCommandBarMode";
import { isDaySky, useWorldSettings } from "../hooks/useWorldSettings";
import { readNotificationSettings } from "../utils/notificationSettings";
import { signOutWithWarning } from "../utils/signOut";
import type { AccentColor, AppSettings } from "../../types";
import { VaultKeyModal } from "../components/VaultKeyModal";
import { ProfilePanel } from "../components/ProfilePanel";
import { Button } from "../components/ui/Button";
import { Dialog, DialogHeader } from "../components/ui/Dialog";
import { SettingGroup, SettingRow } from "../components/ui/SettingRow";
import { SkyPicker } from "../components/ui/SkyPicker";
import { Swatches } from "../components/ui/Swatches";
import { Switch } from "../components/ui/Switch";
import { cardClass } from "../components/ui/styles";

/** The two texts at the bottom of the page */
const TextDialog: React.FC<{ title: string; onClose: () => void }> = ({ title, onClose }) => (
  <Dialog label={title} onClose={onClose}>
    <DialogHeader title={title} onClose={onClose} />
    <p className="p-5 text-body text-dim">This text is not written yet.</p>
  </Dialog>
);

const Dropdown: React.FC<{
  label: string;
  value: number;
  options: [value: number, label: string][];
  onChange: (value: number) => void;
}> = ({ label, value, options, onChange }) => (
  <select
    aria-label={label}
    value={value}
    onChange={(event) => onChange(Number(event.target.value))}
    className="h-9 max-w-[9.5rem] px-3 rounded-control bg-well shadow-well border border-divider text-button text-ink"
  >
    {options.map(([option, text]) => (
      <option key={option} value={option} className="bg-panel text-ink">
        {text}
      </option>
    ))}
  </select>
);

const ACCENT_SWATCHES: [color: AccentColor, name: string, dot: string][] = [
  ["violet", "Harbour", "var(--swatch-default)"],
  ["lilac", "Violet", "var(--accent-violet)"],
  ["emerald", "Green", "var(--accent-green)"],
  ["rose", "Rose", "var(--accent-rose)"],
  ["amber", "Amber", "var(--accent-amber)"],
  ["cyan", "Cyan", "var(--accent-cyan)"],
];

const Settings: React.FC = () => {
  const navigate = useNavigate();
  const { user, lock, autoLockMinutes, setAutoLockMinutes } = useAuthStore();
  const { settings, updateSettings } = useData();
  const [commandBar, setCommandBar] = useCommandBarMode();
  const { sky, setSky, calmMotion, setCalmMotion } = useWorldSettings();
  const [soundsOn, setSoundsOn] = useState(() => SoundService.isEnabled());
  const [soundPack, setSoundPack] = useState(() => SoundService.getPack());
  const [soundVol, setSoundVol] = useState(() => Math.round(SoundService.getVolume() * 100));
  const [saved, setSaved] = useState<UserSettingsRow | null>(null);
  const [modal, setModal] = useState<"profile" | "vaultKey" | "privacy" | "terms" | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (!user) return;
    DatabaseService.getUserSettings(user.id).then(
      (row) => {
        setSaved(row);
        if (!row) return;
        updateSettings({
          ...settings,
          autoLockMinutes: row.auto_lock_minutes ?? settings.autoLockMinutes,
          clipboardClearSeconds: row.clipboard_clear_seconds ?? settings.clipboardClearSeconds,
          allowScreenshots: row.allow_screenshots ?? settings.allowScreenshots,
          groupItemsByCategory: row.group_items_by_category ?? settings.groupItemsByCategory,
          theme:
            row.theme === "light" || row.theme === "dark" || row.theme === "system"
              ? row.theme
              : settings.theme,
          accentColor: row.accent_color ?? settings.accentColor,
          notifications: readNotificationSettings(row),
        });
      },
      (error) => console.error("Error loading settings:", error)
    );
  }, [user?.id]);

  /** Use a setting at once, and save it for all devices */
  const change = async (column: string, value: unknown, local: Partial<AppSettings> = {}) => {
    if (!user) return;
    const before = { settings, saved };
    const next = { ...saved, [column]: value };
    setSaved(next);
    updateSettings({ ...settings, ...local });
    try {
      await DatabaseService.saveUserSettings(user.id, next);
      if (column === "auto_lock_minutes") setAutoLockMinutes(value as number);
      if (column === "allow_screenshots") {
        window.dispatchEvent(new CustomEvent("screenshotSettingChanged", { detail: { allow_screenshots: value } }));
      }
    } catch (error) {
      console.error("Error saving settings:", error);
      setSaved(before.saved);
      updateSettings(before.settings);
      toastError("This was not saved. Check your connection and try again.");
    }
  };

  const sync = async () => {
    setIsSyncing(true);
    try {
      if (!navigator.onLine) throw new Error("Offline");
      await syncWithServer();
      updateSettings({ ...settings, lastSync: new Date().toISOString() });
      toast("Everything is up to date");
    } catch (error) {
      console.error("Sync:", error);
      toastError("Nothing was synced. Check your connection and try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const name = user?.name || user?.email || "";
  const close = () => setModal(null);
  const grouped = saved?.group_items_by_category ?? settings.groupItemsByCategory;
  const activeAccent = settings.accentColor === "blue" ? "violet" : settings.accentColor;
  const activeDot = ACCENT_SWATCHES.find(([color]) => color === activeAccent)?.[2] ?? ACCENT_SWATCHES[0][2];

  return (
    <div className="max-w-[var(--size-page)] mx-auto space-y-8">
      {modal === "profile" && <ProfilePanel onClose={close} />}
      {modal === "vaultKey" && <VaultKeyModal onClose={close} />}
      {modal === "privacy" && <TextDialog title="Privacy policy" onClose={close} />}
      {modal === "terms" && <TextDialog title="Terms of service" onClose={close} />}

      <h1 className="text-title text-ink">Settings</h1>

      <button
        type="button"
        onClick={() => setModal("profile")}
        className={`${cardClass} w-full p-5 flex items-center gap-4 text-left hover:bg-hover transition-colors`}
      >
        <span
          className="w-12 h-12 rounded-full bg-acc flex items-center justify-center text-window-title text-onacc shrink-0"
          aria-hidden="true"
        >
          {(name || "?").charAt(0).toUpperCase()}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-body-strong text-ink break-words">{name}</span>
          <span className="block text-label text-dim truncate">{user?.name ? user.email : "Your profile"}</span>
        </span>
        <ChevronRight size={20} className="text-dim shrink-0" />
      </button>

      <SettingGroup title="Security">
        <SettingRow icon={KeyRound} title="Unlock methods" onOpen={() => setModal("vaultKey")} />
        <SettingRow icon={Clock} title="Lock after">
          <Dropdown
            label="Lock after"
            value={saved?.auto_lock_minutes ?? autoLockMinutes}
            onChange={(value) => change("auto_lock_minutes", value, { autoLockMinutes: value })}
            options={[[0, "When I leave"], [1, "1 minute"], [5, "5 minutes"], [15, "15 minutes"], [60, "1 hour"], [-1, "Never"]]}
          />
        </SettingRow>
        <SettingRow icon={Copy} title="Empty clipboard after">
          <Dropdown
            label="Empty clipboard after"
            value={saved?.clipboard_clear_seconds ?? settings.clipboardClearSeconds}
            onChange={(value) => change("clipboard_clear_seconds", value, { clipboardClearSeconds: value })}
            options={[[10, "10 seconds"], [30, "30 seconds"], [60, "60 seconds"], [0, "Never"]]}
          />
        </SettingRow>
        <SettingRow icon={EyeOff} title="Privacy mode" text="Hides the app when you switch away">
          <Switch
            label="Privacy mode"
            checked={!(saved?.allow_screenshots ?? settings.allowScreenshots)}
            onChange={(on) => change("allow_screenshots", !on, { allowScreenshots: !on })}
          />
        </SettingRow>
        <SettingRow icon={Trash2} title="Empty trash after">
          <Dropdown
            label="Empty trash after"
            value={saved?.auto_delete_days ?? 30}
            onChange={(value) => change("auto_delete_days", value)}
            options={[[7, "7 days"], [14, "14 days"], [30, "30 days"], [60, "60 days"], [90, "90 days"], [0, "Never"]]}
          />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="App">
        <SettingRow icon={Bell} title="Notifications" to="/settings/notifications" />
        <SettingRow icon={Layers} title="Categories" to="/settings/categories" />
        <SettingRow icon={List} title="Group items by category">
          <Switch
            label="Group items by category"
            checked={grouped}
            onChange={(on) => change("group_items_by_category", on, { groupItemsByCategory: on })}
          />
        </SettingRow>
        <SettingRow icon={Terminal} title="Command bar mode" text="Search, copy and open from one bar">
          <Switch
            label="Command bar mode"
            checked={commandBar}
            onChange={(on) => {
              setCommandBar(on);
              if (on) navigate("/items");
              toast(on ? "Command bar mode is on" : "Command bar mode is off");
            }}
          />
        </SettingRow>
        <div className="px-[17px] py-3.5">
          <div className="flex items-center gap-[13px]">
            <span className="hk-ibox"><Sun size={18} /></span>
            <div>
              <p className="text-body-strong text-ink">Sky</p>
              <p className="text-label text-dim">A day sky is the light theme, a night sky is the dark one</p>
            </div>
          </div>
          {(() => {
            const themeSetting =
              saved?.theme === "light" || saved?.theme === "dark" || saved?.theme === "system"
                ? saved.theme
                : settings.theme ?? "dark";
            const prefersDark =
              typeof window !== "undefined" &&
              window.matchMedia?.("(prefers-color-scheme: dark)").matches;
            const isDark =
              themeSetting === "dark" || (themeSetting === "system" && prefersDark);
            const activeSky = isDark ? sky.night : sky.day;
            return (
              <SkyPicker
                value={activeSky}
                onChange={(chosen) => {
                  setSky(chosen);
                  const nextTheme = isDaySky(chosen) ? "light" : "dark";
                  void change("theme", nextTheme, { theme: nextTheme });
                }}
                className="mt-3 sm:pl-[47px]"
              />
            );
          })()}
        </div>
        <SettingRow icon={SunMoon} title="Follow my device" text="Day and night change with your device">
          {(() => {
            const themeSetting =
              saved?.theme === "light" || saved?.theme === "dark" || saved?.theme === "system"
                ? saved.theme
                : settings.theme ?? "dark";
            const prefersDark =
              typeof window !== "undefined" &&
              window.matchMedia?.("(prefers-color-scheme: dark)").matches;
            const isDark =
              themeSetting === "dark" || (themeSetting === "system" && prefersDark);
            return (
              <Switch
                label="Follow my device"
                checked={themeSetting === "system"}
                onChange={(on) => {
                  const next = on ? "system" : isDark ? "dark" : "light";
                  void change("theme", next, { theme: next });
                }}
              />
            );
          })()}
        </SettingRow>
        <SettingRow icon={Sparkles} title="Calm motion" text="Less movement across the app">
          <Switch
            label="Calm motion"
            checked={calmMotion}
            onChange={(on) => {
              setCalmMotion(on);
              toast(on ? "Calm motion is on" : "Calm motion is off");
            }}
          />
        </SettingRow>
        <SettingRow icon={Volume2} title="Sounds" text="Small sounds confirm what you did">
          <Switch
            label="Sounds"
            checked={soundsOn}
            onChange={(on) => {
              SoundService.setEnabled(on);
              setSoundsOn(on);
              if (on) SoundService.play("toggle-on");
            }}
          />
        </SettingRow>
        {soundsOn && (
          <>
            <SettingRow title="Sound set">
              <select
                aria-label="Sound set"
                value={soundPack}
                onChange={(event) => {
                  const pack = event.target.value;
                  SoundService.setPack(pack);
                  setSoundPack(pack);
                  SoundService.play("success");
                }}
                className="h-9 max-w-[9.5rem] px-3 rounded-control bg-well shadow-well border border-divider text-button text-ink"
              >
                {SOUND_SETS.map((pack) => (
                  <option key={pack.name} value={pack.name} className="bg-panel text-ink">
                    {pack.label}
                  </option>
                ))}
              </select>
            </SettingRow>
            <SettingRow title="Volume">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label="Volume"
                  min={0}
                  max={100}
                  step={5}
                  value={soundVol}
                  onChange={(event) => {
                    const vol = Number(event.target.value);
                    SoundService.setVolume(vol / 100);
                    setSoundVol(vol);
                    SoundService.play("volume-change");
                  }}
                  className="w-28 accent-[var(--acc)]"
                />
                <span className="w-10 text-right text-label text-dim tabular-nums">{soundVol}%</span>
              </div>
            </SettingRow>
          </>
        )}
        <div className="px-[17px] py-3.5">
          <p id="accent" className="flex items-center gap-[13px] text-body-strong text-ink">
            <span className="hk-ibox"><Palette size={18} /></span>
            Colour
          </p>
          <Swatches
            label="Colour"
            colors={ACCENT_SWATCHES.map(([, label, dot]) => [label, dot])}
            value={activeDot}
            onChange={(dot) => {
              const chosen = ACCENT_SWATCHES.find(([, , value]) => value === dot)?.[0];
              if (chosen) void change("accent_color", chosen, { accentColor: chosen });
            }}
            className="mt-3 sm:pl-[47px]"
          />
        </div>
      </SettingGroup>

      <SettingGroup title="Data">
        <SettingRow icon={HardDrive} title="Backup and import" to="/settings/backup" />
        <SettingRow icon={Activity} title="Activity" to="/settings/audit-logs" />
        {/* The wide menu has these two */}
        <div className="md:hidden divide-y divide-divider">
          <SettingRow icon={Archive} title="Archive" to="/archive" />
          <SettingRow icon={Trash2} title="Trash" to="/trash" />
        </div>
        <SettingRow icon={RefreshCw} title="Sync">
          <Button busy={isSyncing} onClick={sync}>
            {isSyncing ? "Syncing" : "Sync now"}
          </Button>
        </SettingRow>
      </SettingGroup>

      <div className="grid sm:grid-cols-2 gap-3">
        <Button
          onClick={() => {
            void lock();
            navigate("/", { replace: true });
          }}
        >
          <Lock size={18} /> Lock
        </Button>
        <Button
          variant="dangerOutline"
          onClick={async () => {
            if (await signOutWithWarning()) navigate("/", { replace: true });
          }}
        >
          <LogOut size={18} /> Sign out
        </Button>
      </div>

      <div className="pb-4 text-center text-label text-dim">
        <p>HushKey Vault {__APP_VERSION__}</p>
        <p className="mt-1 flex justify-center gap-6">
          <button type="button" onClick={() => setModal("privacy")} className="tap hover:text-ink underline">
            Privacy policy
          </button>
          <button type="button" onClick={() => setModal("terms")} className="tap hover:text-ink underline">
            Terms of service
          </button>
        </p>
      </div>
    </div>
  );
};

export default Settings;
