// Repository: every read and write of user data goes through here. The UI never touches IndexedDB directly, so a
// server-backed implementation with the same methods can replace this one later (see docs/ARCHITECTURE.md).
//
// Entities: User · SourceImage · ColorSample · SavedColor · Palette · Collection · CollectionColor · VisualBoard
// Key rules
//  • A SavedColor references exactly one ColorSample (1:1). The sample holds the values and where they came from.
//  • A SourceImage is stored once (deduplicated by SHA-256) and shared by every sample taken from it.
//  • Collections ↔ SavedColors is many-to-many through CollectionColor (id = collectionId|colorId → no duplicates).
//  • Deleting a collection removes only links. Removing a colour from a collection keeps the colour.
//  • Deleting an image keeps every sample's values; samples are marked sourceRemoved.
//  • Deleting a saved colour removes its links and board items; its sample and image are removed only when nothing
//    else (palette, other sample, board) still uses them.
import { openDB, tx, req, StorageError, STORES } from './db.js';
import { colorValues, normalizeHex, deltaEHex, arabicName } from '../core/color.js';

export const LOCAL_USER = 'local';
export const DUP_DELTA_E = 1; // ΔE00 below which a newly discovered colour counts as already in a collection
const uid = (p) => p + '_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const now = () => Date.now();
const all = (store, index, key) => req(index ? store.index(index).getAll(key) : store.getAll());

export class Repo {
  constructor(dbName) { this.dbName = dbName; this.db = null; this.listeners = new Set(); }
  async init() {
    this.db = await openDB(this.dbName);
    await tx(this.db, ['users', 'meta'], 'readwrite', async (s) => {
      if (!(await req(s.users.get(LOCAL_USER)))) s.users.put({ id: LOCAL_USER, createdAt: now() });
      if (!(await req(s.meta.get('schema')))) s.meta.put({ key: 'schema', value: { version: 1, createdAt: now() } });
    });
    return this;
  }
  close() { if (this.db) this.db.close(); this.db = null; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what) { for (const fn of this.listeners) try { fn(what); } catch { /* listener errors never break storage */ } }
  t(names, mode, fn) { return tx(this.db, names, mode, fn); }

  // ---------- settings ----------
  async getSetting(key, fallback) { const r = await this.t(['meta'], 'readonly', (s) => req(s.meta.get('setting:' + key))); return r ? r.value : fallback; }
  async setSetting(key, value) { await this.t(['meta'], 'readwrite', (s) => { s.meta.put({ key: 'setting:' + key, value }); }); }

  // ---------- images ----------
  /** Finds an already-stored copy of an image by content hash. */
  async findImageByHash(hash) { if (!hash) return null; const r = await this.t(['images'], 'readonly', (s) => all(s.images, 'hash', hash)); return r[0] || null; }
  async getImage(id) { if (!id) return null; return this.t(['images'], 'readonly', (s) => req(s.images.get(id))); }
  /** Lightweight list (no original blobs) with how many saved colours each image has. */
  async listImages() {
    return this.t(['images', 'colors'], 'readonly', async (s) => {
      const imgs = await all(s.images), cols = await all(s.colors);
      return imgs.map(({ blob, preview, ...m }) => ({ ...m, colorCount: cols.filter((c) => c.imageId === m.id).length })).sort((a, b) => b.createdAt - a.createdAt);
    });
  }
  /** Builds (but does not write) an image record from a SessionImage produced by media/image.js. */
  imageRecord(si) {
    return { id: uid('img'), ownerId: LOCAL_USER, hash: si.hash, name: si.name || '', type: si.type, size: si.blob.size, width: si.width, height: si.height,
      blob: si.blob, preview: si.previewBlob, previewW: si.previewW, previewH: si.previewH, thumb: si.thumbBlob, method: si.method || 'image', createdAt: now() };
  }
  /** Writes the image once inside an open transaction; returns its id. Reuses an existing copy with the same hash. */
  async _ensureImage(s, si) {
    if (!si) return null;
    if (si.savedId && (await req(s.images.get(si.savedId)))) return si.savedId;
    if (si.hash) { const ex = await all(s.images, 'hash', si.hash); if (ex[0]) return ex[0].id; }
    const rec = this.imageRecord(si); s.images.put(rec); return rec.id;
  }
  /** Stores an image on its own (e.g. added to a visual board). Returns its id; reuses an identical stored copy. */
  async storeImage(si) { const id = await this.t(['images'], 'readwrite', (s) => this._ensureImage(s, si)); si.savedId = id; this.emit('images'); return id; }
  /** Deletes a source image. Saved colours keep their values; their samples are marked sourceRemoved. */
  async deleteImage(id) {
    await this.t(['images', 'samples', 'colors', 'palettes', 'boards'], 'readwrite', async (s) => {
      for (const sm of await all(s.samples, 'imageId', id)) s.samples.put({ ...sm, imageId: null, sourceRemoved: true });
      for (const c of await all(s.colors, 'imageId', id)) s.colors.put({ ...c, imageId: null });
      for (const p of await all(s.palettes, 'imageId', id)) s.palettes.put({ ...p, imageId: null, sourceRemoved: true });
      for (const b of await all(s.boards)) { const items = b.items.filter((i) => !(i.type === 'image' && i.refId === id)); if (items.length !== b.items.length) s.boards.put({ ...b, items, updatedAt: now() }); }
      s.images.delete(id);
    });
    this.emit('images');
  }

