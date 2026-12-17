// مرآة — colour science. Pure functions, no DOM, no dependencies (runs in the browser and in Node tests).
// sRGB (IEC 61966-2-1) ↔ CIE XYZ (D65) ↔ CIELAB (CIE 15:2004, exact ε/κ constants). ΔE00 per Sharma, Wu & Dalal (2005).

export const INK = '#161514';
export const PAPER = '#FFFFFF';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- HEX ----------
const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** Returns a normalised '#RRGGBB' or null. Accepts '3e5a7a', '#3E5A7A', '#abc'. */
export function normalizeHex(input) {
  const m = HEX_RE.exec(String(input ?? '').trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return '#' + h.toUpperCase();
}
export const isHex = (v) => normalizeHex(v) !== null;
export function hexToRgb(hex) {
  const h = normalizeHex(hex);
  if (!h) throw new TypeError('Invalid HEX: ' + hex);
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(Number.isFinite(v) ? v : 0), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// ---------- HSL ----------
/** r,g,b 0–255 → [h 0–360, s 0–100, l 0–100] */
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}
export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
export const hslToHex = (h, s, l) => rgbToHex(...hslToRgb(h, s, l));

// ---------- sRGB transfer ----------
export const srgbToLinear = (c8) => { const c = c8 / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
export const linearToSrgb = (v) => { v = clamp(v, 0, 1); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };

// ---------- XYZ / LAB (D65, 2°) ----------
const WHITE = [0.95047, 1.0, 1.08883];
const EPS = 216 / 24389, KAPPA = 24389 / 27;
export function rgbToXyz(r, g, b) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  return [
    R * 0.4124564 + G * 0.3575761 + B * 0.1804375,
    R * 0.2126729 + G * 0.7151522 + B * 0.0721750,
    R * 0.0193339 + G * 0.1191920 + B * 0.9503041,
  ];
}
export function xyzToLab(x, y, z) {
  const f = (t) => (t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116);
  const fx = f(x / WHITE[0]), fy = f(y / WHITE[1]), fz = f(z / WHITE[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export const rgbToLab = (r, g, b) => xyzToLab(...rgbToXyz(r, g, b));
export function labToXyz(L, a, b) {
  const fy = (L + 16) / 116, fx = a / 500 + fy, fz = fy - b / 200;
  const fx3 = fx ** 3, fz3 = fz ** 3;
  const xr = fx3 > EPS ? fx3 : (116 * fx - 16) / KAPPA;
  const yr = L > KAPPA * EPS ? fy ** 3 : L / KAPPA;
  const zr = fz3 > EPS ? fz3 : (116 * fz - 16) / KAPPA;
  return [xr * WHITE[0], yr * WHITE[1], zr * WHITE[2]];
}
/** LAB → sRGB 0–255 (clipped to gamut). */
export function labToRgb(L, a, b) {
  const [x, y, z] = labToXyz(L, a, b);
  const r = x * 3.2404542 - y * 1.5371385 - z * 0.4985314;
  const g = -x * 0.9692660 + y * 1.8760108 + z * 0.0415560;
  const bb = x * 0.0556434 - y * 0.2040259 + z * 1.0572252;
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(bb)];
}
export const labToHex = (L, a, b) => rgbToHex(...labToRgb(L, a, b));
export const hexToLab = (hex) => rgbToLab(...hexToRgb(hex));
export const hexToHsl = (hex) => rgbToHsl(...hexToRgb(hex));

/** All stored representations of a colour, rounded for storage/display. */
export function colorValues(hex) {
  const h = normalizeHex(hex), rgb = hexToRgb(h), hsl = rgbToHsl(...rgb), lab = rgbToLab(...rgb);
  return { hex: h, rgb, hsl: hsl.map((v) => Math.round(v * 10) / 10), lab: lab.map((v) => Math.round(v * 100) / 100) };
}

// ---------- CIEDE2000 ----------
/** ΔE00 between two LAB triplets (kL = kC = kH = 1). */
export function deltaE2000(lab1, lab2) {
  const [L1, a1, b1] = lab1, [L2, a2, b2] = lab2;
  const rad = Math.PI / 180, p25 = Math.pow(25, 7);
  const Cab = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cab, 7) / (Math.pow(Cab, 7) + p25)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hp = (x, y) => { if (x === 0 && y === 0) return 0; const t = Math.atan2(y, x) / rad; return t < 0 ? t + 360 : t; };
  const h1p = hp(a1p, b1), h2p = hp(a2p, b2);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else hbp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + p25));
  const Sl = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh));
}
export const deltaEHex = (h1, h2) => deltaE2000(hexToLab(h1), hexToLab(h2));

/** Plain-language verdict for a ΔE00 value. */
export function deltaEText(d) {
  if (d < 1) return ['متطابقان تقريبًا', 'لا يظهر فرق واضح بين اللونين.'];
  if (d < 2) return ['فرق بسيط جدًا', 'يظهر الفرق عند وضع اللونين جنبًا إلى جنب.'];
  if (d < 3.5) return ['فرق بسيط', 'يمكن ملاحظة الفرق عند المقارنة المباشرة.'];
  if (d < 5) return ['فرق واضح', 'اللونان متقاربان لكنهما مختلفان.'];
  return ['لونان مختلفان', 'الفرق واضح بين اللونين.'];
}

// ---------- contrast ----------
export function relativeLuminance(hex) { const [r, g, b] = hexToRgb(hex); return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b); }
export function contrastRatio(a, b) { const A = relativeLuminance(a), B = relativeLuminance(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); }
/** Ink or white, whichever has the higher WCAG contrast on the colour. */
export const textOn = (hex) => (contrastRatio(hex, INK) >= contrastRatio(hex, PAPER) ? INK : PAPER);

