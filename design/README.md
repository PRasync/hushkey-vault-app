# Lighthouse: the new look of HushKey

Nothing in this folder is part of the app. It is what you need to build the new look into the app.

| Folder | What is in it |
|---|---|
| `plan.md` | The work in small steps. **Start here** |
| `screens/` | How it must look: 19 screens by day, by night and on a phone |
| `system/brand.md` | Principles, words, colour, type, shape, access |
| `system/layout.md`, `motion.md`, `world.md`, `sound.md` | More rules |
| `system/tokens.json`, `tokens.css` | Every colour, size, corner and shadow. The JSON has a note on use for each |
| `system/components/` | A short guide for each of 45 components |
| `system/components.css`, `components.js` | The code behind those components |
| `prototype/` | The clickable prototype, with the moving sea |
| `assets/` | Fonts, logo, icons, window objects and the painting |

## Look at the prototype

```bash
npx vite design/prototype --port 5180
```

Any six digits open it. All data in it is made up. The fonts load from Google there, but must come from this repo in the app.

## How to use the code here

- `prototype/` shows how things look and move. It is plain JavaScript in one page, without real encryption or storage. **Do not copy its logic into the app.** Only `scene.js`, `scene-data.js` and `sea-data.js` are worth porting almost as they are.
- `system/components.js` uses React as a global and is not typed. Read it for structure and rewrite each part in TypeScript, on top of the matching part in `src/components/ui`.
- `system/components.css` has the exact gradients, shadows and states. Its long `data:` lines are pictures.

When sources disagree, the order is: `AGENTS.md`, then `system/`, then `screens/`, then `prototype/`.

## Licences

Instrument Sans and Geist Mono: SIL Open Font License, texts in `assets/Fonts`. UI SFX: code MIT, sounds CC0. QR code generator: MIT. The site marks in `prototype/brands.js` belong to their owners and stand there as sample data.
