# Deployment

مرآة is a static site, so any HTTPS static host works. **HTTPS is required for the camera.** Browsers only allow `getUserMedia` in secure contexts (`https://` or `localhost`). Over plain HTTP the app still runs, but the camera screen shows «تحتاج الكاميرا إلى اتصال آمن» and offers image selection instead.

## Build

```bash
npm run build          # → dist/  (copies the app, stamps the service-worker cache with a content hash)
```

Upload `dist/` as the site root. A subdirectory also works, because all paths are relative and the manifest uses `start_url: "./"`.

`dist/` contains only the app (`index.html`, `manifest.webmanifest`, `sw.js`, `src/`, `assets/` with the fonts) and `_headers`. No tests, docs or secrets are included.

**Local check of the build:** `node scripts/serve.mjs dist 5174`, then open http://localhost:5174. `npm run test:pwa` does this automatically and also checks offline start-up.

## Chosen host: GitHub Pages

The app is published the same way as `ghadaalzuair.github.io/dima/`, at **`https://ghadaalzuair.github.io/mirah/`** (repo `ghadaalzuair/mirah`, public).

- **Workflow:** `.github/workflows/deploy.yml`, the same pattern as dima. On every push to `main`, GitHub Actions runs `npm test`, then `npm run build`, then publishes `dist/` to Pages. There is no `npm ci`, because the app has no dependencies.
- **One-time setup:** in the repo, Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- **HTTPS:** automatic on `github.io`, which is HSTS-preloaded. The camera works.
- **Sub-path `/mirah/`:** all paths, the manifest (`start_url`/`scope` = `./`) and the service-worker scope are relative. `npm run test:pages` checks this locally (8/8).
- **Headers:** Pages does not allow custom response headers. So:
  - the CSP comes from the `<meta>` tag in `index.html` (same policy, enforced in the tests);
  - `frame-ancestors` and the other header-only protections (HSTS aside, which `github.io` provides) are not applied;
  - camera access needs no header, because the app is top-level on its own origin.
- **Line endings:** `.gitattributes` pins LF, so the build hash is the same on Windows and on the Actions runner.

## Alternative host: Vercel (configured, not used)

Vercel was the first choice, and its configuration is kept. The Netlify / Cloudflare Pages setup (`_headers`) is kept and still works, and both files carry the same headers (checked by `npm run test:vercel`).

**`vercel.json`** (project root) holds the whole configuration, so no dashboard settings are needed:

| Setting | Value | Why |
|---|---|---|
| Framework Preset | `null` (Other) | Plain static site, no framework |
| Install Command | `npm install --no-audit --no-fund` | There are no dependencies; it finishes immediately |
| Build Command | `npm run build` | Copies the app to `dist/` and stamps the service-worker cache |
| Output Directory | `dist` | |
| `headers` | Same as `_headers` | CSP, `Permissions-Policy: camera=(self)`, HSTS, `nosniff`, `no-referrer`; `no-cache` for `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`; one-year `immutable` cache for `/assets/fonts/*`; manifest MIME `application/manifest+json` |
| Rewrites | **None, on purpose** | The app keeps navigation in memory and never changes the URL path, so `/` is the only route. A catch-all SPA rewrite would serve `index.html` at deep paths, where its relative asset paths would break. Unknown paths return 404 |
| `redirects` | `/_headers` → `/` | The Netlify file is copied into `dist/`; this keeps it from being served on Vercel |

**What Vercel provides automatically:**
- **HTTPS:** on `*.vercel.app` and on custom domains, with automatic certificates and an HTTP → HTTPS redirect. This is what the camera needs.
- **HSTS:** comes from our headers.
- **Node:** the build needs Node ≥ 20 (`engines` in `package.json`), which is Vercel's default.

**Local check (no account needed):**
- `npm run preview:vercel`: builds, then serves `dist/` at http://localhost:5180 with the `vercel.json` headers and redirects applied, and 404 for unknown paths.
- `npm run test:vercel`: 31 automated checks.
  - Config values.
  - `_headers` ↔ `vercel.json` parity.
  - Response headers and MIME types.
  - 404 and redirect.
  - Camera opening under the production Permissions-Policy and CSP.
  - Font, service worker and offline start.
  - No CSP violations or console errors.
- **Limit:** HTTPS cannot be emulated locally. `localhost` is a secure context, so the camera and the service worker behave as they would over HTTPS.