// ---------- Arabic names ----------
export function arabicName(hex) {
  const [h, s, l] = hexToHsl(hex);
  if (l >= 95) return 'أبيض';
  if (l <= 6) return 'أسود';
  const tint = () => (h < 45 || h >= 330 ? 'دافئ' : h < 70 ? 'مصفرّ' : h < 165 ? 'مخضرّ' : h < 255 ? 'مزرقّ' : 'مائل إلى البنفسجي');
  if (l > 86 && s < 45 && h >= 20 && h < 70) return 'عاجي';
  if (s < 12 || (s < 20 && (l < 16 || l > 78))) {
    const nb = l > 80 ? 'رمادي فاتح' : l > 55 ? 'رمادي' : l > 28 ? 'رمادي داكن' : 'فحمي';
    return s < 4 ? nb : nb + ' ' + tint();
  }
  let base;
  if (h >= 15 && h < 50 && l < 42 && s < 80) base = 'بنّي';
  else if (h >= 25 && h < 58 && l >= 66 && s < 55) base = 'رملي';
  else if (h < 10 || h >= 352) base = 'أحمر';
  else if (h < 24) base = l > 62 ? 'مرجاني' : 'قرميدي';
  else if (h < 40) base = 'برتقالي';
  else if (h < 50) base = 'عنبري';
  else if (h < 64) base = 'أصفر';
  else if (h < 80) base = l < 45 ? 'زيتوني' : 'أصفر مخضرّ';
  else if (h < 150) base = s < 32 && l > 30 ? 'أخضر مريمي' : 'أخضر';
  else if (h < 175) base = 'زمرّدي';
  else if (h < 196) base = 'فيروزي';
  else if (h < 222) base = l < 40 && h < 206 ? 'أزرق بترولي' : l < 52 ? 'أزرق' : 'أزرق سماوي';
  else if (h < 252) base = l < 32 ? 'كحلي' : 'أزرق';
  else if (h < 276) base = 'نيلي';
  else if (h < 300) base = 'بنفسجي';
  else if (h < 330) base = 'أرجواني';
  else base = l > 64 ? 'وردي' : 'توتي';
  if ((base === 'نيلي' || base === 'بنفسجي') && l >= 60) base = 'ليلكي';
  if (base === 'برتقالي' && s < 60 && l >= 42 && l < 66) base = 'بنّي فاتح';
  if ((base === 'أحمر' || base === 'توتي') && l < 40) base = 'عنّابي';
  const fixed = ['بنّي', 'رملي', 'كحلي', 'أخضر مريمي', 'زيتوني', 'أزرق بترولي', 'ليلكي', 'بنّي فاتح', 'عنّابي'];
  const mod = !fixed.includes(base) ? (l >= 74 ? 'فاتح' : l <= 28 ? 'داكن' : '') : '';
  const sat = s < 26 && !fixed.includes(base) ? 'مطفأ' : s > 80 && l > 35 && l < 65 ? 'ناصع' : '';
  return [base, mod, sat].filter(Boolean).join(' ');
}

// ---------- harmony (three approved types) ----------
export const HARMONY_TYPES = [['mono', 'درجات اللون'], ['analog', 'ألوان متقاربة'], ['comp', 'ألوان متباينة']];
/** A near-neutral colour has no meaningful hue (LAB chroma < 5): only «درجات اللون» applies. */
export function isNeutral(hex) { const [, a, b] = hexToLab(hex); return Math.hypot(a, b) < 5; }
export function harmony(hex, type) {
  hex = normalizeHex(hex);
  const [h, s, l] = hexToHsl(hex), rot = (dh) => hslToHex(h + dh, s, l);
  if (type === 'comp') return [hex, rot(180)];          // opposite hue, same S and L
  if (type === 'analog') return [rot(-30), hex, rot(30)]; // ±30°, same S and L
  if (type !== 'mono') throw new RangeError('Unknown harmony type: ' + type);
  // Same H and S; five lightness values 15 apart including the base exactly, kept within L 8–94 (step shrinks at extremes).
  let steps = null;
  for (const start of [-2, -1, -3, 0, -4]) {
    let ok = true;
    for (let j = 0; j < 5; j++) { const v = l + 15 * (start + j); if (start + j !== 0 && (v < 8 || v > 94)) ok = false; }
    if (ok) { steps = [0, 1, 2, 3, 4].map((j) => 15 * (start + j)); break; }
  }
  if (!steps) { const st = l > 50 ? Math.min(15, (l - 8) / 4) : Math.min(15, (94 - l) / 4); steps = [0, 1, 2, 3, 4].map((j) => (l > 50 ? -st * (4 - j) : st * j)); }
  return steps.slice().reverse().map((d) => (d === 0 ? hex : hslToHex(h, s, l + d)));
}

// ---------- formatting ----------
export const fmtRgb = (rgb) => rgb.map((v) => Math.round(v)).join(', ');
export const fmtHsl = (hsl) => `${Math.round(hsl[0])}°, ${Math.round(hsl[1])}%, ${Math.round(hsl[2])}%`;
export const fmtLab = (lab) => lab.map((v) => v.toFixed(1)).join(', ');
export function countColors(n) { if (n === 0) return 'لا توجد ألوان'; if (n === 1) return 'لون واحد'; if (n === 2) return 'لونان'; if (n <= 10) return n + ' ألوان'; return n + ' لونًا'; }
