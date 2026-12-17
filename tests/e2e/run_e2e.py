"""End-to-end workflows A–G in real headless Chrome.
The camera is Chrome's fake capture device fed with fixtures/camera.y4m (a real MediaStream through getUserMedia).
Run:  python3 tests/e2e/make_fixtures.py && python3 tests/e2e/run_e2e.py"""
import asyncio, os, subprocess, sys, time, json
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FIX = os.path.join(ROOT, 'tests', 'e2e', 'fixtures')
SHOTS = os.path.join(ROOT, 'tests', 'e2e', 'screenshots')
PORT = 5210; URL = f'http://localhost:{PORT}/'
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)  # None → Playwright's full Chromium (new headless; the headless shell has no camera capture)
os.makedirs(SHOTS, exist_ok=True)
RESULTS = []
IMG = [640, 480]  # pixel size of the image currently in the picker
DB_DUMP = """async () => {
  const db = await new Promise((r, j) => { const q = indexedDB.open('mirah'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const get = (n) => new Promise((r) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => r(q.result); });
  const out = {}; for (const n of ['images','samples','colors','palettes','collections','collectionColors','boards']) out[n] = (await get(n)).map((x) => { const { blob, preview, thumb, ...m } = x; return { ...m, hasBlob: !!blob, blobSize: blob ? blob.size : 0 }; });
  db.close(); return out; }"""
DE = """async ([a, b]) => { const m = await import('/src/core/color.js'); return m.deltaEHex(a, b); }"""

class Check:
    def __init__(self, wf): self.wf = wf; self.n = 0
    def __call__(self, cond, msg):
        self.n += 1
        if not cond: raise AssertionError(f'{self.wf}: {msg}')

async def ready(pg): await pg.wait_for_function('window.__mirah && window.__mirah.ready()', timeout=15000)
async def act(pg, name, nth=0, within_sheet=None):
    sel = f'.sheet [data-act="{name}"]' if within_sheet else f'[data-act="{name}"]'
    await pg.locator(sel).nth(nth).click(); await pg.wait_for_timeout(350)
async def nav(pg, t): await pg.locator(f'[data-nav="{t}"]').click(); await pg.wait_for_timeout(400)
async def toast(pg):
    t = pg.locator('.toast'); return (await t.inner_text()) if await t.count() else ''
async def live_hex(pg): return (await pg.locator('#lhex').inner_text()).strip()
async def stage_click(pg, nx, ny, sel='#stage'):
    """Clicks the image at normalised (nx, ny) using the stage's fit-to-view geometry."""
    box = await pg.locator(sel).bounding_box()
    iw, ih = IMG
    s = min(box['width'] / iw, box['height'] / ih); ox = box['x'] + (box['width'] - iw * s) / 2; oy = box['y'] + (box['height'] - ih * s) / 2
    await pg.mouse.click(ox + nx * iw * s, oy + ny * ih * s); await pg.wait_for_timeout(250)
async def choose_file(pg, trigger_act, path):
    async with pg.expect_file_chooser() as fc: await pg.locator(f'[data-act="{trigger_act}"]').first.click()
    await (await fc.value).set_files(path); await pg.wait_for_timeout(1200)
async def shot(pg, name): await pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
async def dump(pg): return await pg.evaluate(DB_DUMP)
def near(a, b, tol): return abs(a - b) <= tol

