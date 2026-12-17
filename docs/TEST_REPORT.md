# Test execution report

- **Latest run:** 2026-12-08, on Windows 11 (this machine).
  - Node v24.20.0, npm 11.19.0
  - Python 3.12.7, Playwright for Python 1.65.3
  - Playwright Chromium (full build, new headless mode); real Google Chrome for a manual smoke check
- **Previous run:** 2026-12-08, Linux, Node v22, Chrome for Testing 158 (headless). It had the same results, minus the typeface workflow, which was added in this run.
- **All results below are from actual runs.** Nothing is estimated.

| Suite | Command | Result |
|---|---|---|
| Unit: colour science, sampling, palette, files | `npm test` | **17 / 17 passed** |
| Data layer: real IndexedDB in Chromium, including a page reload | `npm run test:browser` | **12 / 12 passed** |
| End-to-end workflows | `npm run test:fixtures` then `npm run test:e2e` | **11 / 11 passed (99 checks)** |
| Production build / PWA | `npm run test:pwa` | **passed** (manifest, service worker active, offline start-up, Readex Pro available offline) |
| Vercel configuration + production build under real headers | `npm run test:vercel` | **31 / 31 passed** |
| **Live site** https://ghadaalzuair.github.io/mirah/ (2026-12-17) | Playwright Chromium over real HTTPS | **12 / 12 passed:** HTTPS + HSTS, app, font, no external requests, manifest, camera, service worker, offline, no errors |
| Manual smoke check | `npm run serve`, then http://localhost:5173 in Google Chrome | Home screen renders with Readex Pro; no console errors |

## Problems found in this run, and the fixes

None of them was in the app's runtime code. They kept the build and the tests from running on Windows.

| Problem | Cause | Fix |
|---|---|---|
| `npm run build` produced a wrong path on Windows | `scripts/build.mjs` derived its folder from `new URL(import.meta.url).pathname` (`/C:/…`, percent-encoded Arabic folder name) | Uses `fileURLToPath` |
| `npm run test:browser` / `test:e2e` failed to start | `python3` on Windows is only the Microsoft Store stub | New `scripts/py.mjs` picks `python3`, `python` or `py`; the npm scripts use it. Added `test:fixtures` and `test:pwa` |
| Tests looked for `/usr/bin/google-chrome` | Linux-only default path | `CHROME` env var, else `/usr/bin/google-chrome` if it exists, else Playwright's Chromium |
| E2E: all 7 camera-dependent workflows failed («تعذّر تشغيل الكاميرا») | Playwright's default *headless shell* on Windows has no camera capture (`NotSupportedError`, verified in isolation) | Tests launch the full Chromium (`channel='chromium'`). The fake camera then streams the fixture, and all workflows pass |
| Crashes on Arabic text | Python on Windows defaults to cp1252 for the console and for `open()` | UTF-8 console output; backup and result files are read and written as UTF-8 |
| Readex Pro was not bundled | — | Self-hosted. See "Typeface" below |

## Vercel configuration (`tests/e2e/vercel_check.py`, 31 checks)
- **`vercel.json` values:** `buildCommand` = `npm run build`, `outputDirectory` = `dist`, framework `null`. There is no SPA rewrite, and no npm dependencies to install.
- **Parity:** all 9 header rules of `_headers` (Netlify) have the same values in `vercel.json` for the same paths. The two configurations don't conflict.
- **Production build served like Vercel** (`scripts/preview-vercel.mjs` applies the `vercel.json` headers and redirects):
  - **Headers:** Permissions-Policy `camera=(self)`; CSP with `frame-ancestors 'none'` and no external origins; HSTS; `no-cache` on `/` and `sw.js`; manifest MIME `application/manifest+json`; fonts cached `immutable`.
  - **Routing:** unknown path → 404; `/_headers` → redirect.
- **In Chromium with the real CSP (no bypass):** the app starts; **the camera opens** under the production policies; Readex Pro loads; the service worker takes control; the app starts **offline**. No CSP or Permissions-Policy violations, and no console errors.
- **Not testable locally:** real HTTPS, and Vercel's own edge. They need a deployment.

## Typeface (new workflow, 7 checks, with the real CSP enforced)
- Readex Pro faces load from `assets/fonts/` and render Arabic (`مرآة`) and Latin (`A#1`) text.
- `body` uses `"Readex Pro"`; the document is `lang="ar"`, `dir="rtl"`.
- Every `.woff2` request goes to the app's own origin. **No request leaves the origin**, so there is no Google Fonts dependency.
- No CSP violations. Screenshot: `tests/e2e/screenshots/T1_typeface.png`.
- **Offline:** after the service worker installs, the PWA check reloads the production build offline and confirms Readex Pro is still loaded.

## Unit tests (`tests/unit/`)
- **CIEDE2000:**
  - All **34 reference pairs** from Sharma, Wu & Dalal (2005), `ciede2000testdata.txt`, match to ±0.00005.
  - The formula is symmetric.
- **HEX:** validation (3 or 6 digits; invalid inputs rejected) and RGB↔HEX for all 256 channel values.
- **HSL:** RGB→HSL reference values and the HSL→RGB round trip.
- **CIELAB:** sRGB→CIELAB D65 reference values (white, black, primaries, grey) within 0.01, and LAB→RGB inversion.
- **Harmony:** exactly 3 types; correct counts; base included exactly; hue offsets 30° and 180°; ordering of shades; neutral detection.
- **Sampling:**
  - Normalised coordinates round-trip, and land on the same spot at half size and at 4×.
  - The window average is computed in linear light (the 2/3 black/white mix gives 203, not 153).
  - Edges are clipped and transparent pixels ignored.
