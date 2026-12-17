// Application shell: three-section navigation with independent history, screen lifecycle, shared flows
// (saving, adding to collections, choosing images, entering codes) and error reporting.
import { Repo } from './data/repo.js';
import { loadImageFile, ImageError } from './media/image.js';
import { ic } from './ui/icons.js';
import { esc, toast, openSheet, closeSheet, sheetOpen, runToastAction, setRoot, placeToast, promptSheet } from './ui/dom.js';
import { normalizeHex, arabicName, textOn, countColors } from './core/color.js';

export const TABS = [['disc', 'اكتشاف', 'scan'], ['cmp', 'المقارنة', 'compare'], ['lib', 'ألواني', 'library']];
const ROOT = { disc: 'discover', cmp: 'compare', lib: 'library' };

export const app = {
  repo: null, el: null, screens: {}, tab: 'disc',
  stacks: { disc: [], cmp: [], lib: [] },
  images: new Map(),            // open SessionImages by key (kept in memory until the tab closes)
  cmp: [null, null],            // compare slots: candidates
  cleanup: null, renderSeq: 0,
};
const frame = () => app.stacks[app.tab][app.stacks[app.tab].length - 1];

// ---------- navigation ----------
export function go(name, params = {}) { app.stacks[app.tab].push({ name, params, ui: {} }); history.pushState({ m: 1 }, ''); render(); }
export function replace(name, params = {}) { const s = app.stacks[app.tab]; s[s.length - 1] = { name, params, ui: {} }; render(); }
/** Back inside the current section. Uses browser history so hardware/gesture back behaves the same. */
export function back() { if (closeSheet()) return; if (app.stacks[app.tab].length > 1) history.back(); }
function popInternal() { const s = app.stacks[app.tab]; if (s.length > 1) { s.pop(); render(); } }
export function popTo(name) { const s = app.stacks[app.tab]; let n = 0; while (s.length > 1 && s[s.length - 1].name !== name) { s.pop(); n++; } render(); }
/** Another section restores exactly where it was; the current section returns to its first screen. */
export function switchTab(t, { reset = false } = {}) {
  closeSheet();
  if (t === app.tab || reset) app.stacks[t] = [{ name: ROOT[t], params: {}, ui: {} }];
  app.tab = t; render();
}
export function currentFrame() { return frame(); }

// ---------- rendering ----------
export async function render({ keepScroll = false } = {}) {
  const f = frame(), screen = app.screens[f.name], seq = ++app.renderSeq;
  const oldScroll = keepScroll ? (app.el.querySelector('.screen .scroll') || {}).scrollTop : 0;
  let html;
  try { html = await screen.view(f, ctx); }
  catch (e) { console.error(e); html = errorView(e); }
  if (seq !== app.renderSeq) return; // a newer render started
  if (app.cleanup) { try { app.cleanup(); } catch (e) { console.error(e); } app.cleanup = null; }
  const showNav = !screen.fullscreen;
  const toastEl = app.el.querySelector('.toast'), sheet = app.el.querySelector('.sheet-wrap');
  app.el.classList.toggle('has-nav', showNav);
  app.el.innerHTML = `<main class="screen" data-screen="${f.name}">${html}</main>` + (showNav ? navHtml() : '');
  if (sheet) app.el.appendChild(sheet); if (toastEl) app.el.appendChild(toastEl);
  if (keepScroll) { const sc = app.el.querySelector('.screen .scroll'); if (sc) sc.scrollTop = oldScroll; }
  if (screen.mount) { try { app.cleanup = screen.mount(app.el.querySelector('.screen'), f, ctx) || null; } catch (e) { console.error(e); } }
  placeToast();
  document.title = (screen.title ? (typeof screen.title === 'function' ? screen.title(f) : screen.title) + ' · ' : '') + 'مرآة';
}
function navHtml() {
  return `<nav class="nav" aria-label="الأقسام">${TABS.map(([t, label, icon]) => `<button data-nav="${t}"${app.tab === t ? ' aria-current="page"' : ''}>${ic(icon, 24)}<span>${label}</span></button>`).join('')}</nav>`;
}
function errorView(e) {
  return `<div class="msg"><div class="t-h">حدث خطأ</div><div class="t-body muted">لم تتأثر ألوانك المحفوظة. ${esc(e && e.message ? '' : '')}</div><div class="actions"><button class="btn btn-primary" data-act="retry">إعادة المحاولة</button></div></div>`;
}

