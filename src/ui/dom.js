// Small DOM helpers shared by all screens: escaping, toasts, bottom sheets, confirm and text prompts, copying.
import { ic } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
let app = null;
export function setRoot(el) { app = el; }

// ---------- toast (one at a time, optional action) ----------
let tTimer = null, tAction = null;
export function toast(msg, action, { error = false } = {}) {
  const old = app.querySelector('.toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' toast-err' : ''); el.setAttribute('role', error ? 'alert' : 'status');
  el.innerHTML = (error ? ic('info', 18) : ic('check', 18)) + `<span>${esc(msg)}</span>` + (action ? `<button class="toast-act" data-toast-act>${esc(action.label)}</button>` : '');
  tAction = action ? action.fn : null;
  app.appendChild(el); placeToast(el);
  clearTimeout(tTimer); tTimer = setTimeout(() => { el.remove(); tAction = null; }, action ? 4000 : error ? 3600 : 2000);
}
export function placeToast(el = app && app.querySelector('.toast')) {
  if (!el) return;
  el.style.top = ''; el.style.bottom = '';
  if (app.querySelector('.sheet-wrap')) { el.style.top = 'calc(16px + var(--safe-t))'; return; }
  const anchor = app.querySelector('.screen .foot, .screen .dock, .screen .pick-panel') || app.querySelector('.nav');
  const ar = app.getBoundingClientRect();
  el.style.bottom = anchor ? Math.round(ar.bottom - anchor.getBoundingClientRect().top + 12) + 'px' : 'calc(24px + var(--safe-b))';
}
export function runToastAction() { const f = tAction; const t = app.querySelector('.toast'); if (t) t.remove(); tAction = null; if (f) f(); }

// ---------- sheets ----------
let sheetClose = null, lastFocus = null;
/** Opens (or replaces the content of) the bottom sheet. Returns the sheet element. */
export function openSheet(html, { onClose, label } = {}) {
  let wrap = app.querySelector('.sheet-wrap');
  if (wrap) { wrap.querySelector('.sheet-body').innerHTML = html; sheetClose = onClose || sheetClose; return wrap.querySelector('.sheet'); }
  lastFocus = document.activeElement;
  wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="scrim" data-sheet-close></div><div class="sheet" role="dialog" aria-modal="true"${label ? ` aria-label="${esc(label)}"` : ''}><div class="grab" aria-hidden="true"></div><div class="sheet-body">${html}</div></div>`;
  app.appendChild(wrap); sheetClose = onClose || null; placeToast();
  const f = wrap.querySelector('input, textarea, button:not([data-sheet-close])'); if (f) setTimeout(() => f.focus(), 30);
  return wrap.querySelector('.sheet');
}
export function closeSheet() {
  const wrap = app.querySelector('.sheet-wrap'); if (!wrap) return false;
  wrap.remove(); const cb = sheetClose; sheetClose = null; placeToast();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  if (cb) cb(); return true;
}
export const sheetOpen = () => !!(app && app.querySelector('.sheet-wrap'));

/** Confirmation sheet. Resolves true/false. */
export function confirmSheet({ title, body = '', ok = 'حذف', danger = true }) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const s = openSheet(`<div class="sheet-title">${esc(title)}</div>${body ? `<div class="sheet-pad t-body muted">${esc(body)}</div>` : ''}
      <div class="sheet-pad stack" style="margin-top:18px"><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-c="1">${esc(ok)}</button><button class="btn btn-secondary" data-c="0">إلغاء</button></div>`, { onClose: () => fin(false), label: title });
    s.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; fin(b.dataset.c === '1'); closeSheet(); });
  });
}
/** Text input sheet. Resolves the trimmed value or null. validate(v) may return an error string. */
export function promptSheet({ title, value = '', placeholder = '', ok = 'حفظ', multiline = false, validate }) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const field = multiline ? `<textarea id="pv" rows="4" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input id="pv" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off">`;
    const s = openSheet(`<div class="sheet-title">${esc(title)}</div><div class="sheet-pad"><div class="field rtl${multiline ? ' multi' : ''}" id="pf">${field}</div><div class="err-msg" id="pe" hidden></div>
      <button class="btn btn-primary" data-ok style="margin-top:12px">${esc(ok)}</button></div>`, { onClose: () => fin(null), label: title });
    const input = s.querySelector('#pv'); input.focus(); if (!multiline) input.select();
    const submit = async () => {
      const v = input.value.trim(); if (!v && !multiline) return input.focus();
      const err = validate ? await validate(v) : null;
      if (err) { s.querySelector('#pe').textContent = err; s.querySelector('#pe').hidden = false; s.querySelector('#pf').classList.add('err'); return; }
      fin(v); closeSheet();
    };
    s.querySelector('[data-ok]').addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multiline) { e.preventDefault(); submit(); } });
    input.addEventListener('input', () => { s.querySelector('#pe').hidden = true; s.querySelector('#pf').classList.remove('err'); });
  });
}

export async function copyText(text, msg = 'تم نسخ الرمز') {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast('تعذّر النسخ. انسخ القيمة يدويًا: ' + text, null, { error: true }); }
}
export function fmtDate(ts) { try { return new Intl.DateTimeFormat('ar', { dateStyle: 'medium', numberingSystem: 'latn' }).format(new Date(ts)); } catch { return new Date(ts).toLocaleDateString(); } }
export const METHOD_LABEL = { camera: 'من الكاميرا', image: 'من صورة', palette: 'من ألوان صورة', manual: 'رمز مُدخل', harmony: 'من تناسق الألوان', compare: 'من المقارنة' };
