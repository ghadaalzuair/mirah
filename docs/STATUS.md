# Implementation status

**Legend:**
- **Tested:** implemented and covered by automated tests that pass.
- **Implemented:** implemented but not fully tested.
- **Partial:** partly implemented.
- **Not implemented**

| Area | Feature | Status |
|---|---|---|
| Structure | 3 sections (اكتشاف · المقارنة · ألواني) with independent history; settings via top control; desktop rail | Tested |
| Camera | Real `getUserMedia`, live readout, capture of a full-resolution frame, point selection, zoom, save | Tested |
| Camera | Permission denied → explanation + image fallback | Tested |
| Camera | Tracks stopped when leaving or when the page is hidden | Tested (leaving); hidden-page stop is implemented, not tested |
| Camera | Front/rear switch | Implemented (needs a device with 2 cameras) |
| Camera | Insecure context, unsupported browser, no camera, busy camera messages | Implemented |
| Camera | Honest accuracy note (lighting, white balance, sensor, reflections, shadows, processing) | Implemented |
| Images | Select, validate by content, EXIF orientation, preview, zoom, move marker, sample, save | Tested |
| Images | Original preserved separately from preview/thumbnail; de-duplicated by SHA-256 | Tested |
| Images | Large images (downscaled working copy, 40 MB limit) | Implemented (limit unit-tested) |
| Colour memory | ID, name, HEX/RGB/HSL/LAB, image reference + size, normalised coordinates, method, date, collections, palette link, notes | Tested |
| Colour memory | Reopen → original image with restored marker, «عرض المصدر», other colours from the same image | Tested |
| Colour memory | Several samples share one image; all markers shown; marker opens its colour | Tested |
| Colour memory | Source image removed → values kept, "unavailable" shown | Tested (data layer); the UI message is implemented |
| Palette extraction | K-means (CIELAB), adjustable count, select/deselect, locations, save palette / selected / to collection | Tested |
| Colour science | HEX, RGB, HSL, CIELAB both ways, CIEDE2000 (34 reference pairs) | Tested |
| Harmony | 3 approved types; copy, save, add to collection per colour; save palette | Tested |
| Comparison | Any source; HEX/RGB/LAB; ΔE00; replace either; movable divider; save either/both | Tested with code + saved colours; camera/image as sources use the tested picker flow |
| Archive | Search, sort, filter, open, source, rename, note | Tested |
| Archive | Add to collections, multi-select, delete with confirmation | Tested (data layer + add); the UI delete confirmation is implemented |
| Palettes | Open, rename, remove colours, delete, keep image reference | Tested (data layer + open) |
| Collections | Create, rename, delete, add saved/new/multiple, remove without deleting, many-to-many, no duplicates | Tested |
| Saving | Save sheet with ألواني / collections / create-and-add in one step; collection context for repeated adding; undo | Tested |
| Visual boards | Images, colours, palettes, notes; create, edit, reorder, delete | Tested |
| Data | Relational IndexedDB schema, migrations, transactions, deletion rules | Tested |
| Persistence | Survives reload and restart (IndexedDB); no localStorage for data | Tested (reload) |
| Backup | Export/import JSON incl. images; invalid file changes nothing | Tested |
| Errors | Quota failure, unsupported file, failed operations → Arabic messages, no partial writes | Tested |
| Accessibility | Labels, roles, focus states, keyboard (marker arrows, zoom +/−, divider, Esc), reduced motion, contrast-aware text | Implemented (keyboard paths partly tested; no screen-reader audit) |
| PWA | Manifest, icons, service worker, offline start, hashed cache per build | Tested |
| Security | CSP, content validation, escaping, no secrets, no uploads | Implemented |
| Deployment | **Live: https://ghadaalzuair.github.io/mirah/** (verified 12/12 on HTTPS). **GitHub Pages** (Actions workflow like dima, sub-path `/mirah/` tested 8/8); Vercel kept as an alternative (`vercel.json`: build, output, headers, no rewrites); `_headers` kept for Netlify/Cloudflare Pages | Tested locally (`npm run test:vercel` 31/31, Vercel-style preview server). **Not deployed:** waiting for the owner to link a Vercel account |
| Typeface | Readex Pro self-hosted (`assets/fonts/`, variable 160–700, Arabic + Latin + Latin-ext, OFL.txt); no Google Fonts | Tested (loads from own origin, renders Arabic and Latin, works offline, CSP clean) |
| Tooling | Build and all test suites run on Windows, Linux and macOS (`scripts/py.mjs`, UTF-8, Chromium autodetect) | Tested on Windows 11 and Linux |
| Paint matching | — | Not implemented (removed: no real catalogue data exists) |
| Accounts / sync | `User` entity and `ownerId` fields are ready | Not implemented, by design. The app does not claim to sync. |

## Known limitations
- **Camera colours are approximate.** The app says so on the camera and in settings.
- **Browsers only.** Tested in Chromium and Chrome; Safari and Firefox are expected to work with standard APIs, but are unverified.
- **Data lives in one browser on one device.** Clearing site data deletes it, so export backups. Safari may evict storage for sites unused for 7 days unless the app is installed to the Home Screen.
- **HEIC (iPhone default) photos are rejected.** iOS usually converts to JPEG when picking from the browser, but not always.
- **The app makes no requests outside its own origin.** The font is self-hosted.
