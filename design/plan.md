# Plan

One step is one branch and one pull request. After each step the app must work and look whole. The rules are in `AGENTS.md`.

Two facts to know first:

- **The app is dark only.** Greys are written into the pages as `gray-` classes, in hundreds of places. So the names come first, then the night look, and the day look last.
- **Some screens show things the app cannot do yet.** Steps 1 to 9 are look only. Steps 10 to 15 are new features. Do not mix them.

## Part 1: the look

### 1. Tokens and fonts
Branch `design/tokens-and-fonts`

- Copy the two fonts and their licences to `public/fonts`. Replace Encode Sans in `index.css` and `index.html`. Keep `font-display: swap`.
- Put the values of `design/system/tokens.css` in `index.css`. Set `data-theme="dark"` on `<html>`.
- Add the names to `tailwind.config.ts`: colours (`bg-panel`, `text-ink`, `text-dim`), corners, shadows and the type sizes. The colours are plain `var(--ink)`, so `bg-panel/50` does not work: use a token that already has the right strength.
- Keep the old `primary` and `gray` names working. Pages still use them.
- The accent choice in Settings sets `--color-primary-*`. Leave it as it is until step 2.

Done when: the app has the new fonts, nothing else looks different, and both name sets work.

### 2. Shared parts
Branch `design/shared-parts`

- Restyle everything in `src/components/ui`, and the three classes in `styles.ts`. Guides: Button, IconButton, CopyChip, Toggle, Segmented, Menu, SettingRow, Card, FieldGroup, SceneWindow, Toast.
- Keep their props, so pages do not change. Keep `busy`, the `tap` area, and how Dialog handles focus.
- Point the accent choice at `--acc` and `--onacc`. The five other pairs are the `accent-` tokens. The default becomes harbour and lamp gold. A person who chose a colour keeps the nearest one.

Done when: every page shows the new parts at night, and all text has a contrast of 4.5:1 or more.

### 3. Frame
Branch `design/frame`

- `Layout.tsx`: sidebar, top bar and tab bar. Guides: Sidebar, TabBar, `system/layout.md`.
- The lock button is always in sight, never in a menu.
- `SearchOverlay.tsx` becomes the glass palette. Guide: SearchPalette. Enter copies and Ctrl Enter opens only if that already works; otherwise leave the keys for step 12.

Done when: the frame matches `night-vaults.jpg`, without the painting.

### 4. Items
Branch `design/items`

- `Items.tsx`, `ItemDetail.tsx`, `src/components/item/*`, `itemTypes.tsx`, `SiteIcon.tsx`, `WebsiteField.tsx`, `FileAttachments.tsx`.
- Guides: ItemRow, Tile, Tag, Notice, SecretBox, StrengthMeter, TypeCard, FieldGroup.
- No item is open by default.

### 5. Vaults, Guardian and shares
Branch `design/vaults-guardian-shares`

- `Vaults.tsx`, `VaultModal.tsx`, `MoveToVaultModal.tsx`, `Guardian.tsx`, `src/components/guardian/*`, `FindingsManager.tsx`, `ScanHistory.tsx`, `Shares.tsx`, `ShareModal.tsx`.
- Guides: VaultCard, ScoreCard, QuickRow, SeaStatus, StatCard. Charts take their colours from the tokens.

### 6. Settings and the rest
Branch `design/settings`

- All settings pages, import, archive, trash, `ProfilePanel.tsx`, `ConfirmationModal.tsx`.
- Guides: SettingRow, OptionCard, Swatches, EmptyState, ConfirmDialog.

### 7. Sign-in, lock and shared items
Branch `design/sign-in-and-lock`

- `LoginV2.tsx`, `src/components/auth/*`, `DeviceSetup.tsx`, `OnboardingFlow.tsx`, `VaultKeyModal.tsx`, `BiometricOffer.tsx`, `ShareAccess.tsx`, and the loading screen in `index.html`.
- Guides: PinPad, PinBoxes. Look only: no change to a check, a limit or the order of steps.

Done when: signing in, setting a PIN, unlocking, a wrong PIN, and opening a shared link all work, by hand.

### 8. Day theme
Branch `design/day-theme`

- First remove what is left of `gray-` and fixed colours in `src`, `App.tsx`, `index.css` and `index.html`.
- Then let a person choose day, night, or follow the device. The type `theme` in `types.ts` already has the three values. **Ask before you change a store or the database** to save it.
- Set the theme before the first paint, so it does not flash. The CSP allows no inline script. Match `theme-color`.

Done when: every page is right in both themes, on a computer and a phone.

### 9. The painting
Branch `design/painting`

- Show the painting on the lock screen, Guardian and behind the sidebar. Still pictures first, from `design/assets/Painting`.
- Vault cards and small windows get their sea and objects.
- Then port `scene.js` as its own chunk, loaded after the app is ready. It stops on work pages, in a hidden tab, with Calm motion, and with `prefers-reduced-motion`. Without WebGL 2 the still picture stays.
- `globPatterns` in `vite.config.ts` has no `webp`. Add it, or the painting is missing offline.
- When locked, the vault pages are not in the page at all, not only hidden.

Done when: unlocking is as fast as before, the app works offline, and the painting is off on work pages.

## Part 2: new features

Ask before each one starts.

### 10. Home page
Codes used most, as braille until a person points at them, quick copy, and what needs attention. Guides: CodeCard, QuickRow, SectionHead. Braille only hides codes from a quick glance.

### 11. Cards view for items
List or Cards, remembered on the device. Guide: WalletCard. Only the last four digits show on a front.

### 12. Command bar mode
A switch in Settings, off by default. Guide: CommandBar.

### 13. Five skies and Calm motion
Guide: SkyPicker, and `system/world.md`. The sky chooses the theme. Rough sea means passwords to fix.

### 14. Sounds
UI SFX replaces `soundService.ts`. That is a new package and a change in `src/services`: ask first. Table: `system/sound.md`.

### 15. Own fields on items
This changes what is saved, and so sync, backup, import and sharing. It needs its own plan. Do not start it as a design task.