  // ---------- samples & saved colours ----------
  /**
   * A Candidate is a discovered colour not yet saved:
   * { hex, method: 'camera'|'image'|'palette'|'manual'|'harmony'|'compare', x?, y?, radius?, image?: SessionImage, imageId?, colorId? }
   */
  sampleRecord(c, imageId) {
    const v = colorValues(c.hex);
    const hasPos = imageId && Number.isFinite(c.x) && Number.isFinite(c.y);
    return { id: uid('smp'), ownerId: LOCAL_USER, ...v, imageId: imageId || null, x: hasPos ? c.x : null, y: hasPos ? c.y : null, radius: c.radius ?? null, method: c.method || 'manual', sourceRemoved: false, createdAt: now() };
  }
  async _findSameSaved(s, imageId, c, hex) {
    // Same image, same point (within 0.2 % of the image) and same value → the same saved colour, don't duplicate it.
    if (!imageId || !Number.isFinite(c.x)) return null;
    for (const col of await all(s.colors, 'imageId', imageId)) {
      if (col.hex !== hex) continue;
      const sm = await req(s.samples.get(col.sampleId));
      if (sm && Math.abs(sm.x - c.x) < 0.002 && Math.abs(sm.y - c.y) < 0.002) return col;
    }
    return null;
  }
  async _saveCandidate(s, c, extra = {}) {
    const hex = normalizeHex(c.hex); if (!hex) throw new StorageError('invalid', 'Invalid colour');
    if (c.colorId) { const ex = await req(s.colors.get(c.colorId)); if (ex) return { color: ex, created: false }; }
    const imageId = c.image ? await this._ensureImage(s, c.image) : (c.imageId || null);
    const same = await this._findSameSaved(s, imageId, c, hex);
    if (same) return { color: same, created: false };
    const sm = this.sampleRecord({ ...c, hex }, imageId); s.samples.put(sm);
    const col = { id: uid('col'), ownerId: LOCAL_USER, sampleId: sm.id, imageId, hex, name: extra.name || arabicName(hex), note: '', createdAt: now(), updatedAt: now() };
    s.colors.put(col);
    return { color: col, created: true, imageId };
  }
  /**
   * Saves a colour (and its image, once) and optionally links it to collections — all in one transaction.
   * opts: { collectionIds?: string[], newCollectionName?: string, name?: string }
   * returns { color, created, collections: [{ id, name, added }] }
   */
  async saveColor(candidate, opts = {}) {
    const out = await this.t(['images', 'samples', 'colors', 'collections', 'collectionColors'], 'readwrite', async (s) => {
      const r = await this._saveCandidate(s, candidate, opts);
      const targets = [];
      if (opts.newCollectionName) targets.push(await this._createCollection(s, opts.newCollectionName));
      for (const id of opts.collectionIds || []) { const c = await req(s.collections.get(id)); if (c) targets.push(c); }
      const collections = [];
      for (const c of targets) collections.push({ id: c.id, name: c.name, added: await this._link(s, c, r.color.id) });
      return { ...r, collections };
    });
    if (candidate.image && out.imageId) candidate.image.savedId = out.imageId;
    this.emit('colors'); return out;
  }
  async getColor(id) {
    return this.t(['colors', 'samples', 'images', 'collections', 'collectionColors'], 'readonly', async (s) => {
      const color = await req(s.colors.get(id)); if (!color) return null;
      const sample = await req(s.samples.get(color.sampleId));
      const image = color.imageId ? await req(s.images.get(color.imageId)) : null;
      const links = await all(s.collectionColors, 'colorId', id);
      const collections = []; for (const l of links) { const c = await req(s.collections.get(l.collectionId)); if (c) collections.push(c); }
      let siblings = [];
      if (image) {
        for (const sib of await all(s.colors, 'imageId', image.id)) {
          if (sib.id === id) continue; const sm = await req(s.samples.get(sib.sampleId)); siblings.push({ ...sib, x: sm && sm.x, y: sm && sm.y });
        }
      }
      return { color, sample, image: image ? stripBlob(image) : null, sourceRemoved: !!(sample && sample.sourceRemoved), collections, siblings };
    });
  }
  async updateColor(id, patch) {
    await this.t(['colors'], 'readwrite', async (s) => {
      const c = await req(s.colors.get(id)); if (!c) throw new StorageError('missing', 'Colour not found');
      const next = { ...c, updatedAt: now() };
      if (patch.name !== undefined) next.name = String(patch.name).trim().slice(0, 80) || arabicName(c.hex);
      if (patch.note !== undefined) next.note = String(patch.note).slice(0, 2000);
      s.colors.put(next);
    });
    this.emit('colors');
  }
  /** opts: { q, sort: 'new'|'old'|'name'|'hue'|'light', filter: 'all'|'source'|'camera'|'image'|'manual' } */
  async listColors(opts = {}) {
    const rows = await this.t(['colors', 'samples'], 'readonly', async (s) => {
      const cols = await all(s.colors), out = [];
      for (const c of cols) { const sm = await req(s.samples.get(c.sampleId)); out.push({ ...c, method: sm ? sm.method : 'manual', hsl: sm ? sm.hsl : [0, 0, 0], x: sm && sm.x, y: sm && sm.y, hasSource: !!c.imageId }); }
      return out;
    });
    const q = (opts.q || '').trim().toLowerCase().replace(/^#/, '');
    let r = rows.filter((c) => !q || c.hex.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.note || '').toLowerCase().includes(q));
    const f = opts.filter || 'all';
    if (f === 'source') r = r.filter((c) => c.hasSource);
    else if (f !== 'all') r = r.filter((c) => c.method === f || (f === 'image' && c.method === 'palette'));
    const sorters = { new: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt, name: (a, b) => a.name.localeCompare(b.name, 'ar'), hue: (a, b) => a.hsl[0] - b.hsl[0], light: (a, b) => b.hsl[2] - a.hsl[2] };
    return r.sort(sorters[opts.sort] || sorters.new);
  }
  /** Deletes saved colours and everything that only existed for them. Returns how many images were removed with them. */
  async deleteColors(ids) {
    const res = await this.t(['colors', 'samples', 'images', 'palettes', 'collectionColors', 'boards'], 'readwrite', async (s) => {
      const imagesToCheck = new Set(), samplesToCheck = [];
      for (const id of ids) {
        const c = await req(s.colors.get(id)); if (!c) continue;
        for (const l of await all(s.collectionColors, 'colorId', id)) s.collectionColors.delete(l.id);
        s.colors.delete(id); samplesToCheck.push(c.sampleId); if (c.imageId) imagesToCheck.add(c.imageId);
      }
      const pals = await all(s.palettes), usedByPal = new Set(pals.flatMap((p) => p.entries.map((e) => e.sampleId)));
      for (const sid of samplesToCheck) if (!usedByPal.has(sid)) s.samples.delete(sid);
      const boards = await all(s.boards);
      for (const b of boards) { const items = b.items.filter((i) => !(i.type === 'color' && ids.includes(i.refId))); if (items.length !== b.items.length) s.boards.put({ ...b, items, updatedAt: now() }); }
      let removedImages = 0;
      for (const imgId of imagesToCheck) {
        const stillColors = (await all(s.colors, 'imageId', imgId)).filter((c) => !ids.includes(c.id)).length;
        const stillPal = pals.some((p) => p.imageId === imgId);
        const stillBoard = boards.some((b) => b.items.some((i) => i.type === 'image' && i.refId === imgId));
        if (!stillColors && !stillPal && !stillBoard) { s.images.delete(imgId); for (const sm of await all(s.samples, 'imageId', imgId)) if (!usedByPal.has(sm.id)) s.samples.delete(sm.id); removedImages++; }
      }
      return { removedImages };
    });
    this.emit('colors'); return res;
  }

