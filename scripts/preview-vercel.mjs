// Local preview of the production build as Vercel would serve it: static files from dist/, plus the `headers` and
// `redirects` of vercel.json (Vercel's path patterns: literal paths and "(.*)" wildcards). Unknown paths return 404,
// as on Vercel (no SPA fallback is configured: the app keeps its own navigation and never changes the URL path).
// It cannot emulate HTTPS; localhost is a secure context, so the camera and the service worker still work.
// Usage: npm run build && node scripts/preview-vercel.mjs [port=5180]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist'); const port = Number(process.argv[2] || process.env.PORT || 5180);
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing: run `npm run build` first.'); process.exit(1); }
const toRe = (src) => new RegExp('^' + src.split('(.*)').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*)') + '$');
const headerRules = (cfg.headers || []).map((r) => ({ re: toRe(r.source), headers: r.headers }));
const redirects = (cfg.redirects || []).map((r) => ({ re: toRe(r.source), to: r.destination, code: r.permanent ? 308 : 307 }));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
export function headersFor(p) { const out = {}; for (const r of headerRules) if (r.re.test(p)) for (const h of r.headers) out[h.key] = h.value; return out; }
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rd = redirects.find((r) => r.re.test(p)); if (rd) { res.writeHead(rd.code, { Location: rd.to }); return res.end(); }
  let f = path.join(dist, p); if (!f.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...headersFor(p) }); return res.end('404: NOT_FOUND'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', ...headersFor(p) });
  fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`مرآة (Vercel preview of dist/): http://localhost:${port}`));