**To deploy (needs the owner's Vercel account):**
- **Git:** push the project to GitHub/GitLab/Bitbucket, then Vercel → Add New Project → import the repo. The settings are read from `vercel.json`. If the repo root is not `mirah-app/`, set Root Directory to `mirah-app`.
- **CLI:** in `mirah-app/`, run `npx vercel login`, `npx vercel link`, `npx vercel` (preview), then `npx vercel --prod`.
- **After the first deploy:** open the URL on a phone over HTTPS, allow the camera, then install the app (Add to Home Screen) and check it opens offline.

## Readiness checklist (status 2026-12-08)

| Item | Status |
|---|---|
| Production build (`npm run build`) | Done: 37 files, ~562 KB, content-hashed SW cache |
| All tests | Passing (unit 17, IndexedDB 12, e2e 11 workflows / 99 checks, PWA) |
| Fonts self-hosted, no third-party requests | Done |
| CSP with no external origins (meta tag + `_headers`) | Done |
| Camera: `Permissions-Policy: camera=(self)`; HTTPS required | Configured in `_headers`; the host must serve HTTPS |
| PWA: manifest, icons, offline | Done, tested |
| GitHub Pages workflow + sub-path check | Done (`npm run test:pages`: 8/8). Local git repo with the first commit |
| Repo `ghadaalzuair/mirah` (public), Pages enabled (Source: GitHub Actions) | **Deployed 2026-12-17: https://ghadaalzuair.github.io/mirah/** |
| Live check (Chromium, real HTTPS) | **12/12:** HTTPS 200 + HSTS, secure context, app starts, Readex Pro from the site itself, no external requests, manifest ar/rtl, camera streams, service worker scope `/mirah/`, opens offline, no failed requests, no console errors |
| Vercel configuration (`vercel.json`), alternative | Done, verified locally (`npm run test:vercel`: 31/31) |

## Hosts

| Host | Steps |
|---|---|
| Netlify / Cloudflare Pages | Build command `npm run build`, output `dist`. The headers are applied automatically from `dist/_headers`. |
| **Vercel (chosen)** | All settings are in `vercel.json`. See "Chosen host: Vercel" above. |
| GitHub Pages | Run the build in Actions and publish `dist/`. Pages serves HTTPS. |
| nginx | `root /srv/mirah/dist;` plus the headers below. Use TLS (for example Let's Encrypt). |

## Recommended response headers

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
Permissions-Policy: camera=(self), microphone=(), geolocation=()
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000; includeSubDomains
Cache-Control: no-cache            (for index.html and sw.js; other files may be cached, the SW revalidates)
```

- **Fonts:** self-hosted, so the CSP has no external origins. `_headers` lets the font files be cached for a year (their names don't change between releases; replace a font with a new file name).
- **`frame-ancestors`:** this directive only works as a header; a meta tag can't set it.
- **Embedding:** to embed the app in an iframe, the parent page must grant `allow="camera"`.

## Environment variables
**No secrets or API keys are needed.** `.env.example` lists only optional development values:
- `PORT` for the dev server;
- `CHROME` for the test browser path.

Nothing is read from the environment at runtime in the browser.

## PWA
- **Manifest:** `manifest.webmanifest` sets RTL, Arabic, standalone, and the icons at 192/512 (any), 512 (maskable) and monochrome SVG.
- **Service worker (`sw.js`):**
  - **App shell:** precached on install. Same-origin requests go to the network first, falling back to the cache, so new deploys are picked up on the next load and the app opens offline. The build stamps a new cache name on each deploy, and old caches are deleted.
  - **Fonts:** self-hosted and precached with the app shell, so they work offline from the first visit.
  - **User data** never passes through the service worker.
- **Install:**
  - **Android/Chrome:** browser menu → "Install app". There is no custom install button.
  - **iOS Safari:** Share → «إضافة إلى الشاشة الرئيسية».
- **Verified:** `npm run test:pwa` checks the manifest, the active service worker, an offline start and the font offline.

## Fonts
- **Readex Pro is self-hosted** in `assets/fonts/` (see `docs/FONTS.md`). There is no Google Fonts request.

## Production error handling
- **Startup:** if IndexedDB is unavailable (some private modes, or disabled), the app shows a clear message with a retry button.
- **Failed operations:** every operation that can fail shows an Arabic error toast.
- **Storage:** writes are transactional, so a failure never leaves partial data.
- **Logging:** uncaught errors go to `console.error` (see `src/main.js`). To collect them, add an error-reporting service there. None is included, to keep data private.