  // ---------- collections ----------
  async _createCollection(s, name) {
    name = String(name || '').trim().slice(0, 60);
    if (!name) throw new StorageError('invalid', 'Collection name is empty');
    const ex = await req(s.collections.index('name').get(name));
    if (ex) throw new StorageError('duplicate-name', 'A collection with this name exists');
    const c = { id: uid('cl'), ownerId: LOCAL_USER, name, createdAt: now(), updatedAt: now() }; s.collections.put(c); return c;
  }
  async _link(s, c, colorId) {
    const key = c.id + '|' + colorId;
    if (await req(s.collectionColors.get(key))) return false;
    s.collectionColors.put({ id: key, collectionId: c.id, colorId, addedAt: now() });
    s.collections.put({ ...c, updatedAt: now() }); return true;
  }
  async createCollection(name) { const c = await this.t(['collections'], 'readwrite', (s) => this._createCollection(s, name)); this.emit('collections'); return c; }
  async renameCollection(id, name) {
    await this.t(['collections'], 'readwrite', async (s) => {
      name = String(name || '').trim().slice(0, 60); if (!name) throw new StorageError('invalid', 'Empty name');
      const c = await req(s.collections.get(id)); const ex = await req(s.collections.index('name').get(name));
      if (ex && ex.id !== id) throw new StorageError('duplicate-name', 'A collection with this name exists');
      s.collections.put({ ...c, name, updatedAt: now() });
    });
    this.emit('collections');
  }
  async deleteCollection(id) {
    await this.t(['collections', 'collectionColors', 'boards'], 'readwrite', async (s) => {
      for (const l of await all(s.collectionColors, 'collectionId', id)) s.collectionColors.delete(l.id);
      s.collections.delete(id);
    });
    this.emit('collections');
  }
  async listCollections() {
    return this.t(['collections', 'collectionColors', 'colors'], 'readonly', async (s) => {
      const cols = await all(s.collections), out = [];
      for (const c of cols) {
        const links = (await all(s.collectionColors, 'collectionId', c.id)).sort((a, b) => a.addedAt - b.addedAt);
        const hexes = []; for (const l of links) { const col = await req(s.colors.get(l.colorId)); if (col) hexes.push(col.hex); }
        out.push({ ...c, count: hexes.length, hexes });
      }
      return out.sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }
  async getCollection(id) {
    return this.t(['collections', 'collectionColors', 'colors'], 'readonly', async (s) => {
      const c = await req(s.collections.get(id)); if (!c) return null;
      const links = (await all(s.collectionColors, 'collectionId', id)).sort((a, b) => a.addedAt - b.addedAt);
      const colors = []; for (const l of links) { const col = await req(s.colors.get(l.colorId)); if (col) colors.push(col); }
      return { ...c, colors };
    });
  }
  /** Links existing saved colours. Returns { added, skipped }. */
  async addToCollection(collectionId, colorIds) {
    const r = await this.t(['collections', 'collectionColors', 'colors'], 'readwrite', async (s) => {
      const c = await req(s.collections.get(collectionId)); if (!c) throw new StorageError('missing', 'Collection not found');
      let added = 0, skipped = 0;
      for (const id of colorIds) { if (!(await req(s.colors.get(id)))) { skipped++; continue; } (await this._link(s, c, id)) ? added++ : skipped++; }
      return { added, skipped };
    });
    this.emit('collections'); return r;
  }
  /**
   * Adds a newly discovered colour straight to a collection (saving it first). Near-identical colours already in the
   * collection (ΔE00 < 1) are treated as duplicates and not added. returns { status: 'added'|'duplicate', color }
   */
  async addCandidateToCollection(collectionId, candidate) {
    const coll = await this.getCollection(collectionId); if (!coll) throw new StorageError('missing', 'Collection not found');
    const hex = normalizeHex(candidate.hex);
    const dup = coll.colors.find((c) => c.id === candidate.colorId || deltaEHex(c.hex, hex) < DUP_DELTA_E);
    if (dup) return { status: 'duplicate', color: dup };
    const r = await this.saveColor(candidate, { collectionIds: [collectionId] });
    return { status: r.collections[0] && r.collections[0].added ? 'added' : 'duplicate', color: r.color, created: r.created };
  }
  async removeFromCollection(collectionId, colorId) {
    await this.t(['collections', 'collectionColors'], 'readwrite', async (s) => {
      s.collectionColors.delete(collectionId + '|' + colorId);
      const c = await req(s.collections.get(collectionId)); if (c) s.collections.put({ ...c, updatedAt: now() });
    });
    this.emit('collections');
  }

  // ---------- palettes ----------
  /**
   * { name, kind: 'image'|'harmony', harmonyType?, image?: SessionImage, imageId?, entries: [{ hex, x?, y? }] }
   * Each entry becomes a ColorSample (with its own coordinates) that shares the palette's image.
   */
  async savePalette(p) {
    const out = await this.t(['images', 'samples', 'palettes'], 'readwrite', async (s) => {
      const imageId = p.image ? await this._ensureImage(s, p.image) : (p.imageId || null);
      const entries = p.entries.map((e) => {
        const sm = this.sampleRecord({ hex: e.hex, x: e.x, y: e.y, method: p.kind === 'harmony' ? 'harmony' : 'palette' }, imageId);
        s.samples.put(sm); return { sampleId: sm.id, hex: sm.hex };
      });
      if (!entries.length) throw new StorageError('invalid', 'Palette is empty');
      const rec = { id: uid('pal'), ownerId: LOCAL_USER, name: String(p.name || '').trim().slice(0, 60) || 'لوحة ألوان', kind: p.kind || 'image', harmonyType: p.harmonyType || null, baseHex: p.baseHex || null, imageId, sourceRemoved: false, entries, createdAt: now(), updatedAt: now() };
      s.palettes.put(rec); return { palette: rec, imageId };
    });
    if (p.image && out.imageId) p.image.savedId = out.imageId;
    this.emit('palettes'); return out.palette;
  }
  async listPalettes() { const r = await this.t(['palettes'], 'readonly', (s) => all(s.palettes)); return r.sort((a, b) => b.createdAt - a.createdAt); }
  async getPalette(id) {
    return this.t(['palettes', 'samples', 'images', 'colors'], 'readonly', async (s) => {
      const p = await req(s.palettes.get(id)); if (!p) return null;
      const entries = [];
      for (const e of p.entries) { const sm = await req(s.samples.get(e.sampleId)); const saved = await req(s.colors.index('sampleId').get(e.sampleId)); entries.push({ ...e, x: sm && sm.x, y: sm && sm.y, colorId: saved ? saved.id : null }); }
      const image = p.imageId ? await req(s.images.get(p.imageId)) : null;
      return { ...p, entries, image: image ? stripBlob(image) : null };
    });
  }
  async renamePalette(id, name) {
    await this.t(['palettes'], 'readwrite', async (s) => { const p = await req(s.palettes.get(id)); s.palettes.put({ ...p, name: String(name || '').trim().slice(0, 60) || p.name, updatedAt: now() }); });
    this.emit('palettes');
  }
  async removePaletteEntry(id, sampleId) {
    await this.t(['palettes', 'samples', 'colors'], 'readwrite', async (s) => {
      const p = await req(s.palettes.get(id)); const entries = p.entries.filter((e) => e.sampleId !== sampleId);
      if (!entries.length) throw new StorageError('invalid', 'A palette needs at least one colour');
      s.palettes.put({ ...p, entries, updatedAt: now() });
      if (!(await req(s.colors.index('sampleId').get(sampleId)))) s.samples.delete(sampleId);
    });
    this.emit('palettes');
  }
  async deletePalette(id) {
    await this.t(['palettes', 'samples', 'colors', 'boards'], 'readwrite', async (s) => {
      const p = await req(s.palettes.get(id)); if (!p) return;
      for (const e of p.entries) if (!(await req(s.colors.index('sampleId').get(e.sampleId)))) s.samples.delete(e.sampleId);
      for (const b of await all(s.boards)) { const items = b.items.filter((i) => !(i.type === 'palette' && i.refId === id)); if (items.length !== b.items.length) s.boards.put({ ...b, items, updatedAt: now() }); }
      s.palettes.delete(id);
    });
    this.emit('palettes');
  }
  /** Saves palette entries as saved colours (sharing the palette's samples, so coordinates stay identical). */
  async savePaletteColors(paletteId, sampleIds) {
    const r = await this.t(['palettes', 'samples', 'colors'], 'readwrite', async (s) => {
      const p = await req(s.palettes.get(paletteId)); const ids = [];
      for (const sid of sampleIds) {
        const ex = await req(s.colors.index('sampleId').get(sid)); if (ex) { ids.push(ex.id); continue; }
        const sm = await req(s.samples.get(sid)); if (!sm) continue;
        const col = { id: uid('col'), ownerId: LOCAL_USER, sampleId: sid, imageId: sm.imageId || p.imageId || null, hex: sm.hex, name: arabicName(sm.hex), note: '', createdAt: now(), updatedAt: now() };
        s.colors.put(col); ids.push(col.id);
      }
      return ids;
    });
    this.emit('colors'); return r;
  }

  // ---------- visual boards ----------
  async listBoards() { const r = await this.t(['boards'], 'readonly', (s) => all(s.boards)); return r.sort((a, b) => b.updatedAt - a.updatedAt); }
  async createBoard(title) {
    const b = { id: uid('brd'), ownerId: LOCAL_USER, title: String(title || '').trim().slice(0, 60) || 'لوحة إلهام', items: [], createdAt: now(), updatedAt: now() };
    await this.t(['boards'], 'readwrite', (s) => { s.boards.put(b); }); this.emit('boards'); return b;
  }
  async getBoard(id) {
    return this.t(['boards', 'colors', 'palettes', 'images'], 'readonly', async (s) => {
      const b = await req(s.boards.get(id)); if (!b) return null;
      const items = [];
      for (const it of b.items) {
        if (it.type === 'note') { items.push(it); continue; }
        const store = { color: s.colors, palette: s.palettes, image: s.images }[it.type];
        const ref = await req(store.get(it.refId));
        items.push({ ...it, ref: ref ? (it.type === 'image' ? stripBlob(ref) : ref) : null });
      }
      return { ...b, items };
    });
  }
  async updateBoard(id, mutate) {
    const r = await this.t(['boards'], 'readwrite', async (s) => {
      const b = await req(s.boards.get(id)); if (!b) throw new StorageError('missing', 'Board not found');
      const next = mutate({ ...b, items: b.items.slice() }); next.updatedAt = now(); s.boards.put(next); return next;
    });
    this.emit('boards'); return r;
  }
  renameBoard(id, title) { return this.updateBoard(id, (b) => ({ ...b, title: String(title || '').trim().slice(0, 60) || b.title })); }
  addBoardItem(id, item) { return this.updateBoard(id, (b) => { b.items.push({ id: uid('it'), type: item.type, refId: item.refId || null, text: item.text ? String(item.text).slice(0, 1000) : '' }); return b; }); }
  moveBoardItem(id, itemId, delta) { return this.updateBoard(id, (b) => { const i = b.items.findIndex((x) => x.id === itemId), j = i + delta; if (i >= 0 && j >= 0 && j < b.items.length) [b.items[i], b.items[j]] = [b.items[j], b.items[i]]; return b; }); }
  updateBoardNote(id, itemId, text) { return this.updateBoard(id, (b) => { b.items = b.items.map((x) => (x.id === itemId ? { ...x, text: String(text).slice(0, 1000) } : x)); return b; }); }
  removeBoardItem(id, itemId) { return this.updateBoard(id, (b) => { b.items = b.items.filter((x) => x.id !== itemId); return b; }); }
  async deleteBoard(id) { await this.t(['boards'], 'readwrite', (s) => { s.boards.delete(id); }); this.emit('boards'); }

  // ---------- storage, backup ----------
  async counts() {
    return this.t(['colors', 'palettes', 'collections', 'images', 'boards'], 'readonly', async (s) => ({
      colors: await req(s.colors.count()), palettes: await req(s.palettes.count()), collections: await req(s.collections.count()), images: await req(s.images.count()), boards: await req(s.boards.count()),
    }));
  }
  async estimate() { try { return navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch { return null; } }
  async requestPersistence() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch { return false; } }
  async isPersisted() { try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch { return false; } }
  /** Full backup as a JSON Blob (images embedded as base64). */
  async exportBackup() {
    const dump = await this.t(STORES, 'readonly', async (s) => { const o = {}; for (const n of STORES) o[n] = await all(s[n]); return o; });
    for (const im of dump.images) { im.blob = await blobToDataURL(im.blob); im.preview = await blobToDataURL(im.preview); im.thumb = await blobToDataURL(im.thumb); }
    return new Blob([JSON.stringify({ app: 'mirah', format: 1, exportedAt: new Date().toISOString(), data: dump })], { type: 'application/json' });
  }
  /** Replaces all data with a backup, in one transaction (nothing changes if the file is invalid or storage fails). */
  async importBackup(text) {
    let parsed; try { parsed = JSON.parse(text); } catch { throw new StorageError('invalid-backup', 'Not a JSON file'); }
    if (!parsed || parsed.app !== 'mirah' || parsed.format !== 1 || !parsed.data) throw new StorageError('invalid-backup', 'Not a مرآة backup');
    const d = parsed.data;
    for (const n of STORES) if (!Array.isArray(d[n] || [])) throw new StorageError('invalid-backup', 'Corrupt backup');
    for (const im of d.images || []) { im.blob = dataURLToBlob(im.blob); im.preview = dataURLToBlob(im.preview); im.thumb = dataURLToBlob(im.thumb); }
    await this.t(STORES, 'readwrite', async (s) => {
      for (const n of STORES) await req(s[n].clear());
      for (const n of STORES) for (const r of d[n] || []) s[n].put(r);
    });
    this.emit('all');
  }
  async wipeAll() {
    await this.t(STORES.filter((n) => n !== 'users' && n !== 'meta'), 'readwrite', async (s) => { for (const n of Object.keys(s)) await req(s[n].clear()); });
    this.emit('all');
  }
}

function stripBlob(im) { const { blob, ...rest } = im; return rest; }
function blobToDataURL(b) { if (!b) return Promise.resolve(null); return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); }); }
function dataURLToBlob(u) {
  if (!u) return null; const m = /^data:([^;,]+);base64,(.*)$/.exec(u); if (!m) throw new StorageError('invalid-backup', 'Corrupt image data');
  const bin = atob(m[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: m[1] });
}