// ---------- errors → plain Arabic ----------
export function errorMessage(e) {
  const code = e && e.code;
  if (e instanceof ImageError || ['unsupported', 'too-large', 'decode', 'empty', 'missing'].includes(code)) {
    return { unsupported: 'هذا النوع من الملفات غير مدعوم. استخدم صورة JPG أو PNG أو WebP.', 'too-large': 'حجم الصورة أكبر من 40 ميغابايت.', decode: 'تعذّر فتح الصورة. قد يكون الملف تالفًا.', empty: 'الملف فارغ.', missing: 'الصورة الأصلية غير متاحة.' }[code] || 'تعذّر فتح الصورة.';
  }
  if (code === 'quota') return 'لا توجد مساحة تخزين كافية. احذف بعض الصور أو صدّر نسخة احتياطية. لم يُحفظ شيء.';
  if (code === 'duplicate-name') return 'توجد مجموعة بهذا الاسم.';
  if (code === 'invalid-backup') return 'هذا الملف ليس نسخة احتياطية صالحة من مرآة. لم يتغيّر شيء.';
  return 'تعذّرت العملية. لم يتغيّر شيء في بياناتك.';
}
export function fail(e) { console.error(e); toast(errorMessage(e), null, { error: true }); }

// ---------- image intake ----------
let fileInput;
/** Opens the system picker; resolves with a SessionImage (or null when cancelled). Must be called from a user gesture. */
export function chooseImage() {
  return new Promise((resolve) => {
    fileInput.value = '';
    const onChange = async () => {
      fileInput.removeEventListener('change', onChange);
      const f = fileInput.files && fileInput.files[0]; if (!f) return resolve(null);
      busy(true, 'جارٍ فتح الصورة…');
      try { const si = await loadImageFile(f, 'image'); app.images.set(si.key, si); resolve(si); }
      catch (e) { fail(e); resolve(null); }
      finally { busy(false); }
    };
    fileInput.addEventListener('change', onChange);
    fileInput.click();
  });
}
export function busy(on, text = '') {
  let b = app.el.querySelector('.busy');
  if (!on) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.className = 'busy'; b.setAttribute('role', 'status'); app.el.appendChild(b); }
  b.innerHTML = `<span class="spin" aria-hidden="true"></span><span>${esc(text)}</span>`;
}

// ---------- shared: collections sheet (save / manage / add) ----------
const viewCollection = (id) => () => { switchTab('lib', { reset: true }); go('collection', { id }); };
function addedToast(n, name, id) {
  toast(n === 0 ? 'اللون موجود في المجموعة' : n === 1 ? 'تمت الإضافة إلى مجموعة ' + name : `تمت إضافة ${n === 2 ? 'اللونين' : n + (n <= 10 ? ' ألوان' : ' لونًا')} إلى مجموعة ${name}`, { label: 'عرض', fn: viewCollection(id) });
}
/**
 * items: array of candidates ({ hex, method, image?, x?, y? }) and/or saved colours ({ colorId, hex }).
 * mode 'save'   (one unsaved colour): tap collection = save + add; footer «حفظ في ألواني».
 * mode 'manage' (one saved colour): tap = toggle membership; footer «تم».
 * mode 'add'    (several): tap = add all (saving unsaved ones first); footer «حفظ في ألواني» when some are unsaved.
 */
