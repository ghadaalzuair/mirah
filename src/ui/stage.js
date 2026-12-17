// Zoomable image stage used for picking colours (camera frames and photos) and for showing where saved colours came
// from. Positions are always exchanged as normalised coordinates (0–1), so markers land on the same spot at any size.
import { sampleNormalized, normalize } from '../core/sampling.js';
import { textOn } from '../core/color.js';

export class Stage {
  /**
   * @param el    container element (position: relative)
   * @param si    SessionImage ({ imageData, previewW, previewH })
   * @param opt   { mode: 'pick'|'view', point?: {x,y}, markers?: [{id,x,y,hex,n}], onPick?(sample,{x,y}), onMarker?(id), radius? }
   */
  constructor(el, si, opt = {}) {
    this.el = el; this.si = si; this.o = { mode: 'pick', radius: 2, markers: [], ...opt };
    this.w = si.previewW; this.h = si.previewH;
    this.src = document.createElement('canvas'); this.src.width = this.w; this.src.height = this.h;
    this.src.getContext('2d').putImageData(si.imageData, 0, 0);
    this.canvas = document.createElement('canvas'); this.canvas.className = 'stage-c'; el.appendChild(this.canvas);
    this.layer = document.createElement('div'); this.layer.className = 'stage-layer'; el.appendChild(this.layer);
    if (this.o.mode === 'pick') { this.pin = document.createElement('div'); this.pin.className = 'pin'; el.appendChild(this.pin); }
    this.ztag = document.createElement('span'); this.ztag.className = 'zoom-tag num'; this.ztag.hidden = true; el.appendChild(this.ztag);
    this.p = opt.point ? { ...opt.point } : { x: 0.5, y: 0.5 };
    this.ptrs = new Map(); this.pinch = null; this.drag = null;
    el.tabIndex = 0; el.setAttribute('role', this.o.mode === 'pick' ? 'application' : 'img');
    if (this.o.mode === 'pick') el.setAttribute('aria-label', 'الصورة: المس أو اسحب لاختيار لون، والأسهم لتحريك المؤشر، و+ و− للتكبير');
    this.layout();
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(el);
    this._bind();
    if (this.o.mode === 'pick') this._emit();
  }
  layout() {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = W; this.H = H; this.canvas.width = W * dpr; this.canvas.height = H * dpr; this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    this.ctx = this.canvas.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); this.ctx.imageSmoothingQuality = 'high';
    const fit = Math.min(W / this.w, H / this.h);
    if (!this.fs || this.s <= this.fs * 1.001) { this.fs = fit; this.s = fit; this.ox = (W - this.w * fit) / 2; this.oy = (H - this.h * fit) / 2; } else this.fs = fit;
    this.draw();
  }
  clampView() {
    const dw = this.w * this.s, dh = this.h * this.s;
    this.ox = dw <= this.W ? (this.W - dw) / 2 : Math.min(0, Math.max(this.W - dw, this.ox));
    this.oy = dh <= this.H ? (this.H - dh) / 2 : Math.min(0, Math.max(this.H - dh, this.oy));
  }
  toScreen(x, y) { return [this.ox + x * this.w * this.s, this.oy + y * this.h * this.s]; }
  draw() {
    if (!this.ctx) return; this.clampView();
    this.ctx.clearRect(0, 0, this.W, this.H);
    this.ctx.drawImage(this.src, this.ox, this.oy, this.w * this.s, this.h * this.s);
    if (this.pin) { const [l, t] = this.toScreen(this.p.x, this.p.y); this.pin.style.left = l + 'px'; this.pin.style.top = t + 'px'; }
    this.layer.innerHTML = (this.o.markers || []).map((m) => { const [l, t] = this.toScreen(m.x, m.y); return `<button class="mk${m.active ? ' on' : ''}" data-mk="${m.id}" style="left:${l}px;top:${t}px;background:${m.hex};color:${textOn(m.hex)}" aria-label="${m.label || m.hex}">${m.n ?? ''}</button>`; }).join('');
    const z = this.s / this.fs; this.ztag.hidden = z < 1.05; this.ztag.textContent = '×' + z.toFixed(1);
  }
  setMarkers(markers) { this.o.markers = markers; this.draw(); }
  zoomAt(px, py, ns) { ns = Math.max(this.fs, Math.min(this.fs * 12, ns)); this.ox = px - ((px - this.ox) * ns) / this.s; this.oy = py - ((py - this.oy) * ns) / this.s; this.s = ns; this.draw(); }
  zoomBy(k) { const [cx, cy] = this.pin ? this.toScreen(this.p.x, this.p.y) : [this.W / 2, this.H / 2]; this.zoomAt(cx, cy, this.s * k); }
  /** Moves the sampling point (normalised) and reports the new colour. */
  setPoint(x, y, emit = true) { this.p = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }; this.draw(); if (emit) this._emit(); }
  point() { return { ...this.p }; }
  sample() { return sampleNormalized(this.si.imageData, this.p.x, this.p.y, this.o.radius); }
  _emit() { const s = this.sample(); if (s && this.o.onPick) this.o.onPick(s, this.point()); }
  _local(e) { const r = this.el.getBoundingClientRect(); return [((e.clientX - r.left) * this.W) / r.width, ((e.clientY - r.top) * this.H) / r.height]; }
  _fromScreen(px, py) { const ix = Math.min(this.w - 1, Math.max(0, Math.floor((px - this.ox) / this.s))), iy = Math.min(this.h - 1, Math.max(0, Math.floor((py - this.oy) / this.s))); return normalize(ix, iy, this.w, this.h); }
  _loupe(px, py) {
    if (!this.lp) { this.lp = document.createElement('div'); this.lp.className = 'loupe'; this.lc = document.createElement('canvas'); this.lc.width = 21; this.lc.height = 21; this.lp.appendChild(this.lc); this.el.appendChild(this.lp); }
    this.lp.style.left = px + 'px'; this.lp.style.top = (py - 132 < 4 ? py + 40 : py - 132) + 'px';
    const x = this.lc.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 21, 21);
    x.drawImage(this.src, Math.floor(this.p.x * this.w) - 10, Math.floor(this.p.y * this.h) - 10, 21, 21, 0, 0, 21, 21);
  }
  _hideLoupe() { if (this.lp) { this.lp.remove(); this.lp = null; } if (this.pin) this.pin.classList.remove('active'); }
  _bind() {
    const el = this.el, pick = this.o.mode === 'pick';
    this.h_down = (e) => {
      if (e.target.closest('[data-mk]') && !pick) return; // marker taps handled on click
      el.setPointerCapture(e.pointerId); const p = this._local(e); this.ptrs.set(e.pointerId, p);
      if (this.ptrs.size === 1) {
        if (pick) { const n = this._fromScreen(...p); this.setPoint(n.x, n.y); this.pin.classList.add('active'); this._loupe(...p); if (this.o.onTouch) this.o.onTouch(); }
        else this.drag = { x: p[0], y: p[1], ox: this.ox, oy: this.oy };
      } else if (this.ptrs.size === 2) {
        this._hideLoupe(); this.drag = null; const [a, b] = [...this.ptrs.values()];
        this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: this.s, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
      }
    };
    this.h_move = (e) => {
      if (!this.ptrs.has(e.pointerId)) return; const p = this._local(e); this.ptrs.set(e.pointerId, p);
      if (this.ptrs.size === 1) {
        if (pick) { const n = this._fromScreen(...p); this.setPoint(n.x, n.y); this._loupe(...p); }
        else if (this.drag) { this.ox = this.drag.ox + p[0] - this.drag.x; this.oy = this.drag.oy + p[1] - this.drag.y; this.draw(); }
      } else if (this.ptrs.size === 2 && this.pinch) {
        const [a, b] = [...this.ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        this.ox += mx - this.pinch.mx; this.oy += my - this.pinch.my; this.pinch.mx = mx; this.pinch.my = my; this.zoomAt(mx, my, (this.pinch.s * d) / this.pinch.d);
      }
    };
    this.h_up = (e) => { this.ptrs.delete(e.pointerId); if (this.ptrs.size < 2) this.pinch = null; if (!this.ptrs.size) { this._hideLoupe(); this.drag = null; } };
    this.h_wheel = (e) => { e.preventDefault(); const p = this._local(e); this.zoomAt(p[0], p[1], this.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); };
    this.h_dbl = (e) => { const p = this._local(e); this.zoomAt(p[0], p[1], this.s / this.fs > 1.5 ? this.fs : this.fs * 3); };
    this.h_click = (e) => { const m = e.target.closest('[data-mk]'); if (m && this.o.onMarker) this.o.onMarker(m.dataset.mk); };
    this.h_key = (e) => {
      const step = (e.shiftKey ? 10 : 1);
      if (e.key === '+' || e.key === '=') { this.zoomBy(1.25); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { this.zoomBy(0.8); e.preventDefault(); }
      else if (pick && e.key.startsWith('Arrow')) {
        e.preventDefault(); const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        this.setPoint(this.p.x + dx / this.w, this.p.y + dy / this.h);
      }
    };
    el.addEventListener('pointerdown', this.h_down); el.addEventListener('pointermove', this.h_move); el.addEventListener('pointerup', this.h_up); el.addEventListener('pointercancel', this.h_up);
    el.addEventListener('wheel', this.h_wheel, { passive: false }); el.addEventListener('dblclick', this.h_dbl); el.addEventListener('click', this.h_click); el.addEventListener('keydown', this.h_key);
  }
  destroy() { this.ro.disconnect(); this._hideLoupe(); }
}
