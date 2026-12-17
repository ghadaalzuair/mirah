import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../src/core/color.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b} ± ${tol}, got ${a}`);

// Sharma, Wu & Dalal (2005), "The CIEDE2000 color-difference formula: implementation notes, supplementary test data,
// and mathematical observations" — all 34 pairs (L1 a1 b1 L2 a2 b2 ΔE00), from ciede2000testdata.txt.
const SHARMA = `50.0000 2.6772 -79.7751 50.0000 0.0000 -82.7485 2.0425
50.0000 3.1571 -77.2803 50.0000 0.0000 -82.7485 2.8615
50.0000 2.8361 -74.0200 50.0000 0.0000 -82.7485 3.4412
50.0000 -1.3802 -84.2814 50.0000 0.0000 -82.7485 1.0000
50.0000 -1.1848 -84.8006 50.0000 0.0000 -82.7485 1.0000
50.0000 -0.9009 -85.5211 50.0000 0.0000 -82.7485 1.0000
50.0000 0.0000 0.0000 50.0000 -1.0000 2.0000 2.3669
50.0000 -1.0000 2.0000 50.0000 0.0000 0.0000 2.3669
50.0000 2.4900 -0.0010 50.0000 -2.4900 0.0009 7.1792
50.0000 2.4900 -0.0010 50.0000 -2.4900 0.0010 7.1792
50.0000 2.4900 -0.0010 50.0000 -2.4900 0.0011 7.2195
50.0000 2.4900 -0.0010 50.0000 -2.4900 0.0012 7.2195
50.0000 -0.0010 2.4900 50.0000 0.0009 -2.4900 4.8045
50.0000 -0.0010 2.4900 50.0000 0.0010 -2.4900 4.8045
50.0000 -0.0010 2.4900 50.0000 0.0011 -2.4900 4.7461
50.0000 2.5000 0.0000 50.0000 0.0000 -2.5000 4.3065
50.0000 2.5000 0.0000 73.0000 25.0000 -18.0000 27.1492
50.0000 2.5000 0.0000 61.0000 -5.0000 29.0000 22.8977
50.0000 2.5000 0.0000 56.0000 -27.0000 -3.0000 31.9030
50.0000 2.5000 0.0000 58.0000 24.0000 15.0000 19.4535
50.0000 2.5000 0.0000 50.0000 3.1736 0.5854 1.0000
50.0000 2.5000 0.0000 50.0000 3.2972 0.0000 1.0000
50.0000 2.5000 0.0000 50.0000 1.8634 0.5757 1.0000
50.0000 2.5000 0.0000 50.0000 3.2592 0.3350 1.0000
60.2574 -34.0099 36.2677 60.4626 -34.1751 39.4387 1.2644
63.0109 -31.0961 -5.8663 62.8187 -29.7946 -4.0864 1.2630
61.2901 3.7196 -5.3901 61.4292 2.2480 -4.9620 1.8731
35.0831 -44.1164 3.7933 35.0232 -40.0716 1.5901 1.8645
22.7233 20.0904 -46.6940 23.0331 14.9730 -42.5619 2.0373
36.4612 47.8580 18.3852 36.2715 50.5065 21.2231 1.4146
90.8027 -2.0831 1.4410 91.1528 -1.6435 0.0447 1.4441
90.9257 -0.5406 -0.9208 88.6381 -0.8985 -0.7239 1.5381
6.7747 -0.2908 -2.4247 5.8714 -0.0985 -2.2286 0.6377
2.0776 0.0795 -1.1350 0.9033 -0.0636 -0.5514 0.9082`.split('\n').map((l) => l.trim().split(/\s+/).map(Number));

test('CIEDE2000 matches all 34 Sharma reference pairs to 4 decimals', () => {
  assert.equal(SHARMA.length, 34);
  SHARMA.forEach((r, i) => near(C.deltaE2000(r.slice(0, 3), r.slice(3, 6)), r[6], 0.00005 + 1e-9, `pair ${i + 1}`));
});
test('CIEDE2000 is symmetric and zero for identical colours', () => {
  SHARMA.forEach((r) => near(C.deltaE2000(r.slice(3, 6), r.slice(0, 3)), r[6], 0.00005 + 1e-9));
  assert.equal(C.deltaE2000([50, 10, 10], [50, 10, 10]), 0);
});

test('HEX validation and normalisation', () => {
  assert.equal(C.normalizeHex('3e5a7a'), '#3E5A7A');
  assert.equal(C.normalizeHex('#abc'), '#AABBCC');
  assert.equal(C.normalizeHex('  #FFFFFF '), '#FFFFFF');
  for (const bad of ['', '#12', '#12345', '#1234567', 'ggg', '#GGGGGG', null, undefined, 'rgb(1,2,3)']) assert.equal(C.normalizeHex(bad), null, String(bad));
  assert.throws(() => C.hexToRgb('nope'), TypeError);
});
test('RGB ↔ HEX round trip for every channel value', () => {
  for (let v = 0; v < 256; v++) { const h = C.rgbToHex(v, 255 - v, (v * 7) % 256); assert.deepEqual(C.hexToRgb(h), [v, 255 - v, (v * 7) % 256]); }
  assert.equal(C.rgbToHex(300, -5, 127.6), '#FF0080');
});
test('RGB → HSL known values', () => {
  assert.deepEqual(C.rgbToHsl(255, 0, 0), [0, 100, 50]);
  assert.deepEqual(C.rgbToHsl(0, 255, 0), [120, 100, 50]);
  assert.deepEqual(C.rgbToHsl(0, 0, 255), [240, 100, 50]);
  assert.deepEqual(C.rgbToHsl(128, 128, 128).map((v) => Math.round(v * 10) / 10), [0, 0, 50.2]);
  const [h, s, l] = C.rgbToHsl(62, 90, 122); near(h, 212, 0.01); near(s, 32.6, 0.05); near(l, 36.1, 0.05);
});
test('HSL → RGB round trip within 1 step', () => {
  for (let i = 0; i < 500; i++) {
    const rgb = [(i * 37) % 256, (i * 91) % 256, (i * 53) % 256];
    const back = C.hslToRgb(...C.rgbToHsl(...rgb)).map(Math.round);
    rgb.forEach((v, k) => near(back[k], v, 1));
  }
});
test('sRGB → CIELAB (D65) reference values', () => {
  const cases = [
    [[255, 255, 255], [100, 0, 0]], [[0, 0, 0], [0, 0, 0]],
    [[255, 0, 0], [53.2408, 80.0925, 67.2032]], [[0, 255, 0], [87.7347, -86.1827, 83.1793]],
    [[0, 0, 255], [32.2970, 79.1875, -107.8602]], [[128, 128, 128], [53.5850, 0, 0]],
  ];
  for (const [rgb, lab] of cases) C.rgbToLab(...rgb).forEach((v, i) => near(v, lab[i], 0.01, `${rgb} [${i}]`));
});
test('LAB → RGB inverts RGB → LAB', () => {
  for (let i = 0; i < 400; i++) {
    const rgb = [(i * 13) % 256, (i * 29) % 256, (i * 71) % 256];
    C.labToRgb(...C.rgbToLab(...rgb)).forEach((v, k) => near(Math.round(v), rgb[k], 1));
  }
});
test('colorValues returns consistent stored representations', () => {
  const v = C.colorValues('#3e5a7a');
  assert.equal(v.hex, '#3E5A7A'); assert.deepEqual(v.rgb, [62, 90, 122]); assert.equal(v.lab.length, 3); assert.equal(v.hsl.length, 3);
});
test('harmony: types, counts, exact base, hue relations', () => {
  const base = '#3E5A7A', H = C.hexToHsl(base)[0];
  assert.deepEqual(C.HARMONY_TYPES.map((t) => t[0]), ['mono', 'analog', 'comp']);
  const comp = C.harmony(base, 'comp'); assert.equal(comp.length, 2); assert.equal(comp[0], base);
  near(((C.hexToHsl(comp[1])[0] - H + 360) % 360), 180, 1.5);
  const an = C.harmony(base, 'analog'); assert.equal(an.length, 3); assert.equal(an[1], base);
  near(((H - C.hexToHsl(an[0])[0] + 360) % 360), 30, 1.5); near(((C.hexToHsl(an[2])[0] - H + 360) % 360), 30, 1.5);
  for (const hex of ['#3E5A7A', '#F7F7F2', '#0A0A0A', '#808080', '#E0533C']) {
    const m = C.harmony(hex, 'mono'); assert.equal(m.length, 5); assert.ok(m.includes(C.normalizeHex(hex)));
    const Ls = m.map((h) => C.hexToHsl(h)[2]); for (let i = 1; i < 5; i++) assert.ok(Ls[i] <= Ls[i - 1] + 0.6, 'light to dark');
  }
  assert.throws(() => C.harmony(base, 'triad'), RangeError);
  assert.ok(C.isNeutral('#808080')); assert.ok(!C.isNeutral(base));
});
test('text colour picks the higher-contrast option', () => {
  assert.equal(C.textOn('#FFFFFF'), C.INK); assert.equal(C.textOn('#000000'), C.PAPER); assert.equal(C.textOn('#3E5A7A'), C.PAPER);
  near(C.contrastRatio('#000000', '#FFFFFF'), 21, 1e-9);
});
test('Arabic names and counts', () => {
  assert.equal(C.arabicName('#FFFFFF'), 'أبيض'); assert.equal(C.arabicName('#000000'), 'أسود');
  assert.equal(C.arabicName('#1F2A44'), 'كحلي'); assert.ok(C.arabicName('#3E5A7A').startsWith('أزرق'));
  assert.equal(C.countColors(0), 'لا توجد ألوان'); assert.equal(C.countColors(2), 'لونان'); assert.equal(C.countColors(11), '11 لونًا');
});
