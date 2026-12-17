// Image intake: validation by content, decoding with EXIF orientation, a working preview for sampling, a thumbnail,
// and a SHA-256 content hash for de-duplication. The original file is kept untouched (stored as-is when saved).
import { validateImage, fitWithin } from '../core/filetype.js';

export const PREVIEW_MAX = 2048; // long side of the working copy used for display and sampling
export const THUMB_MAX = 360;

export class ImageError extends Error { constructor(code) { super(code); this.name = 'ImageError'; this.code = code; } }

/**
 * SessionImage — an image open in the app, not necessarily saved yet.
 * { key, blob (original), type, name, width, height (oriented original size), previewW, previewH,
 *   imageData (preview pixels for sampling), previewBlob, thumbBlob, hash, method, savedId|null }
 */
export async function loadImageFile(file, method = 'image') {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const v = validateImage(file.size, head);
  if (!v.ok) throw new ImageError(v.reason);
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new ImageError('decode'); }
  try { return await fromBitmap(bmp, { blob: file, type: v.type, name: file.name || '', method }); }
  finally { bmp.close && bmp.close(); }
}

/** A frame grabbed from the camera becomes a normal image (JPEG, full sensor resolution). */
export async function fromCanvas(canvas, method = 'camera') {
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new ImageError('encode'))), 'image/jpeg', 0.95));
  const bmp = await createImageBitmap(canvas);
  try { return await fromBitmap(bmp, { blob, type: 'image/jpeg', name: 'camera-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.jpg', method }); }
  finally { bmp.close && bmp.close(); }
}

/** Re-opens a stored SourceImage record (uses its preview; the original stays in storage). */
export async function fromStored(rec) {
  const src = rec.preview || rec.blob;
  if (!src) throw new ImageError('missing');
  const bmp = await createImageBitmap(src);
  const p = draw(bmp, bmp.width, bmp.height);
  bmp.close && bmp.close();
  return { key: rec.id, blob: null, type: rec.type, name: rec.name, width: rec.width, height: rec.height, previewW: p.width, previewH: p.height,
    imageData: p.ctx.getImageData(0, 0, p.width, p.height), previewBlob: rec.preview, thumbBlob: rec.thumb, hash: rec.hash, method: rec.method, savedId: rec.id };
}

async function fromBitmap(bmp, { blob, type, name, method }) {
  const width = bmp.width, height = bmp.height;
  if (!width || !height) throw new ImageError('decode');
  const pv = fitWithin(width, height, PREVIEW_MAX), p = draw(bmp, pv.width, pv.height);
  const imageData = p.ctx.getImageData(0, 0, pv.width, pv.height);
  const previewBlob = await toBlob(p.canvas, 'image/jpeg', 0.92);
  const th = fitWithin(width, height, THUMB_MAX), t = draw(bmp, th.width, th.height);
  const thumbBlob = await toBlob(t.canvas, 'image/jpeg', 0.85);
  const hash = await sha256(blob);
  return { key: 'si_' + Math.random().toString(36).slice(2), blob, type, name, width, height, previewW: pv.width, previewH: pv.height, imageData, previewBlob, thumbBlob, hash, method, savedId: null };
}

function draw(src, w, h) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, 0, 0, w, h);
  return { canvas, ctx, width: w, height: h };
}
function toBlob(canvas, type, q) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality: q });
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new ImageError('encode'))), type, q));
}
async function sha256(blob) {
  try { const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  catch { return null; } // insecure context: no SubtleCrypto → no de-duplication, still works
}
/** Downscaled pixels for palette extraction. */
export function smallCopy(si, max = 200) {
  const s = fitWithin(si.previewW, si.previewH, max);
  const c = Object.assign(document.createElement('canvas'), { width: si.previewW, height: si.previewH });
  c.getContext('2d').putImageData(si.imageData, 0, 0);
  const d = draw(c, s.width, s.height); return d.ctx.getImageData(0, 0, s.width, s.height);
}