async def wf_A(pg, ok):
    """Camera: open discovery → permission (granted) → capture a real frame → select a point → extract → save → reopen → verify source."""
    await pg.evaluate("() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__tracks = []; navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); window.__tracks.push(...s.getTracks()); return s; }; }")
    await nav(pg, 'disc'); await act(pg, 'camera'); await pg.wait_for_selector('#ret:not([hidden])', timeout=10000); await pg.wait_for_timeout(600)
    live = await live_hex(pg); ok(live.startswith('#'), 'live colour shown from the stream'); await shot(pg, 'A1_camera_live')
    await act(pg, 'capture'); await pg.wait_for_selector('#stage canvas', timeout=10000); await pg.wait_for_timeout(500)
    IMG[:] = [640, 480]  # captured frame size equals the fake device resolution
    ok(await pg.evaluate("() => window.__tracks.length > 0 && window.__tracks.every((t) => t.readyState === 'ended')"), 'camera tracks stopped after leaving the camera')
    await stage_click(pg, 0.25, 0.5); left = await live_hex(pg)
    ok(await pg.evaluate(DE, [left, '#C83C28']) < 6, f'left half sampled ≈ terracotta (got {left})')
    await stage_click(pg, 0.75, 0.5); right = await live_hex(pg)
    ok(await pg.evaluate(DE, [right, '#285AA0']) < 6, f'moving the point updates the colour (got {right})'); await shot(pg, 'A2_picker')
    await act(pg, 'use'); await act(pg, 'cs', within_sheet=True) if False else None
    await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(500)
    ok('تم حفظ اللون' in await toast(pg), 'saved confirmation')
    d = await dump(pg); ok(len(d['colors']) == 1 and len(d['images']) == 1, 'one colour, one image stored')
    sm = d['samples'][0]; ok(sm['method'] == 'camera' and near(sm['x'], 0.75, 0.01) and near(sm['y'], 0.5, 0.01), f'normalised coordinates stored ({sm["x"]:.3f},{sm["y"]:.3f})')
    ok(d['images'][0]['width'] == 640 and d['images'][0]['hasBlob'], 'original frame stored with its size')
    await nav(pg, 'lib'); await act(pg, 'color'); await pg.wait_for_selector('#srcstage canvas', timeout=8000); await pg.wait_for_timeout(400)
    ok(await pg.locator('#srcstage .mk').count() == 1, 'marker restored on the source image')
    ok('من الكاميرا' in await pg.locator('.src-meta').inner_text(), 'source method shown'); await shot(pg, 'A3_reopened')
    mk = await pg.locator('#srcstage .mk').bounding_box(); st = await pg.locator('#srcstage').bounding_box()
    s = min(st['width'] / 640, st['height'] / 480); ex = st['x'] + (st['width'] - 640 * s) / 2 + 0.75 * 640 * s
    ok(near(mk['x'] + mk['width'] / 2, ex, 3), 'marker at the sampled position')
    await act(pg, 'source'); await pg.wait_for_selector('#stage canvas'); await pg.wait_for_timeout(300); ok(await pg.locator('#stage .mk').count() == 1, 'source view shows the sample'); await shot(pg, 'A4_source')

async def wf_B(pg, ok):
    """Image: select → extract → move the marker → colour updates → save → reopen → marker returns to the same place."""
    await nav(pg, 'disc'); await nav(pg, 'disc')
    await choose_file(pg, 'image', os.path.join(FIX, 'bands.png')); await pg.wait_for_selector('#stage canvas')
    IMG[:] = [1200, 800]
    await stage_click(pg, 0.2, 0.5); a = await live_hex(pg); ok(a == '#2E6F5E', f'first band exact ({a})')
    await stage_click(pg, 0.8, 0.3); b = await live_hex(pg); ok(b == '#C8553D', f'colour updates after moving ({b})')
    # zoom in (wheel) and drag to refine
    box = await pg.locator('#stage').bounding_box(); await pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); await pg.mouse.wheel(0, -400); await pg.wait_for_timeout(300)
    ok(await pg.locator('.zoom-tag:not([hidden])').count() == 1, 'zoom works'); await shot(pg, 'B1_zoomed')
    await pg.keyboard.press('Escape'); await pg.locator('#stage').focus(); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-'); await pg.keyboard.press('-')
    await stage_click(pg, 0.65, 0.42); c = await live_hex(pg); ok(c == '#E8D8B8', f'third point ({c})')
    pt = await pg.evaluate("() => null")
    await act(pg, 'use'); await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(500)
    d = await dump(pg); col = [x for x in d['colors'] if x['hex'] == '#E8D8B8'][0]; smp = [s for s in d['samples'] if s['id'] == col['sampleId']][0]
    ok(near(smp['x'], 0.65, 0.002) and near(smp['y'], 0.42, 0.003), f'stored coordinates match the tap ({smp["x"]:.4f},{smp["y"]:.4f})')
    await pg.reload(); await ready(pg); await nav(pg, 'lib')
    await pg.locator(f'[data-act="color"][data-id="{col["id"]}"]').click(); await pg.wait_for_selector('#srcstage canvas'); await pg.wait_for_timeout(400)
    mk = await pg.locator('#srcstage .mk').bounding_box(); st = await pg.locator('#srcstage').bounding_box()
    s = min(st['width'] / 1200, st['height'] / 800); ex = st['x'] + (st['width'] - 1200 * s) / 2 + smp['x'] * 1200 * s; ey = st['y'] + (st['height'] - 800 * s) / 2 + smp['y'] * 800 * s
    ok(near(mk['x'] + mk['width'] / 2, ex, 2.5) and near(mk['y'] + mk['height'] / 2, ey, 2.5), 'after reload the marker returns to the exact position'); await shot(pg, 'B2_reopened')

