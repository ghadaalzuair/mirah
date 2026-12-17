// Data-layer tests that run in a real browser against real IndexedDB (driven by tests/run_browser_tests.py).
import { Repo } from '../../src/data/repo.js';
import { fromCanvas, loadImageFile } from '../../src/media/image.js';

const results = []; let current = '';
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m || ''} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
async function test(name, fn) { current = name; try { await fn(); results.push({ name, pass: true }); } catch (e) { results.push({ name, pass: false, error: String(e && e.stack || e) }); } }
async function rejects(p, code, m) { try { await p; } catch (e) { ok(!code || e.code === code, `${m || ''} expected code ${code}, got ${e.code} ${e.message}`); return e; } throw new Error((m || '') + ' expected rejection'); }

function canvas(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); paint(x, w, h); return c; }
const twoTone = () => canvas(400, 200, (x) => { x.fillStyle = '#C83C28'; x.fillRect(0, 0, 200, 200); x.fillStyle = '#285AA0'; x.fillRect(200, 0, 200, 200); });

const phase = new URLSearchParams(location.search).get('phase') || '1';
const DB = 'mirah-test';

async function phase1() {
  await new Promise((r) => { const d = indexedDB.deleteDatabase(DB); d.onsuccess = d.onerror = d.onblocked = () => r(); });
  const repo = await new Repo(DB).init();

  await test('saving a colour stores the image once with normalised coordinates', async () => {
    const si = await fromCanvas(twoTone());
    eq([si.width, si.height], [400, 200]);
    const r = await repo.saveColor({ hex: '#C83C28', method: 'camera', x: 0.25, y: 0.5, radius: 2, image: si });
    ok(r.created && r.color.imageId, 'created with image');
    const d = await repo.getColor(r.color.id);
    eq([d.sample.x, d.sample.y], [0.25, 0.5]); eq(d.sample.method, 'camera'); eq(d.image.width, 400); ok(!('blob' in d.image), 'metadata without original blob');
    eq(d.sample.lab.length, 3); eq(d.sample.rgb, [200, 60, 40]); eq(d.color.hex, '#C83C28');
    const r2 = await repo.saveColor({ hex: '#285AA0', method: 'camera', x: 0.75, y: 0.5, image: si });
    eq(r2.color.imageId, r.color.imageId, 'second sample shares the same image');
    eq((await repo.counts()).images, 1, 'image not duplicated');
    const d1 = await repo.getColor(r.color.id); eq(d1.siblings.map((s) => [s.hex, s.x]), [['#285AA0', 0.75]], 'other colours from the same image');
    const again = await repo.saveColor({ hex: '#C83C28', method: 'camera', x: 0.2501, y: 0.5, image: si });
    ok(!again.created && again.color.id === r.color.id, 'same point is not saved twice');
    const original = await repo.getImage(r.color.imageId); ok(original.blob && original.blob.size > 0 && original.preview && original.thumb, 'original + preview + thumbnail stored');
  });
  await test('identical file opened twice is stored once (SHA-256)', async () => {
    const blob = await new Promise((r) => canvas(64, 64, (x) => { x.fillStyle = '#123456'; x.fillRect(0, 0, 64, 64); }).toBlob(r, 'image/png'));
    const f = new File([blob], 'a.png', { type: 'image/png' });
    const a = await loadImageFile(f), b = await loadImageFile(new File([blob], 'copy.png'));
    eq(a.hash, b.hash); const before = (await repo.counts()).images;
    await repo.saveColor({ hex: '#123456', method: 'image', x: 0.5, y: 0.5, image: a });
    await repo.saveColor({ hex: '#123456', method: 'image', x: 0.1, y: 0.1, image: b });
    eq((await repo.counts()).images, before + 1);
  });
  await test('unsupported and corrupt files are rejected by content', async () => {
    const pdf = new File([new TextEncoder().encode('%PDF-1.7 not an image at all')], 'photo.jpg', { type: 'image/jpeg' });
    let e = null; try { await loadImageFile(pdf); } catch (x) { e = x; } eq(e && e.code, 'unsupported');
    const broken = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])], 'b.jpg');
    e = null; try { await loadImageFile(broken); } catch (x) { e = x; } eq(e && e.code, 'decode');
  });
  await test('collections: create, unique names, many-to-many, no duplicates, removal rules', async () => {
    const cl = await repo.createCollection('ملابس'), room = await repo.createCollection('الصالة');
    await rejects(repo.createCollection('ملابس'), 'duplicate-name');
    await rejects(repo.createCollection('   '), 'invalid');
    const colors = await repo.listColors(); const id = colors.find((c) => c.hex === '#C83C28').id;
    colors.splice(colors.findIndex((c) => c.id === id), 1);
    eq(await repo.addToCollection(cl.id, [id, colors[0].id]), { added: 2, skipped: 0 });
    eq(await repo.addToCollection(cl.id, [id]), { added: 0, skipped: 1 }, 'second add is skipped');
    await repo.addToCollection(room.id, [id]);
    const d = await repo.getColor(id); eq(d.collections.map((c) => c.name).sort(), ['الصالة', 'ملابس'].sort(), 'same colour in two collections');
    // newly discovered colour: near-identical (ΔE00 < 1) is a duplicate, a different one is added
    const nearDup = await repo.addCandidateToCollection(cl.id, { hex: '#C93C28', method: 'manual' }); eq(nearDup.status, 'duplicate');
    const fresh = await repo.addCandidateToCollection(cl.id, { hex: '#2F6F5E', method: 'manual' }); eq(fresh.status, 'added');
    eq((await repo.getCollection(cl.id)).colors.length, 3);
    await repo.removeFromCollection(cl.id, id);
    ok(await repo.getColor(id), 'removing from a collection keeps the colour');
    await repo.renameCollection(room.id, 'غرفة الجلوس'); await rejects(repo.renameCollection(room.id, 'ملابس'), 'duplicate-name');
    const n = (await repo.listColors()).length; await repo.deleteCollection(room.id);
    eq((await repo.listColors()).length, n, 'deleting a collection keeps its colours');
    ok(!(await repo.getColor(id)).collections.some((c) => c.id === room.id), 'links removed');
  });
  await test('deleting colours removes links and orphans, keeps shared images', async () => {
    const si = await fromCanvas(canvas(100, 100, (x) => { x.fillStyle = '#AA8844'; x.fillRect(0, 0, 50, 100); x.fillStyle = '#4488AA'; x.fillRect(50, 0, 50, 100); }));
    const a = await repo.saveColor({ hex: '#AA8844', method: 'image', x: 0.2, y: 0.5, image: si });
    const b = await repo.saveColor({ hex: '#4488AA', method: 'image', x: 0.8, y: 0.5, image: si });
    const cl = await repo.createCollection('تجربة الحذف'); await repo.addToCollection(cl.id, [a.color.id, b.color.id]);
    const imgs = (await repo.counts()).images;
    const r1 = await repo.deleteColors([a.color.id]); eq(r1.removedImages, 0, 'image still used by b');
    eq((await repo.getCollection(cl.id)).colors.map((c) => c.id), [b.color.id]);
    ok(await repo.getImage(b.color.imageId), 'shared image kept');
    const r2 = await repo.deleteColors([b.color.id]); eq(r2.removedImages, 1); eq((await repo.counts()).images, imgs - 1);
  });
  await test('deleting a source image keeps colour values and reports it unavailable', async () => {
    const si = await fromCanvas(canvas(50, 50, (x) => { x.fillStyle = '#6A4C93'; x.fillRect(0, 0, 50, 50); }));
    const r = await repo.saveColor({ hex: '#6A4C93', method: 'image', x: 0.5, y: 0.5, image: si });
    await repo.deleteImage(r.color.imageId);
    const d = await repo.getColor(r.color.id);
    ok(d && d.color.hex === '#6A4C93', 'colour preserved'); ok(d.sourceRemoved && !d.image, 'marked as source removed'); eq(d.sample.lab.length, 3);
  });
  await test('palettes keep their image, per-colour coordinates, and saved colours share samples', async () => {
    const si = await fromCanvas(twoTone());
    const p = await repo.savePalette({ name: 'ألوان التجربة', kind: 'image', image: si, entries: [{ hex: '#C83C28', x: 0.1, y: 0.4 }, { hex: '#285AA0', x: 0.9, y: 0.6 }] });
    const g = await repo.getPalette(p.id);
    ok(g.image && g.imageId, 'image reference'); eq(g.entries.map((e) => [e.hex, e.x, e.y]), [['#C83C28', 0.1, 0.4], ['#285AA0', 0.9, 0.6]]);
    const ids = await repo.savePaletteColors(p.id, [g.entries[1].sampleId]);
    const c = await repo.getColor(ids[0]); eq([c.sample.x, c.sample.y], [0.9, 0.6]); eq(c.color.imageId, g.imageId);
    await repo.renamePalette(p.id, 'اسم جديد'); eq((await repo.getPalette(p.id)).name, 'اسم جديد');
    await repo.removePaletteEntry(p.id, g.entries[0].sampleId); eq((await repo.getPalette(p.id)).entries.length, 1);
    await rejects(repo.removePaletteEntry(p.id, g.entries[1].sampleId), 'invalid', 'last colour cannot be removed');
    await repo.deletePalette(p.id); ok(!(await repo.getPalette(p.id)), 'palette deleted');
    ok((await repo.getColor(ids[0])).sample, 'saved colour keeps its sample after palette deletion');
    const h = await repo.savePalette({ name: 'تناسق', kind: 'harmony', harmonyType: 'analog', baseHex: '#3E5A7A', entries: [{ hex: '#3E787A' }, { hex: '#3E5A7A' }] });
    eq((await repo.getPalette(h.id)).imageId, null);
  });
  await test('visual boards: create, add mixed items, reorder, edit note, remove, delete', async () => {
    const b = await repo.createBoard('إطلالة شتوية');
    const col = (await repo.listColors())[0], pal = (await repo.listPalettes())[0], img = (await repo.listImages())[0];
    await repo.addBoardItem(b.id, { type: 'image', refId: img.id }); await repo.addBoardItem(b.id, { type: 'color', refId: col.id });
    await repo.addBoardItem(b.id, { type: 'palette', refId: pal.id }); await repo.addBoardItem(b.id, { type: 'note', text: 'معطف صوف' });
    let g = await repo.getBoard(b.id); eq(g.items.map((i) => i.type), ['image', 'color', 'palette', 'note']); ok(g.items.every((i) => i.type === 'note' || i.ref), 'refs resolved');
    await repo.moveBoardItem(b.id, g.items[3].id, -1); g = await repo.getBoard(b.id); eq(g.items.map((i) => i.type), ['image', 'color', 'note', 'palette']);
    await repo.updateBoardNote(b.id, g.items[2].id, 'معطف صوف رمادي'); await repo.removeBoardItem(b.id, g.items[0].id);
    g = await repo.getBoard(b.id); eq(g.items.length, 3); eq(g.items[1].text, 'معطف صوف رمادي');
    await repo.renameBoard(b.id, 'شتاء'); eq((await repo.getBoard(b.id)).title, 'شتاء');
    const tmp = await repo.createBoard('مؤقتة'); await repo.deleteBoard(tmp.id); ok(!(await repo.getBoard(tmp.id)));
  });
  await test('storage failure (quota) aborts the whole save — nothing partial is written', async () => {
    const before = await repo.counts(); const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) { if (this.name === 'colors') throw new DOMException('Quota exceeded', 'QuotaExceededError'); return orig.apply(this, a); };
    try {
      const si = await fromCanvas(canvas(30, 30, (x) => { x.fillStyle = '#0F0'; x.fillRect(0, 0, 30, 30); }));
      await rejects(repo.saveColor({ hex: '#00FF00', method: 'image', x: 0.5, y: 0.5, image: si }, { newCollectionName: 'لن تُنشأ' }), 'quota');
    } finally { IDBObjectStore.prototype.put = orig; }
    eq(await repo.counts(), before, 'no image, sample, colour or collection written');
    ok(!(await repo.listCollections()).some((c) => c.name === 'لن تُنشأ'));
  });
  await test('backup export → wipe → import restores everything, invalid files change nothing', async () => {
    const before = await repo.counts(); const blob = await repo.exportBackup(); const text = await blob.text();
    await rejects(repo.importBackup('{"app":"other"}'), 'invalid-backup'); eq(await repo.counts(), before);
    await repo.wipeAll(); eq((await repo.counts()).colors, 0);
    await repo.importBackup(text); eq(await repo.counts(), before);
    const c = (await repo.listColors()).find((x) => x.hasSource); const d = await repo.getColor(c.id); ok(d.image, 'image restored'); ok((await repo.getImage(d.image.id)).blob.size > 0, 'original bytes restored');
  });
  // leave known data for the persistence check after reload
  await test('prepare persistence check', async () => {
    const cl = await repo.createCollection('بعد إعادة التحميل');
    const si = await fromCanvas(twoTone());
    await repo.saveColor({ hex: '#285AA0', method: 'image', x: 0.7, y: 0.3, image: si }, { collectionIds: [cl.id] });
    localStorage.setItem('mirah-test-expect', JSON.stringify(await repo.counts()));
  });
  repo.close();
}
async function phase2() {
  const repo = await new Repo(DB).init();
  await test('data survives a full page reload (IndexedDB persistence)', async () => {
    eq(await repo.counts(), JSON.parse(localStorage.getItem('mirah-test-expect')));
    const cl = (await repo.listCollections()).find((c) => c.name === 'بعد إعادة التحميل'); ok(cl && cl.count === 1, 'collection intact');
    const col = (await repo.getCollection(cl.id)).colors[0]; const d = await repo.getColor(col.id);
    eq([d.sample.x, d.sample.y], [0.7, 0.3]); ok(d.image && d.image.width === 400, 'image reference intact');
  });
  repo.close();
}
(phase === '1' ? phase1() : phase2()).catch((e) => results.push({ name: 'runner:' + current, pass: false, error: String(e && e.stack || e) })).finally(() => { window.__results = results; });