- **Palette extraction:**
  - A 3-colour image returns exactly those colours (ΔE00 < 1), ordered by area, each located inside its own region.
  - The output is deterministic; asking for more colours than exist merges them; noisy images are handled.
- **File validation:** by content (JPEG/PNG/WebP accepted; GIF and a PDF renamed `.jpg` rejected), plus the size limit and fit-within maths.

## Data-layer tests (`tests/browser/repo.spec.js`, real IndexedDB)
- **Saving a colour:**
  - The image is stored once, with normalised coordinates, method, original, preview and thumbnail.
  - A second sample shares the same image, and the "other colours from this image" list works.
  - Saving the same point again does not duplicate.
- **Duplicate photos:** an identical photo opened twice is stored once (SHA-256).
- **Bad files:** unsupported and corrupt files are rejected by content.
- **Collections:**
  - Names must be unique.
  - The same colour can be in two collections.
  - A second link is skipped.
  - A near-identical new colour (ΔE00 < 1) is refused.
  - Removing a colour from a collection keeps the colour; deleting a collection keeps its colours.
- **Deleting colours:** removes their links and orphaned images, and keeps images still in use.
- **Deleting a source image:** colour values are preserved and the colour is marked as having lost its source.
- **Palettes:**
  - Each palette keeps its image and every colour's coordinates.
  - Rename and remove-a-colour work; a palette can't be left empty.
  - Deleting a palette keeps the colours saved from it.
- **Boards:** create; image, colour, palette and note items; reorder; edit; remove; rename; delete.
- **Simulated quota failure:** while saving an image, a colour and a new collection, the whole save aborts and **no store changes**.
- **Backup:** export → wipe → import restores everything; an invalid backup changes nothing.
- **Persistence:** after a full **page reload**, the counts, the collection and its colours, the coordinates and the image are all intact.

## End-to-end workflows (`tests/e2e/run_e2e.py`)
The camera here is **real `getUserMedia`**: Chrome's fake capture device streams `fixtures/camera.y4m`, a terracotta and blue scene.

| Workflow | Checks | What was verified |
|---|---|---|
| A Camera | 12 | Live colour from the stream. Capture of a real frame. Tapping each half samples the expected colour (ΔE00 < 6 after camera YUV conversion). Camera tracks have `readyState = ended` after leaving. Save. Stored method `camera`, normalised (0.75, 0.5), 640×480 original. Reopened: marker drawn at the exact sampled position (±3 px); source view shows it. |
| B Image extraction | 6 | PNG selected through the real file chooser. Exact colours at two points; moving the marker updates the colour. Wheel zoom and keyboard zoom. Stored coordinates match the tap (±0.002). After **page reload** the marker returns to the same pixel position (±2.5 px). |
| C Multiple colours | 15 | Automatic extraction finds exactly 4 colours in a 4-band JPEG. The count is adjustable; one is deselected; 3 are saved. All 3 share **one** image record (stored once), each with its own coordinates inside its band. Each colour lists the others; the source view shows 3 markers; tapping a marker opens its colour. |
| D Collections | 11 | Create «الصالة» (empty state shows «إضافة لون»). Add 2 saved colours by multi-select. Camera in collection mode shows «الإضافة إلى «الصالة»». Capture → added directly; same point again refused as a duplicate; a second point added. «تم» returns to the collection (4 colours). **Reload**: still 4. |
| E Palette | 6 | Extract → save palette → «عرض» opens it. Same colours in the same order, each marked on the original image. The palette references its stored image, and the photo was not stored twice. |
| F Comparison | 5 | Code + saved colour → the displayed ΔE00 equals CIEDE2000 computed independently. Replacing a colour recalculates it. The divider moves by drag and by keyboard. Both colours saved. |
| H Harmony, boards, settings, backup | 18 | Exactly 3 harmony types, default «ألوان متقاربة», with 3, 5 and 2 colours. Harmony palette and a single colour saved. Board with image, colour, palette and note; reorder persisted. Archive filter «من الكاميرا», sort «الأفتح أولًا», search by code. Rename and note saved. Dark theme. Backup **downloaded** and **re-imported** intact. |
| G Recovery | 6 | Camera permission withdrawn → «لا يمكن الوصول إلى الكاميرا» with «اختيار صورة». A PDF renamed `.jpg` rejected («غير مدعوم»). **Simulated QuotaExceededError** while saving into a new collection → clear message, **no store changed**, existing data intact. Saving works again afterwards. |
| Layout | 6 | No horizontal overflow at 320 px or at 1280 px (desktop rail) on all three sections. |
| Typeface | 7 | Self-hosted Readex Pro loaded for Arabic and Latin, RTL/Arabic document, fonts only from `assets/fonts/`, no off-origin requests, no CSP violations. |
| Console | 1 | No unexpected errors or failed requests. |

Screenshots of each step are in `tests/e2e/screenshots/`.

## Not covered by automated tests
- **Front/rear camera switching.** The fake device exposes one camera; the switch button stays hidden.
- **Other camera states:** insecure-context, unsupported-browser, no-camera and camera-busy messages. Only "denied" is tested end to end.
- **Real phone cameras and real lighting.** No physical devices were available.
- **HEIC files.** They are rejected as unsupported by design.
- **Very large images (tens of megapixels).** Downscaling is implemented and the 40 MB limit is unit-tested.
- **Screen readers.** Labels, roles and keyboard paths exist but were not audited with VoiceOver or TalkBack.
- **Safari and Firefox.** Only Chromium/Chrome was run. Edge (Chromium) is installed and its fake camera works, but the suite was not run on it.
- **Production response headers** (`_headers`): checked by reading only. The local server does not apply them; the CSP meta tag is what the tests enforce.