async def wf_C(pg, ok):
    """Multiple colours from one image: extract → save selected → each references the same image with its own coordinates."""
    before = await dump(pg)
    await nav(pg, 'disc'); await nav(pg, 'disc'); await choose_file(pg, 'image', os.path.join(FIX, 'bands.jpg')); await pg.wait_for_selector('#stage canvas')
    await act(pg, 'extract'); await pg.wait_for_selector('.ex-pal'); await pg.wait_for_timeout(400)
    rows = await pg.locator('[data-act="toggle"]').count(); ok(rows == 4, f'4 representative colours extracted from a 4-colour photo (got {rows})'); await shot(pg, 'C1_extract')
    await pg.locator('[data-act="k"][data-d="1"]').click(); await pg.wait_for_timeout(300); ok(await pg.locator('[data-act="toggle"]').count() <= 7, 'adjustable count')
    await pg.locator('[data-act="k"][data-d="-1"]').click(); await pg.wait_for_timeout(300)
    await pg.locator('[data-act="toggle"]').nth(3).click(); await pg.wait_for_timeout(200)  # deselect the smallest
    ok(await pg.locator('[data-act="toggle"][aria-checked="true"]').count() == 3, 'deselection')
    await act(pg, 'saveSel'); await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(700)
    d = await dump(pg); new = [c for c in d['colors'] if c['id'] not in {x['id'] for x in before['colors']}]
    ok(len(new) == 3, f'3 colours saved (got {len(new)})')
    ok(len({c['imageId'] for c in new}) == 1 and new[0]['imageId'], 'all reference the same original image')
    ok(len(d['images']) == len(before['images']) + 1, 'image stored once')
    sm = [s for s in d['samples'] if s['id'] in {c['sampleId'] for c in new}]
    ok(len({(round(s['x'], 3), round(s['y'], 3)) for s in sm}) == 3, 'each colour keeps its own coordinates')
    exp = {'#2E6F5E': (0, .4), '#E8D8B8': (.4, .7), '#C8553D': (.7, .9)}
    for s in sm:
        hx = min(exp, key=lambda h: abs(int(h[1:3], 16) - int(s['hex'][1:3], 16)) + abs(int(h[3:5], 16) - int(s['hex'][3:5], 16)) + abs(int(h[5:7], 16) - int(s['hex'][5:7], 16)))
        lo, hi = exp[hx]; ok(lo <= s['x'] <= hi, f'{s["hex"]} located inside its band')
    for c in new:
        await nav(pg, 'lib'); await nav(pg, 'lib'); await pg.locator(f'[data-act="color"][data-id="{c["id"]}"]').click(); await pg.wait_for_selector('#srcstage canvas'); await pg.wait_for_timeout(250)
        ok(await pg.locator('.sib').count() >= 2, 'other colours from the same image listed')
    await act(pg, 'source'); await pg.wait_for_selector('#stage canvas'); await pg.wait_for_timeout(300)
    ok(await pg.locator('#stage .mk').count() == 3, 'all three markers on the original image'); await shot(pg, 'C2_source_markers')
    await pg.locator('#stage .mk').nth(0).click(); await pg.wait_for_timeout(400); ok(await pg.locator('.hero').count() == 1, 'tapping a marker opens its colour')