export async function openCollectionsSheet(items, mode, { onDone } = {}) {
  let creating = false;
  const done = (r) => { if (onDone) onDone(r); };
  const draw = async () => {
    const cols = await app.repo.listCollections();
    let membership = new Set();
    if (mode === 'manage') membership = new Set((await app.repo.getColor(items[0].colorId)).collections.map((c) => c.id));
    const one = items.length === 1;
    const head = one ? `<div class="cs-head"><span class="chip" style="width:48px;height:48px;background:${items[0].hex}"></span><div class="grow"><div class="r-name">${esc(items[0].name || arabicName(items[0].hex))}</div><div class="r-sub num">${items[0].hex}</div></div></div>`
      : `<div class="cs-head col"><span class="pal" style="height:40px">${items.map((c) => `<i style="background:${c.hex}"></i>`).join('')}</span><span class="t-cap">${countColors(items.length)}</span></div>`;
    const create = creating ? `<div class="sheet-pad" style="padding-block:6px"><div class="field rtl" id="nf"><input id="ncol" placeholder="اسم المجموعة" autocomplete="off" maxlength="60"><button class="field-btn" data-cs="create">إنشاء</button></div><div class="err-msg" id="nerr" hidden></div></div>`
      : `<button class="list-row" data-cs="new"><span class="mosaic add sm2">${ic('plus', 20)}</span><span class="grow">إنشاء مجموعة</span></button>`;
    const rows = cols.map((c) => {
      const has = mode === 'manage' && membership.has(c.id);
      const end = mode === 'manage' ? `<span class="chk${has ? ' on' : ''}">${has ? ic('check', 16) : ''}</span>` : `<span class="muted">${ic('plus', 20)}</span>`;
      return `<button class="list-row" data-cs="pick" data-id="${c.id}"${mode === 'manage' ? ` role="checkbox" aria-checked="${has}"` : ''}>${mosaic(c.hexes, 'sm2')}<span class="grow"><span class="r-name">${esc(c.name)}</span><span class="r-sub">${countColors(c.count)}</span></span>${end}</button>`;
    }).join('');
    const unsaved = items.some((i) => !i.colorId);
    const foot = mode === 'manage' ? `<div class="sheet-pad" style="margin-top:14px"><button class="btn btn-secondary" data-cs="close">تم</button></div>`
      : unsaved ? `<div class="sheet-pad" style="margin-top:14px"><button class="btn btn-primary" data-cs="only">${ic('save', 20)}حفظ في ألواني</button></div>` : '';
    const s = openSheet(`<div class="sheet-title">${mode === 'save' ? 'حفظ اللون' : 'إضافة إلى مجموعة'}</div>${head}<div class="sec-label">المجموعات</div><div class="cs-list">${create}${rows}</div>${foot}`, { label: 'حفظ اللون' });
    const inp = s.querySelector('#ncol');
    if (inp) { inp.focus(); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); act('create'); } }); inp.addEventListener('input', () => { s.querySelector('#nerr').hidden = true; s.querySelector('#nf').classList.remove('err'); }); }
    s.onclick = (e) => { const b = e.target.closest('[data-cs]'); if (b) act(b.dataset.cs, b.dataset.id); };
  };
  const addAll = async (collectionId, newName) => {
    let added = 0, coll = null, lastColor = null;
    for (const it of items) {
      if (it.colorId) {
        if (!coll) coll = newName ? await app.repo.createCollection(newName) : { id: collectionId };
        added += (await app.repo.addToCollection(coll.id, [it.colorId])).added;
      } else {
        const r = await app.repo.saveColor(it, coll ? { collectionIds: [coll.id] } : newName ? { newCollectionName: newName } : { collectionIds: [collectionId] });
        if (!coll) coll = r.collections[0]; if (r.collections[0] && r.collections[0].added) added++; it.colorId = r.color.id; lastColor = r.color;
      }
    }
    return { added, coll, lastColor };
  };
  const act = async (what, id) => {
    try {
      if (what === 'close') return closeSheet();
      if (what === 'new') { creating = true; return draw(); }
      if (what === 'only') {
        const saved = []; for (const it of items) if (!it.colorId) { const r = await app.repo.saveColor(it); it.colorId = r.color.id; saved.push(r.color); }
        closeSheet(); toast(items.length === 1 ? 'تم حفظ اللون' : 'تم حفظ الألوان'); return done({ saved });
      }
      if (what === 'create') {
        const inp = document.getElementById('ncol'), name = inp.value.trim(); if (!name) return inp.focus();
        if (mode === 'manage') { const c = await app.repo.createCollection(name); await app.repo.addToCollection(c.id, [items[0].colorId]); creating = false; await draw(); toast('تمت الإضافة إلى مجموعة ' + name); return done({}); }
        const r = await addAll(null, name); closeSheet(); addedToast(r.added, name, r.coll.id); return done(r);
      }
      if (what === 'pick') {
        const cols = await app.repo.listCollections(), c = cols.find((x) => x.id === id);
        if (mode === 'manage') {
          const has = (await app.repo.getColor(items[0].colorId)).collections.some((x) => x.id === id);
          if (has) { await app.repo.removeFromCollection(id, items[0].colorId); toast('تمت الإزالة من مجموعة ' + c.name); }
          else { await app.repo.addToCollection(id, [items[0].colorId]); toast('تمت الإضافة إلى مجموعة ' + c.name); }
          await draw(); return done({});
        }
        const r = await addAll(id); closeSheet(); addedToast(r.added, c.name, id); return done(r);
      }
    } catch (e) {
      if (e.code === 'duplicate-name') { const n = document.getElementById('nerr'); if (n) { n.textContent = 'توجد مجموعة بهذا الاسم.'; n.hidden = false; document.getElementById('nf').classList.add('err'); return; } }
      fail(e);
    }
  };
  await draw();
}
export function mosaic(hexes, cls = '') {
  const c = hexes.slice(0, 4), n = c.length;
  const st = n === 1 ? ['grid-area:1/1/3/3'] : n === 2 ? ['grid-area:1/1/3/2', 'grid-area:1/2/3/3'] : n === 3 ? ['grid-area:1/1/3/2', 'grid-area:1/2/2/3', 'grid-area:2/2/3/3'] : ['', '', '', ''];
  return `<span class="mosaic${cls ? ' ' + cls : ''}">${c.map((h, i) => `<i style="background:${h};${st[i]}"></i>`).join('')}</span>`;
}

