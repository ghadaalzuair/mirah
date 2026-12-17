// Pixel sampling and coordinate normalisation. Works on any ImageData-like { data, width, height } (RGBA, 8-bit).
import { srgbToLinear, linearToSrgb, rgbToHex } from './color.js';

/** Pixel position → normalised [0,1] coordinates (centre of the pixel). x = (px + .5) / width. */
export function normalize(px, py, width, height) {
  if (!(width > 0 && height > 0)) throw new RangeError('Image size must be positive');
  return { x: clamp01((px + 0.5) / width), y: clamp01((py + 0.5) / height) };
}
/** Normalised coordinates → integer pixel inside an image of the given size. */
export function denormalize(x, y, width, height) {
  return { px: Math.min(width - 1, Math.max(0, Math.floor(x * width))), py: Math.min(height - 1, Math.max(0, Math.floor(y * height))) };
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Average colour of a square window centred on (px, py), computed in linear light (physically correct averaging),
 * clipped at the image edges. radius 2 → 5×5 window. Fully transparent pixels are ignored.
 */
export function sampleAt(img, px, py, radius = 2) {
  const { data, width, height } = img;
  px = Math.round(px); py = Math.round(py);
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.max(0, py - radius); y <= Math.min(height - 1, py + radius); y++) {
    for (let x = Math.max(0, px - radius); x <= Math.min(width - 1, px + radius); x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      r += srgbToLinear(data[i]); g += srgbToLinear(data[i + 1]); b += srgbToLinear(data[i + 2]); n++;
    }
  }
  if (!n) return null;
  const rgb = [linearToSrgb(r / n), linearToSrgb(g / n), linearToSrgb(b / n)].map(Math.round);
  return { hex: rgbToHex(...rgb), rgb };
}
/** Sample at normalised coordinates. */
export function sampleNormalized(img, x, y, radius = 2) {
  const { px, py } = denormalize(x, y, img.width, img.height);
  return sampleAt(img, px, py, radius);
}
