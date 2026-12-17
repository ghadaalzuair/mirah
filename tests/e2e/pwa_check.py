"""Checks the production build (dist/): manifest, service worker registration, and offline start-up."""
import asyncio, os, subprocess, sys, time
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); PORT = 5220
async def main():
    subprocess.run(['node', 'scripts/build.mjs'], cwd=ROOT, check=True)
    srv = subprocess.Popen(['node', 'scripts/serve.mjs', 'dist', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(.6); fails = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None), channel=None if os.environ.get('CHROME') or os.path.exists('/usr/bin/google-chrome') else 'chromium', args=['--no-sandbox'])
            ctx = await b.new_context(bypass_csp=True); pg = await ctx.new_page()
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function('window.__mirah && window.__mirah.ready()')
            man = await pg.evaluate("fetch('manifest.webmanifest').then(r => r.json())")
            if not (man['dir'] == 'rtl' and man['lang'] == 'ar' and any(i.get('purpose') == 'maskable' for i in man['icons'])): fails.append('manifest')
            await pg.wait_for_function('navigator.serviceWorker.controller || (navigator.serviceWorker.ready.then(() => true))', timeout=10000)
            await pg.reload(); await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=10000)
            await ctx.set_offline(True); await pg.reload(); await pg.wait_for_function('window.__mirah && window.__mirah.ready()', timeout=10000)
            if await pg.locator('[data-nav]').count() != 3: fails.append('offline start-up')
            ok_font = await pg.evaluate("""async () => { await document.fonts.load('500 16px "Readex Pro"', 'مرآة'); return document.fonts.check('500 16px "Readex Pro"', 'مرآة') && [...document.fonts].some((f) => f.family.replace(/["']/g, '') === 'Readex Pro' && f.status === 'loaded'); }""")
            if not ok_font: fails.append('Readex Pro offline')
            await b.close()
    finally: srv.terminate()
    print('PWA: manifest ok, service worker active, app starts offline, Readex Pro available offline' if not fails else 'PWA FAIL: ' + ', '.join(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
