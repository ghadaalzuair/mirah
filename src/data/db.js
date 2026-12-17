// IndexedDB access: schema, migrations and a transaction helper. All persistent data lives here.
export const DB_NAME = 'mirah';
export const DB_VERSION = 1;

/** Schema migrations. Each entry upgrades from (index) to (index + 1). Never edit a released migration; append. */
const MIGRATIONS = [
  // v0 → v1: initial relational schema
  (db) => {
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('users', { keyPath: 'id' });
    const images = db.createObjectStore('images', { keyPath: 'id' });
    images.createIndex('hash', 'hash'); images.createIndex('createdAt', 'createdAt');
    const samples = db.createObjectStore('samples', { keyPath: 'id' });
    samples.createIndex('imageId', 'imageId'); samples.createIndex('createdAt', 'createdAt');
    const colors = db.createObjectStore('colors', { keyPath: 'id' });
    colors.createIndex('sampleId', 'sampleId', { unique: true }); colors.createIndex('createdAt', 'createdAt'); colors.createIndex('imageId', 'imageId');
    const palettes = db.createObjectStore('palettes', { keyPath: 'id' });
    palettes.createIndex('imageId', 'imageId'); palettes.createIndex('createdAt', 'createdAt');
    const cols = db.createObjectStore('collections', { keyPath: 'id' });
    cols.createIndex('name', 'name', { unique: true }); cols.createIndex('updatedAt', 'updatedAt');
    const cc = db.createObjectStore('collectionColors', { keyPath: 'id' }); // id = collectionId + '|' + colorId → no duplicates by construction
    cc.createIndex('collectionId', 'collectionId'); cc.createIndex('colorId', 'colorId');
    const boards = db.createObjectStore('boards', { keyPath: 'id' });
    boards.createIndex('updatedAt', 'updatedAt');
  },
];
export const STORES = ['meta', 'users', 'images', 'samples', 'colors', 'palettes', 'collections', 'collectionColors', 'boards'];

export function openDB(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new StorageError('unsupported', 'IndexedDB is not available'));
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = (e) => { const db = req.result; for (let v = e.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](db, req.transaction); };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
    req.onerror = () => reject(wrapError(req.error));
    req.onblocked = () => reject(new StorageError('blocked', 'Database upgrade blocked by another open tab'));
  });
}

export class StorageError extends Error {
  constructor(code, message, cause) { super(message); this.name = 'StorageError'; this.code = code; this.cause = cause; }
}
export function wrapError(err) {
  if (err instanceof StorageError) return err;
  const n = err && err.name;
  if (n === 'QuotaExceededError' || (err && /quota/i.test(err.message || ''))) return new StorageError('quota', 'Storage quota exceeded', err);
  if (n === 'ConstraintError') return new StorageError('constraint', err.message, err);
  return new StorageError('failed', (err && err.message) || 'Storage operation failed', err);
}

export const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

/**
 * Runs fn(stores) inside ONE transaction. Resolves with fn's result only after the transaction commits; if anything
 * throws or a request fails, the whole transaction aborts and nothing is written (all-or-nothing saving).
 * fn may only await IndexedDB requests (via `req`) — never other async work, or the transaction would auto-commit.
 */
export function tx(db, names, mode, fn) {
  return new Promise((resolve, reject) => {
    let t, result, failed = null;
    try { t = db.transaction(names, mode); } catch (e) { return reject(wrapError(e)); }
    const stores = {}; for (const n of names) stores[n] = t.objectStore(n);
    t.oncomplete = () => (failed ? reject(failed) : resolve(result));
    t.onabort = () => reject(wrapError(failed || t.error || new Error('Transaction aborted')));
    t.onerror = (e) => { failed = failed || t.error || (e.target && e.target.error); };
    Promise.resolve().then(() => fn(stores, t)).then((r) => { result = r; }, (e) => { failed = e; try { t.abort(); } catch { /* already finished */ } });
  });
}
