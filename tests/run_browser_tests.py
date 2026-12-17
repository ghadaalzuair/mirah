"""Runs tests/browser/repo.spec.js in headless Chrome against real IndexedDB, including a reload for persistence."""
import asyncio, json, subprocess, sys, time, os
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 5191
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)  # None → Playwright's full Chromium (new headless; the headless shell has no camera capture)
async def main():
    srv = subprocess.Popen(['node', 'scripts/serve.mjs', '.', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL)
    time.sleep(0.6); failed = 0; total = 0
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, channel=None if CHROME else 'chromium', args=['--no-sandbox'])
            ctx = await b.new_context(); pg = await ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            for phase in ('1', '2'):
                await pg.goto(f'http://localhost:{PORT}/tests/browser/index.html?phase={phase}')
                await pg.wait_for_function('window.__results', timeout=60000)
                for r in await pg.evaluate('window.__results'):
                    total += 1; failed += 0 if r['pass'] else 1
                    print(('PASS ' if r['pass'] else 'FAIL ') + r['name'] + ('' if r['pass'] else '\n     ' + r['error'].replace('\n', '\n     ')))
            if errs: print('page errors:', errs); failed += 1
            await b.close()
    finally:
        srv.terminate()
    print(f'\n{total - failed}/{total} browser data tests passed'); sys.exit(1 if failed else 0)
asyncio.run(main())
