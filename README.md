# مِرآة — Mir'ah

A personal colour discovery and visual-memory web app (Arabic, RTL). Find colours with the camera or in a photo, extract palettes, compare shades, and keep everything in a personal archive. Every saved colour remembers the photograph and the exact point it came from.

- **Runtime dependencies:** none. Native ES modules, IndexedDB, Service Worker.
- **Data:** stays on the device. No accounts, no server, no uploads.
- **Typeface:** Readex Pro. **Wordmark:** the reflective Arabic wordmark. **Icons:** the custom icon set.

## Quick start

```bash
node scripts/serve.mjs          # serves the project at http://localhost:5173
```

Open `http://localhost:5173`. `localhost` counts as a secure context, so the camera works without HTTPS during development. On any other address the camera needs HTTPS (see `docs/DEPLOYMENT.md`).

Requirements: Node.js ≥ 20. Tests also need Python 3.10+ with `pip install playwright numpy pillow` and `python -m playwright install chromium`. They work on Windows, Linux and macOS. Set `CHROME` to use a specific browser.

## Commands

| Command | What it does |
|---|---|
| `npm run serve` | Static dev server (`scripts/serve.mjs`) |
| `npm test` | Unit tests: colour science, sampling, palette extraction, file validation (`node --test`) |
| `npm run test:browser` | Data-layer tests against real IndexedDB in headless Chrome |
| `npm run test:fixtures` | Generates the test fixtures (run once before `test:e2e`) |
| `npm run test:e2e` | End-to-end workflows A–H, layout and typeface, with a real camera stream from Chromium's fake device |
| `npm run test:pwa` | Builds, then checks the manifest, service worker, offline start and the offline font |
| `npm run preview:vercel` | Builds, then serves `dist/` as Vercel would (`vercel.json` headers) at http://localhost:5180 |
| `npm run test:pages` | Checks the build as GitHub Pages serves it, under `/mirah/` with no custom headers |
| `npm run test:vercel` | Checks `vercel.json`, its parity with `_headers`, and the production build under the real headers |
| `npm run build` | Production build to `dist/`, with a content-hashed service-worker cache |

## Project structure

```
index.html              App shell (CSP, manifest, font preload)
vercel.json             Vercel deployment config (build, output, headers): the chosen host
_headers                Same headers for Netlify / Cloudflare Pages (kept)
sw.js                   Service worker (offline app shell; never touches user data)
manifest.webmanifest    PWA manifest (RTL, Arabic, maskable + monochrome icons)
src/
  main.js               Entry: registers screens, starts the app
  app.js                Navigation (3 sections, own history each), rendering, shared flows (save sheet, HEX entry, image intake)
  core/                 Pure logic, tested in Node
    color.js            sRGB↔XYZ↔CIELAB, HSL, HEX, CIEDE2000, contrast, Arabic names, harmony
    sampling.js         Linear-light window sampling, coordinate normalisation
    palette.js          K-means in CIELAB (k-means++ seeding, deterministic) with source locations
    filetype.js         Image validation by magic bytes; size limits
  data/
    db.js               IndexedDB schema, migrations, all-or-nothing transactions, error mapping
    repo.js             Repository: the only API the UI uses for data (swappable for a server later)
  media/image.js        Decode (EXIF-aware), preview, thumbnail, SHA-256, camera-frame intake
  ui/                   icons.js (custom icon set), dom.js (toasts, sheets, prompts), stage.js (zoomable picker)
  screens/              discover.js · color.js · compare.js · library.js
  styles/app.css        Design tokens and components (approved visual direction)
assets/                 Wordmark, logos, app icons, fonts/ (self-hosted Readex Pro + OFL.txt)
tests/                  unit/ · browser/ · e2e/ (+ fixtures generator, screenshots)
docs/                   ARCHITECTURE · DATA_MODEL · DEPLOYMENT · FONTS · TEST_REPORT · STATUS
```

## Documentation

- [docs/STATUS.md](docs/STATUS.md): every feature, marked as implemented and tested, partly done, or not done.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, navigation, data flow, and the path to a server.
- [docs/DATA_MODEL.md](docs/DATA_MODEL.md): entities, relations, deletion rules, storage, backup and limits.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): HTTPS hosting, headers, PWA install, fonts.
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md): what was run and the actual results.

## Licence notes

- **Readex Pro:** SIL Open Font License 1.1, bundled in `assets/fonts/` with `OFL.txt` (see `docs/FONTS.md`).
- **Brand assets:** the wordmark, logos and icons are original مرآة assets.
