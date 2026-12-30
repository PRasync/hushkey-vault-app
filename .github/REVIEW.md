# What review is for in HushKey

`AGENTS.md` says how to work here. This file says what to stop before it merges.

## Blocking

HushKey is a password vault. Only these block a merge:

- A secret that leaks: a password, PIN, code, key or decrypted item in a log, a URL, plain storage, or a request.
- Weaker encryption, key handling, sign-in, PIN limits, auto-lock, clipboard clearing or screenshot protection.
- Lost data: a save, sync, import or backup that drops or overwrites something.
- Vault content in the page while the app is locked.
- A weaker CSP or security header, or a file loaded from another site.
- A design pull request that changes a path under "Do not touch" in `AGENTS.md`, unless its description says the owner agreed.
- A test that was changed, skipped or deleted only to make it pass.

## Worth a finding

- A bug that a person would hit. Say what they do to hit it.
- Lost keyboard use, focus or screen reader text.
- Work outside the one plan step of this pull request.

## Not worth a comment

- Naming, formatting, import order, comment wording
- Types, tests and the build: CI checks them
- Taste. The look is compared with `design/screens` by a person
- `design/`, `docs/` and `*.md`

## This repo is public

Say what to fix and where. Never describe how to attack it.
