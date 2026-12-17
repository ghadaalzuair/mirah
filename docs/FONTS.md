# Typeface: Readex Pro

**Licence and source**
- **Licence:** SIL Open Font License 1.1. Commercial use, self-hosting and bundling are allowed. Ship `OFL.txt` alongside the font files, and don't sell the fonts on their own.
- **Designers:** Nadine Chahine & Thomas Jockin (based on Lexend).
- **Where to get it:** Google Fonts, github.com/ThomasJockin/readexpro, or the npm package `@fontsource-variable/readex-pro`.

## Current state (self-hosted)
- **Files** in `assets/fonts/`, taken from `@fontsource-variable/readex-pro` 5.3.1:
  - `readex-pro-arabic-wght.woff2`
  - `readex-pro-latin-wght.woff2`
  - `readex-pro-latin-ext-wght.woff2`
  - `OFL.txt` (the licence)
- **Weights:** variable, 160–700.
- **`src/styles/app.css`:** three `@font-face` rules for the family `'Readex Pro'`, each limited by `unicode-range`, so the browser downloads only the subsets it needs. They use `font-display: swap`.
- **`index.html`:** preloads the Arabic file. There are no Google Fonts tags, and the CSP allows fonts only from `'self'`.
- **Service worker:** precaches the font files, so they work offline from the first visit.
- **Fallback stack:** unchanged, `'Readex Pro', 'Noto Sans Arabic', system-ui, sans-serif`.
- **Tests:** the e2e typeface workflow and `npm run test:pwa`. See `docs/TEST_REPORT.md`.

## Updating the font
1. `npm i @fontsource-variable/readex-pro` in a scratch folder.
2. Copy `files/readex-pro-{arabic,latin,latin-ext}-wght-normal.woff2` to `assets/fonts/`, using the names above without `-normal`.
3. Update `OFL.txt`, and the `unicode-range` values in `app.css` if they changed in the package's `wght.css`.
