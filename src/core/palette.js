// Representative colour extraction: k-means clustering in CIELAB (perceptually uniform), k-means++ seeding with a
// fixed-seed PRNG so the same image always yields the same palette. Each result carries the normalised position of the
// pixel closest to its cluster centre, so the colour can be shown where it occurs in the photograph.
import { srgbToLinear, rgbToHex, labToRgb, deltaE2000, xyzToLab } from './color.js';

function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Lookup for speed: 8-bit sRGB → linear
const LIN = new Float64Array(256); for (let i = 0; i < 256; i++) LIN[i] = srgbToLinear(i);
function rgb8ToLab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  return xyzToLab(R * 0.4124564 + G * 0.3575761 + B * 0.1804375, R * 0.2126729 + G * 0.7151522 + B * 0.0721750, R * 0.0193339 + G * 0.1191920 + B * 0.9503041);
}

/**
 * @param img ImageData-like { data, width, height }. Callers should pass a downscaled copy (≈ 200 px on the long side).
 * @param k number of colours (2–12)
 * @returns [{ hex, rgb, lab, share (0–1), x, y }] sorted by share, near-duplicates (ΔE00 < 3) merged.
 */
export function extractPalette(img, k = 6, { maxIter = 24, seed = 7, minAlpha = 125 } = {}) {
  k = Math.max(2, Math.min(12, Math.round(k)));
  const { data, width, height } = img;
  const pts = [], pos = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < minAlpha) continue;
    pts.push(rgb8ToLab(data[i], data[i + 1], data[i + 2])); pos.push(y * width + x);
  }
  const N = pts.length;
  if (!N) return [];
  const rand = mulberry32(seed), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // k-means++ seeding
  const C = [pts[Math.floor(rand() * N)].slice()];
  const dist = new Float64Array(N).fill(Infinity);
  while (C.length < k) {
    let sum = 0; const last = C[C.length - 1];
    for (let i = 0; i < N; i++) { const d = d2(pts[i], last); if (d < dist[i]) dist[i] = d; sum += dist[i]; }
    if (sum === 0) break; // fewer distinct colours than k
    let t = rand() * sum, j = 0;
    for (; j < N - 1; j++) { t -= dist[j]; if (t <= 0) break; }
    C.push(pts[j].slice());
  }
  const K = C.length, assign = new Int32Array(N);
  for (let it = 0; it < maxIter; it++) {
    let moved = 0;
    for (let i = 0; i < N; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < K; c++) { const d = d2(pts[i], C[c]); if (d < bd) { bd = d; best = c; } }
      if (assign[i] !== best || it === 0) { assign[i] = best; moved++; }
    }
    const S = Array.from({ length: K }, () => [0, 0, 0, 0]);
    for (let i = 0; i < N; i++) { const s = S[assign[i]], p = pts[i]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    for (let c = 0; c < K; c++) if (S[c][3]) C[c] = [S[c][0] / S[c][3], S[c][1] / S[c][3], S[c][2] / S[c][3]];
    if (it > 0 && moved === 0) break;
  }
  // Build results: count, closest pixel to the centre (its position is where the colour "is" in the photo)
  const res = C.map((lab) => ({ lab, n: 0, bi: -1, bd: Infinity }));
  for (let i = 0; i < N; i++) { const r = res[assign[i]]; r.n++; const d = d2(pts[i], r.lab); if (d < r.bd) { r.bd = d; r.bi = i; } }
  let out = res.filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  // Merge near-duplicates (perceptually indistinguishable clusters)
  const merged = [];
  for (const r of out) {
    const m = merged.find((q) => deltaE2000(q.lab, r.lab) < 3);
    if (m) m.n += r.n; else merged.push(r);
  }
  return merged.map((r) => {
    const rgb = labToRgb(...r.lab).map(Math.round), p = pos[r.bi];
    return { hex: rgbToHex(...rgb), rgb, lab: r.lab.map((v) => Math.round(v * 100) / 100), share: r.n / N, x: ((p % width) + 0.5) / width, y: (Math.floor(p / width) + 0.5) / height };
  });
}
