"""Checks the Vercel deployment configuration against the production build, locally.
1. vercel.json: build command, output directory, no SPA rewrite, valid JSON.
2. Parity: every header in _headers (Netlify / Cloudflare Pages) has the same value in vercel.json for the same paths.
3. Production build served by scripts/preview-vercel.mjs (vercel.json headers applied, real CSP enforced, no bypass):
   response headers, MIME types, 404s, camera allowed by Permissions-Policy, service worker, offline start, no CSP violations."""
import asyncio, json, os, subprocess, sys, time, urllib.request, urllib.error
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); PORT = 5230; URL = f'http://localhost:{PORT}'
FIX = os.path.join(ROOT, 'tests', 'e2e', 'fixtures')
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
fails, passes = [], []
def ok(cond, msg): (passes if cond else fails).append(msg)

def parse_headers_file(p):
    rules, cur = [], None
    for line in open(p, encoding='utf-8'):
        if not line.strip() or line.lstrip().startswith('#'): continue
        if not line[0].isspace(): cur = {'path': line.strip(), 'h': {}}; rules.append(cur)
        else: k, v = line.strip().split(':', 1); cur['h'][k.strip()] = v.strip()
    return rules

def fetch(path):
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    try: r = urllib.request.build_opener(NoRedirect).open(URL + path); return r.status, dict(r.headers)
    except urllib.error.HTTPError as e: return e.code, dict(e.headers)

async def main():
    cfg = json.load(open(os.path.join(ROOT, 'vercel.json'), encoding='utf-8'))
    ok(cfg.get('buildCommand') == 'npm run build', 'vercel.json buildCommand = npm run build')
    ok(cfg.get('outputDirectory') == 'dist', 'vercel.json outputDirectory = dist')
    ok(cfg.get('framework', 'x') is None, 'vercel.json framework = null (plain static site)')
    ok(not cfg.get('rewrites') and not cfg.get('routes'), 'no SPA rewrite (the app never changes the URL path; relative asset paths stay valid)')
    pkg = json.load(open(os.path.join(ROOT, 'package.json'), encoding='utf-8'))
    ok(not pkg.get('dependencies') and not pkg.get('devDependencies'), 'no npm dependencies to install on Vercel')

    # Parity between _headers and vercel.json (same values for the same paths)
    import re
    vrules = [(re.compile('^' + '(.*)'.join(re.escape(s) for s in r['source'].split('(.*)')) + '$'), r['headers']) for r in cfg['headers']]
    def vheaders(p):
        out = {}
        for rx, hs in vrules:
            if rx.match(p): out.update({h['key']: h['value'] for h in hs})
        return out
    for rule in parse_headers_file(os.path.join(ROOT, '_headers')):
        sample = rule['path'].replace('*', 'readex-pro-arabic-wght.woff2' if 'fonts' in rule['path'] else 'index.html')
        vh = vheaders(sample)
        for k, v in rule['h'].items(): ok(vh.get(k) == v, f'parity {rule["path"]} {k}' + ('' if vh.get(k) == v else f' (vercel: {vh.get(k)!r})'))

    # Build and serve like Vercel
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8'); ok(b.returncode == 0, 'npm run build succeeds'); print(b.stdout.strip())
    srv = subprocess.Popen(['node', 'scripts/preview-vercel.mjs', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(0.8)
    try:
        s, h = fetch('/'); ok(s == 200 and 'camera=(self)' in h.get('Permissions-Policy', ''), '/ served with Permissions-Policy camera=(self)')
        ok("frame-ancestors 'none'" in h.get('Content-Security-Policy', '') and 'googleapis' not in h.get('Content-Security-Policy', ''), 'CSP header: frame-ancestors none, no external origins')
        ok(h.get('Strict-Transport-Security', '').startswith('max-age=31536000'), 'HSTS header present')
        ok(h.get('Cache-Control') == 'no-cache', '/ is not cached (new deploys are picked up)')
        s, h = fetch('/sw.js'); ok(s == 200 and h.get('Cache-Control') == 'no-cache' and 'javascript' in h.get('Content-Type', ''), 'sw.js: no-cache, JavaScript MIME')
        s, h = fetch('/manifest.webmanifest'); ok(s == 200 and h.get('Content-Type') == 'application/manifest+json', 'manifest MIME application/manifest+json')
        s, h = fetch('/assets/fonts/readex-pro-arabic-wght.woff2'); ok(s == 200 and 'immutable' in h.get('Cache-Control', ''), 'fonts cached long-term')
        s, h = fetch('/does-not-exist'); ok(s == 404, 'unknown path returns 404 (no SPA fallback needed)')
        s, h = fetch('/_headers'); ok(s in (307, 308), 'Netlify _headers file is not served on Vercel (redirect)')

        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path=CHROME, channel=None if CHROME else 'chromium', args=['--no-sandbox', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={os.path.join(FIX, "camera.y4m")}'])
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, permissions=['camera'])  # real CSP, no bypass
            pg = await ctx.new_page(); csp, errs = [], []
            pg.on('console', lambda m: (csp if 'Content Security Policy' in m.text or 'Permissions policy' in m.text else errs).append(m.text) if m.type in ('error', 'warning') else None)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL + '/'); await pg.wait_for_selector('html.ready', state='attached', timeout=15000)
            ok(await pg.locator('[data-nav]').count() == 3, 'production app starts (3 sections)')
            await pg.locator('[data-act="camera"]').first.click()
            try: await pg.wait_for_selector('#ret:not([hidden])', timeout=10000); cam = True
            except Exception: cam = False
            ok(cam, 'camera opens under the production headers (Permissions-Policy + CSP media-src)')
            ok(await pg.evaluate("() => document.fonts.check('500 16px \"Readex Pro\"', 'مرآة')"), 'Readex Pro loaded under the production CSP')
            for _ in range(40):
                if await pg.evaluate('() => !!navigator.serviceWorker.controller'): break
                await pg.reload(); await pg.wait_for_selector('html.ready', state='attached'); await pg.wait_for_timeout(250)
            ok(await pg.evaluate('() => !!navigator.serviceWorker.controller'), 'service worker controls the page')
            await ctx.set_offline(True); await pg.reload(); await pg.wait_for_selector('html.ready', state='attached', timeout=10000)
            ok(await pg.locator('[data-nav]').count() == 3, 'production app starts offline')
            ok(not csp, f'no CSP / Permissions-Policy violations {csp[:2]}')
            ok(not errs, f'no console errors {errs[:2]}')
            await br.close()
    finally: srv.terminate()
    for m in passes: print('PASS', m)
    for m in fails: print('FAIL', m)
    print(f'\nVercel config: {len(passes)}/{len(passes) + len(fails)} checks passed'); sys.exit(1 if fails else 0)
asyncio.run(main())
