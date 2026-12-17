"""Checks the production build as GitHub Pages serves it: under a sub-path (https://<user>.github.io/mirah/),
with no custom response headers (Pages does not allow them, so only the CSP <meta> tag applies) and real 404s.
Verifies start-up, assets and fonts under the sub-path, camera, service worker scope, offline start and the manifest."""
import asyncio, os, shutil, subprocess, sys, tempfile, time, json
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); PORT = 5240; BASE = f'http://localhost:{PORT}/mirah/'
FIX = os.path.join(ROOT, 'tests', 'e2e', 'fixtures')
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
fails, passes = [], []
def ok(c, m): (passes if c else fails).append(m)
async def main():
    subprocess.run(['node', 'scripts/build.mjs'], cwd=ROOT, check=True)
    site = tempfile.mkdtemp(prefix='mirah-pages-'); shutil.copytree(os.path.join(ROOT, 'dist'), os.path.join(site, 'mirah'))
    # python's http.server: plain static files, no custom headers, real 404s (like GitHub Pages)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path=CHROME, channel=None if CHROME else 'chromium', args=['--no-sandbox', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={os.path.join(FIX, "camera.y4m")}'])
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, permissions=['camera'])  # real CSP, no bypass
            pg = await ctx.new_page(); bad, errs = [], []
            pg.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE); await pg.wait_for_selector('html.ready', state='attached', timeout=15000)
            ok(await pg.locator('[data-nav]').count() == 3, 'app starts under /mirah/')
            ok(await pg.evaluate("() => document.fonts.load('500 16px \"Readex Pro\"', 'مرآة').then(() => document.fonts.check('500 16px \"Readex Pro\"', 'مرآة'))"), 'Readex Pro loads under the sub-path')
            man = await pg.evaluate("() => fetch('manifest.webmanifest').then(r => r.json())")
            ok(man['start_url'] == './' and man['scope'] == './' and man['dir'] == 'rtl', 'manifest is relative (works at /mirah/)')
            await pg.locator('[data-act="camera"]').first.click()
            try: await pg.wait_for_selector('#ret:not([hidden])', timeout=10000); cam = True
            except Exception: cam = False
            ok(cam, 'camera opens (no Permissions-Policy header needed)')
            await pg.goto(BASE)
            for _ in range(40):
                if await pg.evaluate('() => !!navigator.serviceWorker.controller'): break
                await pg.reload(); await pg.wait_for_selector('html.ready', state='attached'); await pg.wait_for_timeout(250)
            scope = await pg.evaluate('() => navigator.serviceWorker.getRegistration().then(r => r && r.scope)')
            ok(scope == BASE, f'service worker scoped to /mirah/ ({scope})')
            await ctx.set_offline(True); await pg.reload(); await pg.wait_for_selector('html.ready', state='attached', timeout=10000)
            ok(await pg.locator('[data-nav]').count() == 3, 'starts offline under /mirah/')
            ok(not bad, f'no failed requests {bad[:3]}'); ok(not errs, f'no console errors {errs[:2]}')
            await br.close()
    finally:
        srv.terminate(); shutil.rmtree(site, ignore_errors=True)
    for m in passes: print('PASS', m)
    for m in fails: print('FAIL', m)
    print(f'\nGitHub Pages (sub-path) check: {len(passes)}/{len(passes) + len(fails)} passed'); sys.exit(1 if fails else 0)
asyncio.run(main())
