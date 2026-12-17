import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, denormalize, sampleAt, sampleNormalized } from '../../src/core/sampling.js';
import { extractPalette } from '../../src/core/palette.js';
import { sniffImageType, validateImage, fitWithin, MAX_IMAGE_BYTES } from '../../src/core/filetype.js';
import { deltaEHex } from '../../src/core/color.js';

function img(w, h, fill) { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fill(x, y), i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = c[3] ?? 255; } return { data, width: w, height: h }; }

test('normalised coordinates survive any display size', () => {
  const { x, y } = normalize(300, 120, 1000, 400);
  assert.equal(x, 300.5 / 1000); assert.equal(y, 120.5 / 400);
  assert.deepEqual(denormalize(x, y, 1000, 400), { px: 300, py: 120 });            // round trip, same size
  assert.deepEqual(denormalize(x, y, 500, 200), { px: 150, py: 60 });              // half-size preview → same spot
  assert.deepEqual(denormalize(x, y, 4000, 1600), { px: 1202, py: 482 });          // 4× original → same spot
  for (let p = 0; p < 997; p += 13) assert.equal(denormalize(normalize(p, 0, 997, 1).x, 0.5, 997, 1).px, p);
  assert.deepEqual(denormalize(1, 1, 10, 10), { px: 9, py: 9 });                   // clamped at the edge
  assert.throws(() => normalize(1, 1, 0, 10), RangeError);
});
test('sampling averages a 5×5 window in linear light and clips at edges', () => {
  const half = img(10, 10, (x) => (x < 5 ? [0, 0, 0] : [255, 255, 255]));
  assert.equal(sampleAt(half, 1, 5).hex, '#000000');
  assert.equal(sampleAt(half, 8, 5).hex, '#FFFFFF');
  // window x 3..7 → 2 black + 3 white columns → linear mean 0.6 → sRGB 203 (not the gamma-space mean 153)
  assert.deepEqual(sampleAt(half, 5, 5).rgb, [203, 203, 203]);
  assert.equal(sampleAt(half, 0, 0).hex, '#000000');
  const transparent = img(4, 4, () => [10, 20, 30, 0]); assert.equal(sampleAt(transparent, 2, 2), null);
  const grad = img(100, 50, (x) => [x * 2, 100, 50]);
  assert.deepEqual(sampleNormalized(grad, 0.505, 0.5, 0).rgb, [100, 100, 50]);
});
test('palette extraction finds the real colours of a 3-colour image, ordered by area, with locations', () => {
  const A = [200, 60, 40], B = [40, 90, 160], Cc = [230, 220, 200];
  const im = img(60, 40, (x) => (x < 30 ? A : x < 50 ? B : Cc));
  const p = extractPalette(im, 3);
  assert.equal(p.length, 3);
  assert.ok(deltaEHex(p[0].hex, '#C83C28') < 1, p[0].hex); assert.ok(p[0].share > 0.49 && p[0].share < 0.51);
  assert.ok(deltaEHex(p[1].hex, '#285AA0') < 1, p[1].hex);
  assert.ok(deltaEHex(p[2].hex, '#E6DCC8') < 1, p[2].hex);
  assert.ok(p[0].x < 0.5 && p[1].x > 0.5 && p[1].x < 50 / 60 && p[2].x > 50 / 60, 'locations fall inside each region');
  assert.deepEqual(extractPalette(im, 3).map((c) => c.hex), p.map((c) => c.hex), 'deterministic');
});
test('palette extraction: k larger than distinct colours merges duplicates; ignores transparent; noise robust', () => {
  const two = img(20, 20, (x) => (x < 10 ? [0, 0, 0] : [255, 255, 255]));
  assert.equal(extractPalette(two, 8).length, 2);
  assert.deepEqual(extractPalette(img(5, 5, () => [1, 2, 3, 0]), 4), []);
  let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const noisy = img(80, 80, (x, y) => { const b = y < 40 ? [180, 40, 60] : [30, 140, 90]; return b.map((v) => Math.max(0, Math.min(255, v + Math.round((rnd() - 0.5) * 16)))); });
  const p = extractPalette(noisy, 2);
  assert.equal(p.length, 2); assert.ok(p.some((c) => deltaEHex(c.hex, '#B4283C') < 3)); assert.ok(p.some((c) => deltaEHex(c.hex, '#1E8C5A') < 3));
});
test('file validation uses magic bytes, not names', () => {
  const b = (arr) => Uint8Array.from([...arr, ...new Array(16).fill(0)]);
  assert.equal(sniffImageType(b([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffImageType(b([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(sniffImageType(b([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), 'image/webp');
  assert.equal(sniffImageType(b([0x47, 0x49, 0x46, 0x38])), null, 'GIF not supported');
  assert.equal(sniffImageType(b([0x25, 0x50, 0x44, 0x46])), null, 'PDF renamed .jpg rejected');
  assert.equal(sniffImageType(new Uint8Array(3)), null);
  assert.deepEqual(validateImage(0, b([0xff, 0xd8, 0xff])), { ok: false, reason: 'empty' });
  assert.deepEqual(validateImage(MAX_IMAGE_BYTES + 1, b([0xff, 0xd8, 0xff])), { ok: false, reason: 'too-large' });
  assert.deepEqual(validateImage(1000, b([0xff, 0xd8, 0xff])), { ok: true, type: 'image/jpeg' });
  assert.deepEqual(fitWithin(4000, 3000, 2048), { width: 2048, height: 1536, scale: 0.512 });
  assert.deepEqual(fitWithin(800, 600, 2048), { width: 800, height: 600, scale: 1 });
});
