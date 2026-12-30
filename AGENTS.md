# HushKey: rules for coding agents

HushKey is a zero-knowledge password vault: React 19, TypeScript, Vite, Tailwind 3, Zustand, Dexie, Supabase. The current job is a new look, "Lighthouse". Read `design/README.md` first, then the step you were given in `design/plan.md`.

## Do not touch

A mistake here can lose or expose every saved password. Do not change these for a design task. If a step seems to need it, stop and ask.

- `src/services/**` and `src/stores/**`: encryption, keys, sync, sign-in, storage
- `db/**`, `supabase/**`, `api/**`
- `vercel.json`, the security headers and the CSP
- `.github/**`, and any `.env` file
- Auto-lock, clipboard clearing, PIN limits and screenshot protection, wherever they are called

Restyling a component that uses them is fine. Changing when or how they are called is not.

## Safety of secrets

- Never log, store, send or put in a URL any password, PIN, code, key or decrypted item.
- Passwords stay hidden until the person asks. A locked app shows nothing of the vault, also not behind glass or blur.
- No outside fonts, scripts, images or analytics. Everything is served from this repo. The CSP blocks the rest, on purpose.
- This repo is public. Use made-up data in tests, screenshots and texts, such as `sam@example.com`.

## How to work

- One step of `design/plan.md` per branch and pull request. Do not start the next step in the same one.
- Name branches by what they do: `design/tokens-and-fonts`. Never commit to `master`: a merge there makes a release.
- Restyle what exists before you build something new. Keep behaviour, routes, texts for screen readers, keyboard use and focus as they are.
- Use the shared parts in `src/components/ui`. Change the part, not each page.
- Use the token names. No new hex colours, no new font sizes, no `gray-` classes in code you touch.
- Keep Lucide for icons where it has the same picture. Use `design/assets/Icons` for the rest.
- Do not add a package without asking.
- Do not import anything from `design/` in the app. It is reference. Copy what a step needs into `src/` or `public/`.
- `docs/` is in `.gitignore`, so new files there are silently left out. Put design notes in `design/`.

## Before you say it is done

```bash
npm run typecheck
npm test
npm run build
```

All three must pass. Do not change, skip or delete a test to make it pass: if a test is wrong, say why and ask. Then look at the screens you changed, on 1280 by 800 and 390 by 844, and compare them with `design/screens`. Say what you did not check.

## Writing

Short sentences, plain English, sentence case, no exclamation marks, no emoji. Examples are in `design/system/brand.md`.