async def wf_D(pg, ok):
    """Collections: create → add existing colour → scan into the collection repeatedly → refresh → intact."""
    await nav(pg, 'lib'); await nav(pg, 'lib'); await pg.locator('[data-act="part"][data-k="cols"]').click(); await pg.wait_for_timeout(300)
    await act(pg, 'newCol'); await pg.fill('#pv', 'الصالة'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(500)
    ok(await pg.locator('h1').inner_text() == 'الصالة', 'new collection opens'); ok('لا توجد ألوان في هذه المجموعة' in await pg.locator('.empty').inner_text(), 'empty state with action'); await shot(pg, 'D1_empty_collection')
    await act(pg, 'add'); await pg.locator('.sheet [data-a="saved"]').click(); await pg.wait_for_timeout(400)
    await pg.locator('[data-act="toggle"]').nth(0).click(); await pg.locator('[data-act="toggle"]').nth(1).click(); await pg.wait_for_timeout(200)
    ok('إضافة اللونين' in await pg.locator('.foot .btn').inner_text(), 'multi-select label'); await act(pg, 'add'); await pg.wait_for_timeout(400)
    ok(await pg.locator('.c-band').count() == 2, 'two existing colours added (bands layout)')
    await act(pg, 'add'); await pg.locator('.sheet [data-a="cam"]').click(); await pg.wait_for_selector('#ret:not([hidden])', timeout=10000); await pg.wait_for_timeout(500)
    ok('الإضافة إلى «الصالة»' in await pg.locator('.mode').inner_text(), 'camera shows which collection receives colours')
    await act(pg, 'capture'); await pg.wait_for_selector('#stage canvas'); IMG[:] = [640, 480]
    await stage_click(pg, 0.2, 0.5); await act(pg, 'use'); t1 = await toast(pg); ok('تمت الإضافة إلى مجموعة الصالة' in t1, 'added directly: ' + t1)
    await act(pg, 'use'); ok('موجود' in await toast(pg), 'duplicate prevented')
    await stage_click(pg, 0.8, 0.5); await act(pg, 'use'); ok('تمت الإضافة' in await toast(pg), 'continue adding from the same frame'); await shot(pg, 'D2_adding')
    await act(pg, 'back'); await pg.wait_for_selector('#ret:not([hidden])', timeout=10000); await pg.wait_for_timeout(400)
    await act(pg, 'endTarget'); await pg.wait_for_timeout(400); ok(await pg.locator('h1').inner_text() == 'الصالة', '«تم» returns to the collection')
    n = await pg.locator('.c-band, .c-one, .cell').count(); ok(n == 4, f'collection holds 4 colours (got {n})')
    await pg.reload(); await ready(pg); await nav(pg, 'lib'); await pg.locator('[data-act="part"][data-k="cols"]').click(); await pg.wait_for_timeout(300)
    await act(pg, 'col'); n2 = await pg.locator('.c-band, .c-one, .cell').count(); ok(n2 == 4, 'collection intact after refresh'); await shot(pg, 'D3_after_reload')

async def wf_E(pg, ok):
    """Palette: upload → extract → save the palette → reopen → colours and original image reference."""
    await nav(pg, 'disc'); await nav(pg, 'disc'); await choose_file(pg, 'image', os.path.join(FIX, 'bands.png')); await act(pg, 'extract'); await pg.wait_for_selector('.ex-pal')
    hexes = [ (await pg.locator('[data-act="toggle"] .r-sub').nth(i).inner_text()).strip() for i in range(await pg.locator('[data-act="toggle"]').count()) ]
    await act(pg, 'savePal'); await pg.fill('#pv', 'ألوان الشرائط'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(600)
    ok('تم حفظ اللوحة' in await toast(pg), 'palette saved'); await pg.locator('.toast-act').click(); await pg.wait_for_timeout(600)
    ok(await pg.locator('h1').inner_text() == 'ألوان الشرائط', 'palette opens'); await pg.wait_for_selector('#stage canvas'); await pg.wait_for_timeout(300)
    got = [ (await pg.locator('[data-act="open"] .r-sub').nth(i).inner_text()).strip() for i in range(await pg.locator('[data-act="open"]').count()) ]
    ok(got == hexes, f'same colours in the same order ({got})'); ok(await pg.locator('#stage .mk').count() == len(hexes), 'every colour marked on the original image')
    d = await dump(pg); p = [x for x in d['palettes'] if x['name'] == 'ألوان الشرائط'][0]
    ok(p['imageId'] and any(i['id'] == p['imageId'] for i in d['images']), 'palette references its original image')
    ok(len(d['images']) == len({i['hash'] for i in d['images']}), 'the same photo is not stored twice'); await shot(pg, 'E1_palette')

async def wf_F(pg, ok):
    """Comparison: two real colours → ΔE00 → replace one → recalculated → save both."""
    await nav(pg, 'cmp'); await nav(pg, 'cmp')
    await pg.locator('[data-act="choose"][data-i="0"]').first.click(); await pg.locator('.sheet [data-c="hex"]').click(); await pg.fill('#hx', '3E5A7A'); await pg.locator('#hgo').click(); await pg.wait_for_timeout(300)
    await pg.locator('[data-act="choose"][data-i="1"]').first.click(); await pg.locator('.sheet [data-c="saved"]').first.click(); await pg.wait_for_timeout(400)
    b = (await pg.locator('.cm-col').nth(1).locator('.cm-val .num').nth(1).inner_text()).strip()
    de1 = float((await pg.locator('#de').inner_text()).split()[-1]); exp1 = await pg.evaluate(DE, ['#3E5A7A', b])
    ok(near(de1, round(exp1, 2), 0.006), f'ΔE00 matches the selected colours ({de1} vs {exp1:.4f})')
    ok(await pg.locator('.cm-val').count() == 6, 'HEX, RGB and LAB shown for both'); await shot(pg, 'F1_compare')
    await pg.locator('[data-act="choose"][data-i="0"]').first.click(); await pg.locator('.sheet [data-c="hex"]').click(); await pg.fill('#hx', 'E0533C'); await pg.locator('#hgo').click(); await pg.wait_for_timeout(300)
    de2 = float((await pg.locator('#de').inner_text()).split()[-1]); exp2 = await pg.evaluate(DE, ['#E0533C', b])
    ok(de2 != de1 and near(de2, round(exp2, 2), 0.006), 'replacing a colour recalculates ΔE00')
    h = await pg.locator('#cfh').bounding_box(); await pg.mouse.move(h['x'] + h['width'] / 2, h['y'] + 40); await pg.mouse.down(); await pg.mouse.move(h['x'] - 80, h['y'] + 40, steps=4); await pg.mouse.up()
    ok(int(await pg.locator('#cfh').get_attribute('aria-valuenow')) > 55, 'divider moves'); await pg.locator('#cfh').focus(); await pg.keyboard.press('ArrowRight')
    before = len((await dump(pg))['colors'])
    await act(pg, 'saveBoth'); await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(500)
    ok(len((await dump(pg))['colors']) == before + 1, 'unsaved comparison colour saved (the other was already saved)'); await shot(pg, 'F2_saved')

async def wf_H(pg, ok):
    """Harmony, visual boards, settings and backup."""
    await nav(pg, 'lib'); await nav(pg, 'lib'); await pg.locator('[data-act="part"][data-k="colors"]').click(); await pg.wait_for_timeout(300)
    await act(pg, 'color'); await act(pg, 'harmony'); await pg.wait_for_selector('.hstrip')
    ok(await pg.locator('.hopt').count() == 3, 'exactly three harmony types'); ok(await pg.locator('.hopt[aria-checked="true"] .hlab').inner_text() == 'ألوان متقاربة', 'default: ألوان متقاربة')
    ok(await pg.locator('.hlist .list-row').count() == 3, 'analogous: 3 colours')
    await pg.locator('.hopt[data-t="mono"]').click(); await pg.wait_for_timeout(300); ok(await pg.locator('.hlist .list-row').count() == 5, 'shades: 5 colours')
    await pg.locator('.hopt[data-t="comp"]').click(); await pg.wait_for_timeout(300); ok(await pg.locator('.hlist .list-row').count() == 2, 'complementary: 2 colours'); await shot(pg, 'H1_harmony')
    n0 = len((await dump(pg))['palettes']); await act(pg, 'savePal'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(400)
    ok(len((await dump(pg))['palettes']) == n0 + 1, 'harmony palette saved'); ok(await pg.locator('[data-act="viewPals"]').count() == 1, 'button shows the palette is saved')
    c0 = len((await dump(pg))['colors']); await pg.locator('[data-act="saveOne"]').nth(1).click(); await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(400)
    ok(len((await dump(pg))['colors']) == c0 + 1, 'single harmony colour saved')
    await nav(pg, 'lib'); await nav(pg, 'lib'); await act(pg, 'boards'); await act(pg, 'new'); await pg.fill('#pv', 'إطلالة شتوية'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(500)
    await act(pg, 'add'); await pg.locator('.sheet [data-a="color"]').click(); await pg.wait_for_timeout(300); await pg.locator('.sheet [data-c]').first.click(); await pg.wait_for_timeout(400)
    await act(pg, 'add'); await pg.locator('.sheet [data-a="note"]').click(); await pg.fill('#pv', 'معطف صوف رمادي'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(400)
    await act(pg, 'add'); await pg.locator('.sheet [data-a="image"]').click(); await pg.wait_for_timeout(300); await pg.locator('.sheet .src-grid [data-i]').first.click(); await pg.wait_for_timeout(400)
    await act(pg, 'add'); await pg.locator('.sheet [data-a="palette"]').click(); await pg.wait_for_timeout(300); await pg.locator('.sheet [data-p]').first.click(); await pg.wait_for_timeout(400)
    ok(await pg.locator('.b-item').count() == 4, 'board holds an image, a colour, a palette and a note')
    await act(pg, 'edit'); await pg.locator('[data-act="move"][data-d="-1"]').nth(1).click(); await pg.wait_for_timeout(400)
    b = [x for x in (await dump(pg))['boards'] if x['title'] == 'إطلالة شتوية'][0]; ok(b['items'][0]['type'] == 'note', 'reordering is saved'); await shot(pg, 'H2_board')
    await act(pg, 'edit'); await act(pg, 'back'); await act(pg, 'back')
    # archive: search, filter, sort, rename, note
    await pg.locator('[data-act="part"][data-k="colors"]').click(); await pg.wait_for_timeout(300); total = await pg.locator('.grid .cell').count()
    await act(pg, 'filter'); await pg.locator('.sheet [data-k="camera"]').click(); await pg.wait_for_timeout(400)
    cams = len([x for x in (await dump(pg))['samples'] if x['method'] == 'camera' and any(c['sampleId'] == x['id'] for c in (await dump(pg))['colors'])])
    ok(await pg.locator('.grid .cell').count() == cams, f'filter «من الكاميرا» shows {cams}')
    await act(pg, 'filter'); await pg.locator('.sheet [data-k="all"]').click(); await pg.wait_for_timeout(300)
    await act(pg, 'sort'); await pg.locator('.sheet [data-k="light"]').click(); await pg.wait_for_timeout(300)
    hs = [ (await pg.locator('.grid .cell .h').nth(i).inner_text()).strip() for i in range(await pg.locator('.grid .cell').count()) ]
    Ls = [await pg.evaluate("async (h) => (await import('/src/core/color.js')).hexToHsl(h)[2]", h) for h in hs]; ok(all(Ls[i] >= Ls[i + 1] - 0.01 for i in range(len(Ls) - 1)), 'sort «الأفتح أولًا»')
    await act(pg, 'search'); await pg.fill('#q', 'E8D8B8'); await pg.wait_for_timeout(600); found = [ (await pg.locator('.grid .cell .h').nth(i).inner_text()) for i in range(await pg.locator('.grid .cell').count()) ]; ok(len(found) >= 1 and all('#E8D8B8' in x for x in found), 'search by code')
    await pg.locator('.grid .cell').first.click(); await pg.wait_for_timeout(400)
    await act(pg, 'menu'); await pg.locator('.sheet [data-m="rename"]').click(); await pg.fill('#pv', 'قماش الكنبة'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(500)
    ok(await pg.locator('h1.hero-name').inner_text() == 'قماش الكنبة', 'colour renamed')
    await act(pg, 'note'); await pg.fill('#pv', 'من محل الأقمشة، ضوء نهار'); await pg.locator('.sheet [data-ok]').click(); await pg.wait_for_timeout(500)
    ok('محل الأقمشة' in await pg.locator('.note-row').inner_text(), 'note saved'); await shot(pg, 'H4_renamed_note')
    await act(pg, 'back'); await act(pg, 'search'); await act(pg, 'settings')
    await pg.locator('[data-act="theme"][data-v="dark"]').click(); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("document.documentElement.dataset.theme") == 'dark', 'dark theme applied'); await shot(pg, 'H3_settings_dark')
    async with pg.expect_download() as dl: await act(pg, 'export')
    path = await (await dl.value).path(); data = json.load(open(path, encoding='utf-8')); ok(data['app'] == 'mirah' and len(data['data']['colors']) == len((await dump(pg))['colors']), 'backup exported with all colours')
    before = {k: len(v) for k, v in (await dump(pg)).items()}
    async with pg.expect_file_chooser() as fc: await act(pg, 'import')
    await (await fc.value).set_files(path); await pg.locator('.sheet [data-c="1"]').click(); await pg.wait_for_timeout(1500)
    ok({k: len(v) for k, v in (await dump(pg)).items()} == before, 'backup imported back intact')
    await pg.locator('[data-act="theme"][data-v="light"]').click(); await pg.wait_for_timeout(200)

async def wf_G(ctx, ok):
    """Recovery: camera denied, unsupported file, storage failure — existing data intact."""
    await ctx.clear_permissions()  # camera permission withdrawn → the browser denies getUserMedia
    pg = await ctx.new_page(); await pg.goto(URL); await ready(pg)
    before = await dump(pg); ok(len(before['colors']) > 0, 'existing data present')
    await act(pg, 'camera'); await pg.wait_for_selector('.cam-msg.err', timeout=10000)
    txt = await pg.locator('.cam-msg').inner_text(); ok('لا يمكن الوصول إلى الكاميرا' in txt and 'اختيار صورة' in txt, 'denied camera explained with image fallback'); await shot(pg, 'G1_denied')
    await act(pg, 'back'); await choose_file(pg, 'image', os.path.join(FIX, 'not-an-image.jpg'))
    ok('غير مدعوم' in await toast(pg), 'unsupported file rejected by content'); await shot(pg, 'G2_unsupported')
    await choose_file(pg, 'image', os.path.join(FIX, 'bands.png')); await pg.wait_for_selector('#stage canvas')
    await pg.evaluate("() => { const o = IDBObjectStore.prototype.put; window.__o = o; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'colors') throw new DOMException('quota', 'QuotaExceededError'); return o.apply(this, a); }; }")
    await act(pg, 'use'); await pg.locator('.sheet [data-cs="new"]').click(); await pg.fill('#ncol', 'لن تُحفظ'); await pg.locator('.sheet [data-cs="create"]').click(); await pg.wait_for_timeout(500)
    ok('مساحة تخزين' in await toast(pg), 'storage failure reported'); await shot(pg, 'G3_quota')
    await pg.evaluate("() => { IDBObjectStore.prototype.put = window.__o; }")
    after = await dump(pg)
    ok({k: len(v) for k, v in after.items()} == {k: len(v) for k, v in before.items()}, 'nothing partial written; existing data intact')
    await pg.keyboard.press('Escape'); await act(pg, 'use'); await pg.locator('.sheet [data-cs="only"]').click(); await pg.wait_for_timeout(500)
    ok(len((await dump(pg))['colors']) == len(before['colors']) + 1, 'saving works again afterwards')
    await pg.close()

FONT_STATE = """async () => { await document.fonts.ready; await document.fonts.load('500 16px "Readex Pro"', 'مرآة'); await document.fonts.load('400 16px "Readex Pro"', 'A#1');
  const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === 'Readex Pro');
  return { faces: faces.length, loaded: faces.filter((f) => f.status === 'loaded').length,
    arabic: document.fonts.check('500 16px "Readex Pro"', 'مرآة'), latin: document.fonts.check('400 16px "Readex Pro"', 'A#1'),
    body: getComputedStyle(document.body).fontFamily, dir: document.documentElement.dir, lang: document.documentElement.lang }; }"""

async def font_checks(browser, ok):
    """Readex Pro is served from the app's own origin (no Google Fonts), loads for Arabic and Latin, and the page stays RTL/Arabic."""
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()  # real CSP enforced (no bypass)
    reqs = []; pg.on('request', lambda r: reqs.append(r.url)); csp = []; pg.on('console', lambda m: csp.append(m.text) if 'Content Security Policy' in m.text else None)
    await pg.goto(URL); await pg.wait_for_selector('html.ready', state='attached', timeout=15000); st = await pg.evaluate(FONT_STATE)  # selector wait: no eval under the real CSP
    ok(st['faces'] >= 2 and st['loaded'] >= 2, f'Readex Pro faces loaded ({st})')
    ok(st['arabic'] and st['latin'], 'Arabic and Latin text render in Readex Pro')
    ok(st['body'].startswith('"Readex Pro"') or st['body'].startswith('Readex Pro'), f'body uses Readex Pro ({st["body"]})')
    ok(st['dir'] == 'rtl' and st['lang'] == 'ar', 'document is Arabic, RTL')
    fonts = [u for u in reqs if '.woff2' in u]
    ok(fonts and all(u.startswith(URL + 'assets/fonts/') for u in fonts), f'font files come from assets/fonts ({fonts})')
    ok(not [u for u in reqs if not (u.startswith(URL) or u.startswith('blob:') or u.startswith('data:'))], 'no request leaves the app origin')
    ok(not csp, f'no CSP violations ({csp[:2]})')
    await pg.screenshot(path=os.path.join(SHOTS, 'T1_typeface.png')); await ctx.close()

async def layout_checks(browser, ok):
    """RTL layout: no horizontal overflow at 320 px, desktop rail at 1280 px, dark theme."""
    for w, h, name in ((320, 640, 'L1_320'), (1280, 800, 'L2_desktop')):
        ctx = await browser.new_context(viewport={'width': w, 'height': h}, bypass_csp=True); pg = await ctx.new_page(); await pg.goto(URL); await ready(pg)
        for t in ('disc', 'cmp', 'lib'):
            await nav(pg, t); sw = await pg.evaluate('document.documentElement.scrollWidth'); ok(sw <= w, f'{w}px {t}: no horizontal overflow ({sw})')
            await shot(pg, f'{name}_{t}')
        await ctx.close()

async def main():
    srv = subprocess.Popen(['node', 'scripts/serve.mjs', '.', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(0.6)
    failed = 0
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, channel=None if CHROME else 'chromium', args=['--no-sandbox', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={os.path.join(FIX, "camera.y4m")}'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, bypass_csp=True, permissions=['camera', 'clipboard-read', 'clipboard-write'])
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            # Failed requests are checked by URL instead: Google Fonts is unreachable from the offline test machine (expected).
            pg.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status >= 400 and 'fonts.g' not in r.url else None)
            await pg.goto(URL); await ready(pg)
            for name, fn in (('A Camera', wf_A), ('B Image extraction', wf_B), ('C Multiple colours', wf_C), ('D Collections', wf_D), ('E Palette', wf_E), ('F Comparison', wf_F), ('H Harmony, boards, settings, backup', wf_H)):
                ok = Check(name)
                try: await fn(pg, ok); RESULTS.append((name, True, ok.n, ''))
                except Exception as e: failed += 1; RESULTS.append((name, False, ok.n, str(e).split('\n')[0])); await shot(pg, 'FAIL_' + name[0])
            for name, fn, arg in (('G Recovery', wf_G, ctx), ('Layout (RTL, 320 px, desktop)', layout_checks, b), ('Typeface (self-hosted Readex Pro, CSP)', font_checks, b)):
                ok = Check(name)
                try: await fn(arg, ok); RESULTS.append((name, True, ok.n, ''))
                except Exception as e: failed += 1; RESULTS.append((name, False, ok.n, str(e).split('\n')[0]))
            real_errs = [e for e in errs if 'quota' not in e.lower() and 'QuotaExceeded' not in e and 'storage' not in e.lower()]
            if real_errs: failed += 1; RESULTS.append(('No unexpected console errors', False, 1, '; '.join(real_errs[:5])))
            else: RESULTS.append(('No unexpected console errors', True, 1, ''))
            await b.close()
    finally: srv.terminate()
    for n, passed, k, msg in RESULTS: print(f"{'PASS' if passed else 'FAIL'}  {n}  ({k} checks){'  — ' + msg if msg else ''}")
    print(f'\n{sum(1 for r in RESULTS if r[1])}/{len(RESULTS)} end-to-end workflows passed')
    json.dump([{'workflow': n, 'pass': p_, 'checks': k, 'message': m} for n, p_, k, m in RESULTS], open(os.path.join(ROOT, 'tests', 'e2e', 'last-run.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    sys.exit(1 if failed else 0)
asyncio.run(main())
