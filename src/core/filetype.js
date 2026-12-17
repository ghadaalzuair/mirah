// Image validation by actual content (magic bytes), not by file name or the browser-reported MIME type.
export const MAX_IMAGE_BYTES = 40 * 1024 * 1024; // 40 MB
export const SUPPORTED = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

/** @param bytes Uint8Array of at least the first 16 bytes. @returns 'image/jpeg' | 'image/png' | 'image/webp' | null */
export function sniffImageType(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}
/** Validation result for a File/Blob-like { size } plus its first bytes. */
export function validateImage(size, bytes) {
  if (!size) return { ok: false, reason: 'empty' };
  if (size > MAX_IMAGE_BYTES) return { ok: false, reason: 'too-large' };
  const type = sniffImageType(bytes);
  if (!type) return { ok: false, reason: 'unsupported' };
  return { ok: true, type };
}
/** Downscaled size that keeps the aspect ratio and fits within `max` on the long side. */
export function fitWithin(w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)), scale: s };
}