// ---------- shared: HEX entry ----------
/** Resolves a normalised HEX or null. okLabel names the follow-up action. */
export function hexEntry(okLabel = 'عرض اللون') {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const s = openSheet(`<div class="sheet-title">إدخال رمز اللون</div><div class="sheet-pad"><div id="hp" class="hex-preview" aria-live="polite"></div>
      <div class="field" id="hf"><span class="num muted" style="font-size:20px">#</span><input id="hx" class="num" dir="ltr" maxlength="7" inputmode="text" placeholder="3E5A7A" autocomplete="off" aria-label="رمز اللون" spellcheck="false"></div>
      <div class="err-msg" id="he" hidden>الرمز غير صحيح. مثال: <span class="num">#3E5A7A</span></div>
      <button class="btn btn-primary" id="hgo" style="margin-top:14px">${esc(okLabel)}</button></div>`, { onClose: () => fin(null), label: 'إدخال رمز اللون' });
    const i = s.querySelector('#hx'), p = s.querySelector('#hp');
    i.addEventListener('input', () => {
      i.value = i.value.replace(/[^0-9a-f#]/gi, '').replace(/(?!^)#/g, '').toUpperCase();
      s.querySelector('#hf').classList.remove('err'); s.querySelector('#he').hidden = true;
      const v = normalizeHex(i.value); p.style.background = v || ''; p.style.color = v ? textOn(v) : ''; p.textContent = v ? arabicName(v) : '';
    });
    const go_ = () => { const v = normalizeHex(i.value); if (!v) { s.querySelector('#hf').classList.add('err'); s.querySelector('#he').hidden = false; return i.focus(); } fin(v); closeSheet(); };
    s.querySelector('#hgo').addEventListener('click', go_);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go_(); });
  });
}

// ---------- the context every screen receives ----------
export const ctx = {
  get repo() { return app.repo; }, app, go, replace, back, popTo, switchTab, render, frame: currentFrame,
  toast, fail, busy, chooseImage, openCollectionsSheet, hexEntry, mosaic, promptSheet, openSheet, closeSheet, viewCollection,
};

// ---------- boot ----------
export async function start(screens) {
  app.screens = screens; app.el = document.getElementById('app'); setRoot(app.el);
  fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'image/jpeg,image/png,image/webp'; fileInput.hidden = true; document.body.appendChild(fileInput);
  for (const t of Object.keys(ROOT)) app.stacks[t] = [{ name: ROOT[t], params: {}, ui: {} }];
  try { app.repo = await new Repo().init(); }
  catch (e) {
    app.el.innerHTML = `<main class="screen"><div class="msg"><div class="t-h">لا يمكن فتح مساحة التخزين</div><div class="t-body muted">يحتاج التطبيق إلى تخزين المتصفح (IndexedDB). قد يكون معطّلًا في وضع التصفح الخاص أو بإعدادات المتصفح.</div><div class="actions"><button class="btn btn-primary" id="reload">إعادة المحاولة</button></div></div></main>`;
    app.el.querySelector('#reload').addEventListener('click', () => location.reload());
    console.error(e); return;
  }
  const theme = await app.repo.getSetting('theme', 'auto'), reduced = await app.repo.getSetting('reduced', false);
  applyTheme(theme, reduced);
  app.repo.on(() => { const s = app.screens[frame().name]; if (s && s.live && !sheetOpen()) render({ keepScroll: true }); });
  history.replaceState({ m: 0 }, '');
  window.addEventListener('popstate', () => { if (closeSheet()) { history.pushState({ m: 1 }, ''); return; } popInternal(); });
  app.el.addEventListener('click', onClick);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closeSheet()) return;
    const s = app.screens[frame().name]; if (s && s.key && !sheetOpen() && !/INPUT|TEXTAREA/.test((e.target || {}).tagName)) s.key(e, frame(), ctx);
  });
  window.addEventListener('resize', () => placeToast());
  await render();
  document.documentElement.classList.add('ready');
}
export function applyTheme(theme, reduced) {
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('reduce', !!reduced);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#121211' : '#F7F5F1';
}
async function onClick(e) {
  if (e.target.closest('[data-toast-act]')) return runToastAction();
  if (e.target.closest('[data-sheet-close]')) return closeSheet();
  const nav = e.target.closest('[data-nav]'); if (nav) return switchTab(nav.dataset.nav);
  const el = e.target.closest('[data-act]'); if (!el || el.disabled || !app.el.contains(el)) return;
  const f = frame(), screen = app.screens[f.name], a = el.dataset.act;
  if (a === 'back') return back();
  if (a === 'retry') return render();
  const h = screen.acts && screen.acts[a];
  if (h) { e.preventDefault(); try { await h(el, f, ctx, e); } catch (err) { fail(err); } }
}
