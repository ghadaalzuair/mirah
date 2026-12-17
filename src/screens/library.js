// «ألواني»: saved colours, palettes and collections; collection and palette screens; adding colours to a
// collection; visual boards («الإلهام»); settings.
import { ic } from '../ui/icons.js';
import { esc, copyText, toast, openSheet, closeSheet, confirmSheet, promptSheet, fmtDate } from '../ui/dom.js';
import { Stage } from '../ui/stage.js';
import { arabicName, textOn, countColors } from '../core/color.js';
import { blobURL, openStoredImage, ACCURACY } from './discover.js';

const PARTS = [['colors', 'الألوان'], ['pals', 'اللوحات'], ['cols', 'المجموعات']];
const SORTS = [['new', 'الأحدث'], ['old', 'الأقدم'], ['name', 'الاسم'], ['hue', 'درجة اللون'], ['light', 'الأفتح أولًا']];
const FILTERS = [['all', 'كل الألوان'], ['source', 'لها صورة مصدر'], ['camera', 'من الكاميرا'], ['image', 'من الصور'], ['manual', 'رموز مُدخلة']];
const nPal = (n) => (n === 1 ? 'لوحة واحدة' : n === 2 ? 'لوحتان' : n <= 10 ? n + ' لوحات' : n + ' لوحة');
const nCol = (n) => (n === 1 ? 'مجموعة واحدة' : n === 2 ? 'مجموعتان' : n <= 10 ? n + ' مجموعات' : n + ' مجموعة');
const nSel = (n) => (n === 1 ? 'لون واحد' : n === 2 ? 'لونين' : n <= 10 ? n + ' ألوان' : n + ' لونًا');
const nObj = (n) => (n === 1 ? 'اللون' : n === 2 ? 'اللونين' : n <= 10 ? n + ' ألوان' : n + ' لونًا');
const cell = (c, o = {}) => `<button class="cell${o.dim ? ' dim' : ''}" data-act="${o.act || 'color'}" data-id="${c.id}"${o.sel !== undefined ? ` aria-pressed="${o.sel}"` : ''}><span class="chip" style="background:${c.hex}">${c.hasSource || c.imageId ? '<span class="src-dot" aria-hidden="true"></span>' : ''}</span>${o.sel !== undefined ? `<span class="ck">${ic('check', 14)}</span>` : ''}${o.x ? `<span class="x">${ic('close', 14)}</span>` : ''}<span class="n">${esc(c.name)}</span><span class="h num">${c.hex}</span></button>`;
const empty = (t, act, label, icon) => `<div class="empty"><div class="empty-t">${t}</div>${act ? `<button class="btn btn-primary btn-auto" data-act="${act}">${icon ? ic(icon, 20) : ''}${label}</button>` : ''}</div>`;

// ---------- ألواني ----------
export const library = {
  title: 'ألواني', live: true,
  async view(f, ctx) {
    const part = ctx.app.libPart || (ctx.app.libPart = await ctx.repo.getSetting('libPart', 'colors'));
    const counts = await ctx.repo.counts(), ui = f.ui;
    if (ui.sel) {
      const cols = await ctx.repo.listColors({ sort: ui.sort, filter: ui.filter, q: ui.q }); ui.list = cols;
      return `<div class="bar"><button class="text-btn" data-act="selEnd">إلغاء</button><h1 class="t-title center">${ui.sel.size ? 'تم تحديد ' + nSel(ui.sel.size) : 'تحديد الألوان'}</h1><button class="text-btn" data-act="selAll">الكل</button></div>
        <div class="scroll"><div class="grid" style="padding-top:8px">${cols.map((c) => cell(c, { act: 'selToggle', sel: ui.sel.has(c.id) })).join('')}</div></div>
        <div class="foot"><div class="btn-row"><button class="btn btn-primary" data-act="selToCol"${ui.sel.size ? '' : ' disabled'}>${ic('plus', 20)}إضافة إلى مجموعة</button><button class="btn btn-secondary danger-t" data-act="selDelete" style="flex:0 0 auto;width:auto;padding:0 18px"${ui.sel.size ? '' : ' disabled'}>${ic('trash', 20)}حذف</button></div></div>`;
    }
    let body = '';
    if (part === 'colors') {
      const cols = await ctx.repo.listColors({ sort: ui.sort, filter: ui.filter, q: ui.q });
      const sortL = SORTS.find((s) => s[0] === (ui.sort || 'new'))[1], filtL = FILTERS.find((s) => s[0] === (ui.filter || 'all'))[1];
      body = counts.colors ? `<div class="sec tools"><button class="tool" data-act="sort">${ic('sort', 18)}${sortL}</button><button class="tool${ui.filter && ui.filter !== 'all' ? ' on' : ''}" data-act="filter">${ic('filter', 18)}${filtL}</button><span class="grow"></span>
          <button class="icon-btn" data-act="search" aria-label="بحث"${ui.searching ? ' aria-pressed="true"' : ''}>${ic('search', 22)}</button><button class="text-btn" data-act="selStart">تحديد</button></div>
        ${ui.searching ? `<div class="sheet-pad" style="margin-bottom:12px"><div class="field rtl" style="height:46px">${ic('search', 20)}<input id="q" value="${esc(ui.q || '')}" placeholder="ابحث بالاسم أو الرمز أو الملاحظة" aria-label="بحث" style="font-size:16px;font-weight:400"></div></div>` : ''}
        ${cols.length ? `<div class="grid">${cols.map((c) => cell(c)).join('')}</div>` : empty('لا توجد نتائج')}`
        : empty('لا توجد ألوان محفوظة', 'discover', 'اكتشاف لون', 'scan');
    } else if (part === 'pals') {
      const pals = await ctx.repo.listPalettes();
      body = pals.length ? `<div class="sec"><span class="lbl">${nPal(pals.length)}</span></div>` + pals.map((p) => `<button class="list-row pal-row" data-act="palette" data-id="${p.id}"><span class="pal">${p.entries.map((e) => `<i style="background:${e.hex}"></i>`).join('')}</span><span class="row" style="gap:8px"><span class="grow r-name">${esc(p.name)}</span><span class="t-cap">${p.kind === 'image' ? (p.imageId ? 'من صورة' : 'من صورة محذوفة') : 'تناسق ألوان'} · ${fmtDate(p.createdAt)}</span></span></button>`).join('')
        : empty('لا توجد لوحات محفوظة', 'discover', 'اكتشاف لون', 'scan');
    } else {
      const cols = await ctx.repo.listCollections();
      body = cols.length ? `<div class="sec"><span class="lbl">${nCol(cols.length)}</span><button class="text-btn" data-act="newCol">${ic('plus', 20)}إنشاء مجموعة</button></div>` + cols.map((c) => `<button class="list-row" data-act="col" data-id="${c.id}">${ctx.mosaic(c.hexes)}<span class="grow"><span class="r-name">${esc(c.name)}</span><span class="r-sub">${countColors(c.count)}</span></span><span class="faint">${ic('forward', 20)}</span></button>`).join('')
        : empty('لا توجد مجموعات', 'newCol', 'إنشاء مجموعة', 'plus');
    }
    const n = { colors: counts.colors, pals: counts.palettes, cols: counts.collections };
    return `<div class="bar root"><h1 class="t-title">ألواني</h1><button class="text-btn" data-act="boards">${ic('board', 20)}الإلهام</button><button class="icon-btn" data-act="settings" aria-label="الإعدادات">${ic('settings')}</button></div>
      <div class="sections" role="tablist">${PARTS.map(([k, l]) => `<button role="tab" data-act="part" data-k="${k}" aria-selected="${part === k}">${l}${n[k] ? ` <span class="n num">${n[k]}</span>` : ''}</button>`).join('')}</div>
      <div class="scroll">${body}</div>`;
  },
  mount(root, f, ctx) {
    const q = root.querySelector('#q'); if (!q) return;
    if (f.ui.focusQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.ui.q = q.value; f.ui.focusQ = true; ctx.render({ keepScroll: true }); }, 180); });
  },
  acts: {
    part: async (el, f, ctx) => { ctx.app.libPart = el.dataset.k; await ctx.repo.setSetting('libPart', el.dataset.k); ctx.render(); },
    settings: (el, f, ctx) => ctx.go('settings'),
    boards: (el, f, ctx) => ctx.go('boards'),
    discover: (el, f, ctx) => ctx.switchTab('disc', { reset: true }),
    color: (el, f, ctx) => ctx.go('color', { colorId: el.dataset.id }),
    palette: (el, f, ctx) => ctx.go('palette', { id: el.dataset.id }),
    col: (el, f, ctx) => ctx.go('collection', { id: el.dataset.id }),
    search: (el, f, ctx) => { f.ui.searching = !f.ui.searching; f.ui.q = ''; f.ui.focusQ = f.ui.searching; ctx.render({ keepScroll: true }); },
    sort: (el, f, ctx) => choiceSheet('الترتيب', SORTS, f.ui.sort || 'new', (v) => { f.ui.sort = v; ctx.render(); }),
    filter: (el, f, ctx) => choiceSheet('عرض', FILTERS, f.ui.filter || 'all', (v) => { f.ui.filter = v; ctx.render(); }),
    selStart: (el, f, ctx) => { f.ui.sel = new Set(); ctx.render(); },
    selEnd: (el, f, ctx) => { f.ui.sel = null; ctx.render(); },
    selAll: (el, f, ctx) => { f.ui.sel = new Set(f.ui.list.map((c) => c.id)); ctx.render({ keepScroll: true }); },
    selToggle: (el, f, ctx) => { const id = el.dataset.id; f.ui.sel.has(id) ? f.ui.sel.delete(id) : f.ui.sel.add(id); ctx.render({ keepScroll: true }); },
    selToCol: (el, f, ctx) => { const items = f.ui.list.filter((c) => f.ui.sel.has(c.id)).map((c) => ({ colorId: c.id, hex: c.hex })); return ctx.openCollectionsSheet(items, 'add', { onDone: () => { f.ui.sel = null; ctx.render(); } }); },
    selDelete: async (el, f, ctx) => {
      const n = f.ui.sel.size; if (!(await confirmSheet({ title: 'حذف ' + nObj(n) + '؟', body: 'تُحذف من ألواني ومن كل المجموعات. صور المصادر التي لم تعد مستخدمة تُحذف أيضًا.' }))) return;
      await ctx.repo.deleteColors([...f.ui.sel]); f.ui.sel = null; toast(n === 1 ? 'تم حذف اللون' : 'تم حذف ' + nObj(n)); ctx.render();
    },
    newCol: async (el, f, ctx) => {
      const name = await promptSheet({ title: 'إنشاء مجموعة', placeholder: 'مثال: الصالة، ملابس، ألوان السفر', ok: 'إنشاء', validate: async (v) => ((await ctx.repo.listCollections()).some((c) => c.name === v) ? 'توجد مجموعة بهذا الاسم.' : null) });
      if (!name) return; const c = await ctx.repo.createCollection(name); toast('تم إنشاء المجموعة'); ctx.go('collection', { id: c.id });
    },
  },
};
function choiceSheet(title, options, current, onPick) {
  const s = openSheet(`<div class="sheet-title">${title}</div>${options.map(([k, l]) => `<button class="list-row" data-k="${k}" role="radio" aria-checked="${k === current}"><span class="grow">${l}</span>${k === current ? ic('check', 20) : ''}</button>`).join('')}`);
  s.onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); onPick(b.dataset.k); };
}

// ---------- لوحة (palette) ----------
export const palette = {
  title: 'اللوحة', live: true,
  async view(f, ctx) {
    const p = await ctx.repo.getPalette(f.params.id); f.ui.p = p;
    if (!p) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button></div>${empty('هذه اللوحة لم تعد موجودة.')}`;
    const unsaved = p.entries.filter((e) => !e.colorId).length;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">${esc(p.name)}</h1>${p.entries.length > 1 ? `<button class="text-btn" data-act="edit">${f.ui.edit ? 'تم' : 'تعديل'}</button>` : ''}<button class="icon-btn" data-act="menu" aria-label="المزيد">${ic('more')}</button></div>
      <div class="scroll"><div class="pal big">${p.entries.map((e) => `<i style="background:${e.hex}"></i>`).join('')}</div>
        <p class="note">${p.kind === 'image' ? (p.image ? 'مستخرجة من صورة' : 'مستخرجة من صورة لم تعد متاحة') : 'تناسق ألوان'} · ${fmtDate(p.createdAt)}</p>
        ${p.image ? `<div class="stage stage-md" id="stage"></div>${p.imageId ? `<div class="sheet-pad"><button class="text-btn" data-act="source">${ic('source', 20)}عرض المصدر</button></div>` : ''}` : ''}
        ${p.entries.map((e, i) => `<div class="list-row"><button class="row grow" data-act="open" data-i="${i}">${p.image ? `<span class="mk-n" style="background:${e.hex};color:${textOn(e.hex)}">${i + 1}</span>` : `<span class="chip" style="width:40px;height:40px;background:${e.hex}"></span>`}<span class="grow"><span class="r-name">${esc(arabicName(e.hex))}</span><span class="r-sub num">${e.hex}</span></span></button>
          ${f.ui.edit ? `<button class="icon-btn danger-t" data-act="remove" data-i="${i}" aria-label="إزالة من اللوحة">${ic('minus', 22)}</button>` : `<button class="icon-btn" data-act="copy" data-i="${i}" aria-label="نسخ الرمز">${ic('copy', 20)}</button><button class="icon-btn${e.colorId ? '' : ' muted'}" data-act="saveOne" data-i="${i}" aria-label="${e.colorId ? 'محفوظ' : 'حفظ اللون'}">${ic(e.colorId ? 'saved' : 'save', 22)}</button>`}</div>`).join('')}
      </div>
      <div class="foot"><div class="btn-row">${unsaved ? `<button class="btn btn-primary" data-act="saveAll">${ic('save', 20)}حفظ الألوان</button>` : ''}<button class="btn btn-secondary" data-act="toCol">${ic('plus', 20)}إضافة إلى مجموعة</button></div></div>`;
  },
  mount(root, f, ctx) {
    const p = f.ui.p; if (!p || !p.image) return; let st = null, dead = false;
    openStoredImage(ctx, p.imageId).then((si) => { if (!si || dead) return; st = new Stage(root.querySelector('#stage'), si, { mode: 'view', markers: p.entries.map((e, i) => ({ id: String(i), x: e.x, y: e.y, hex: e.hex, n: i + 1 })).filter((m) => Number.isFinite(m.x)), onMarker: (id) => palette.acts.open({ dataset: { i: id } }, f, ctx) }); }).catch(() => {});
    return () => { dead = true; if (st) st.destroy(); };
  },
  acts: {
    edit: (el, f, ctx) => { f.ui.edit = !f.ui.edit; ctx.render({ keepScroll: true }); },
    source: (el, f, ctx) => ctx.go('source', { imageId: f.ui.p.imageId }),
    copy: (el, f) => copyText(f.ui.p.entries[+el.dataset.i].hex),
    open: async (el, f, ctx) => { const e = f.ui.p.entries[+el.dataset.i]; if (e.colorId) return ctx.go('color', { colorId: e.colorId }); const [id] = await ctx.repo.savePaletteColors(f.ui.p.id, [e.sampleId]); toast('تم حفظ اللون'); ctx.go('color', { colorId: id }); },
    saveOne: async (el, f, ctx) => { const e = f.ui.p.entries[+el.dataset.i]; const id = e.colorId || (await ctx.repo.savePaletteColors(f.ui.p.id, [e.sampleId]))[0]; if (!e.colorId) toast('تم حفظ اللون'); return ctx.openCollectionsSheet([{ colorId: id, hex: e.hex }], 'manage'); },
    saveAll: async (el, f, ctx) => { const ids = f.ui.p.entries.filter((e) => !e.colorId).map((e) => e.sampleId); await ctx.repo.savePaletteColors(f.ui.p.id, ids); toast('تم حفظ الألوان في ألواني'); },
    toCol: async (el, f, ctx) => { const p = f.ui.p; const ids = await ctx.repo.savePaletteColors(p.id, p.entries.map((e) => e.sampleId)); return ctx.openCollectionsSheet(ids.map((id, i) => ({ colorId: id, hex: p.entries[i].hex })), 'add'); },
    remove: async (el, f, ctx) => { const e = f.ui.p.entries[+el.dataset.i]; await ctx.repo.removePaletteEntry(f.ui.p.id, e.sampleId); toast('تمت الإزالة من اللوحة'); },
    menu: (el, f, ctx) => {
      const s = openSheet(`<button class="list-row" data-m="rename">${ic('edit')}<span class="grow">تغيير الاسم</span></button><button class="list-row" data-m="copy">${ic('copy')}<span class="grow">نسخ الرموز</span></button><button class="list-row danger" data-m="del">${ic('trash')}<span class="grow">حذف اللوحة</span></button>`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-m]'); if (!b) return; closeSheet(); const p = f.ui.p;
        if (b.dataset.m === 'copy') return copyText(p.entries.map((x) => x.hex).join(' '), 'تم نسخ الرموز');
        if (b.dataset.m === 'rename') { const n = await promptSheet({ title: 'تغيير الاسم', value: p.name }); if (n) { await ctx.repo.renamePalette(p.id, n); toast('تم تغيير الاسم'); } return; }
        if (await confirmSheet({ title: 'حذف اللوحة «' + p.name + '»؟', body: 'تبقى الألوان التي حفظتها منها في ألواني.' })) { await ctx.repo.deletePalette(p.id); toast('تم حذف اللوحة'); ctx.back(); }
      };
    },
  },
};

// ---------- مجموعة (collection) ----------
const BAND_H = { 2: 190, 3: 150, 4: 118, 5: 98, 6: 84 };
export const collection = {
  title: 'المجموعة', live: true,
  async view(f, ctx) {
    const c = await ctx.repo.getCollection(f.params.id); f.ui.c = c;
    if (!c) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button></div>${empty('هذه المجموعة لم تعد موجودة.')}`;
    const n = c.colors.length, act = f.ui.edit ? 'remove' : 'color';
    let body;
    if (!n) body = empty('لا توجد ألوان في هذه المجموعة', 'add', 'إضافة لون', 'plus');
    else if (n === 1) { const x = c.colors[0], fg = textOn(x.hex); body = `<button class="c-one" data-act="${act}" data-id="${x.id}" style="background:${x.hex};color:${fg}">${f.ui.edit ? `<span class="c-x">${ic('close', 16)}</span>` : ''}<span class="tx"><span class="hero-name" style="display:block">${esc(x.name)}</span><span class="num">${x.hex}</span></span></button>`; }
    else if (n <= 6) body = `<div class="c-bands">${c.colors.map((x) => `<button class="c-band" data-act="${act}" data-id="${x.id}" style="height:${BAND_H[n]}px;background:${x.hex};color:${textOn(x.hex)}"><span><span class="nm">${esc(x.name)}</span><span class="hx num">${x.hex}</span></span>${f.ui.edit ? `<span class="c-x">${ic('close', 16)}</span>` : ''}</button>`).join('')}</div>`;
    else body = `<div class="c-count">${countColors(n)}</div><div class="c-strip">${c.colors.map((x) => `<i style="background:${x.hex}"></i>`).join('')}</div><div class="grid">${c.colors.map((x) => cell(x, f.ui.edit ? { act: 'remove', x: true } : {})).join('')}</div>`;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">${esc(c.name)}</h1>${n ? `<button class="text-btn" data-act="edit">${f.ui.edit ? 'تم' : 'تعديل'}</button>` : ''}<button class="icon-btn" data-act="menu" aria-label="خيارات المجموعة">${ic('more')}</button></div>
      <div class="scroll" style="padding-bottom:0">${body}</div>${n && !f.ui.edit ? `<div class="foot"><button class="btn btn-primary" data-act="add">${ic('plus', 20)}إضافة لون</button></div>` : ''}`;
  },
  acts: {
    color: (el, f, ctx) => ctx.go('color', { colorId: el.dataset.id }),
    edit: (el, f, ctx) => { f.ui.edit = !f.ui.edit; ctx.render({ keepScroll: true }); },
    remove: async (el, f, ctx) => {
      const id = el.dataset.id, cid = f.params.id; await ctx.repo.removeFromCollection(cid, id);
      if ((await ctx.repo.getCollection(cid)).colors.length === 0) f.ui.edit = false;
      toast('تمت الإزالة من المجموعة', { label: 'تراجع', fn: () => ctx.repo.addToCollection(cid, [id]) });
    },
    add: (el, f, ctx) => {
      const c = f.ui.c;
      const s = openSheet(`<div class="sheet-title">إضافة لون إلى «${esc(c.name)}»</div>
        <button class="list-row" data-a="cam">${ic('camera')}<span class="grow">الكاميرا</span></button><button class="list-row" data-a="img">${ic('images')}<span class="grow">اختيار صورة</span></button>
        <button class="list-row" data-a="saved">${ic('library')}<span class="grow">الألوان المحفوظة</span></button><button class="list-row" data-a="hex">${ic('hex')}<span class="grow">إدخال رمز اللون</span></button>`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return; closeSheet();
        if (b.dataset.a === 'cam') return ctx.go('camera', { target: c.id });
        if (b.dataset.a === 'img') { const si = await ctx.chooseImage(); if (si) ctx.go('picker', { key: si.key, target: c.id }); return; }
        if (b.dataset.a === 'saved') return ctx.go('pickSaved', { id: c.id });
        const hex = await ctx.hexEntry('إضافة إلى المجموعة'); if (!hex) return;
        const r = await ctx.repo.addCandidateToCollection(c.id, { hex, method: 'manual' });
        toast(r.status === 'duplicate' ? 'اللون موجود في المجموعة' : 'تمت الإضافة إلى مجموعة ' + c.name);
      };
    },
    menu: (el, f, ctx) => {
      const c = f.ui.c;
      const s = openSheet(`<button class="list-row" data-m="rename">${ic('edit')}<span class="grow">تغيير الاسم</span></button><button class="list-row danger" data-m="del">${ic('trash')}<span class="grow">حذف المجموعة</span></button>`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-m]'); if (!b) return; closeSheet();
        if (b.dataset.m === 'rename') {
          const n = await promptSheet({ title: 'تغيير الاسم', value: c.name, validate: async (v) => ((await ctx.repo.listCollections()).some((x) => x.name === v && x.id !== c.id) ? 'توجد مجموعة بهذا الاسم.' : null) });
          if (n) { await ctx.repo.renameCollection(c.id, n); toast('تم تغيير الاسم'); } return;
        }
        if (await confirmSheet({ title: 'حذف مجموعة «' + c.name + '»؟', body: 'تبقى الألوان في ألواني.' })) { await ctx.repo.deleteCollection(c.id); toast('تم حذف المجموعة'); ctx.back(); }
      };
    },
  },
};

// ---------- اختيار من الألوان المحفوظة (multi-select into a collection) ----------
export const pickSaved = {
  title: 'الألوان المحفوظة',
  async view(f, ctx) {
    const c = await ctx.repo.getCollection(f.params.id), all = await ctx.repo.listColors(); f.ui.sel = f.ui.sel || new Set();
    const inC = new Set(c.colors.map((x) => x.id)), n = f.ui.sel.size;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">الألوان المحفوظة</h1></div>
      <div class="scroll">${all.length ? `<div class="sec"><span class="lbl">الإضافة إلى «${esc(c.name)}»</span></div><div class="grid">${all.map((x) => (inC.has(x.id) ? cell(x, { act: 'noop', sel: true, dim: true }) : cell(x, { act: 'toggle', sel: f.ui.sel.has(x.id) }))).join('')}</div>` : empty('لا توجد ألوان محفوظة', 'cam', 'فتح الكاميرا', 'camera')}</div>
      ${all.length ? `<div class="foot"><button class="btn btn-primary" data-act="add"${n ? '' : ' disabled'}>${n ? 'إضافة ' + nObj(n) : 'اختر الألوان'}</button></div>` : ''}`;
  },
  acts: {
    toggle: (el, f, ctx) => { const id = el.dataset.id; f.ui.sel.has(id) ? f.ui.sel.delete(id) : f.ui.sel.add(id); ctx.render({ keepScroll: true }); },
    noop: () => toast('اللون موجود في المجموعة'),
    cam: (el, f, ctx) => ctx.replace('camera', { target: f.params.id }),
    add: async (el, f, ctx) => {
      const c = await ctx.repo.getCollection(f.params.id), r = await ctx.repo.addToCollection(f.params.id, [...f.ui.sel]);
      ctx.back(); toast(r.added === 1 ? 'تمت الإضافة إلى مجموعة ' + c.name : 'تمت إضافة ' + nObj(r.added) + ' إلى مجموعة ' + c.name);
    },
  },
};

// ---------- الإلهام (visual boards) ----------
export const boards = {
  title: 'الإلهام', live: true,
  async view(f, ctx) {
    const list = await ctx.repo.listBoards();
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">الإلهام</h1>${list.length ? `<button class="text-btn" data-act="new">${ic('plus', 20)}لوحة جديدة</button>` : ''}</div>
      <div class="scroll">${list.length ? list.map((b) => `<button class="list-row" data-act="open" data-id="${b.id}"><span class="board-th">${ic('board', 22)}</span><span class="grow"><span class="r-name">${esc(b.title)}</span><span class="r-sub">${b.items.length ? b.items.length + ' عناصر' : 'فارغة'} · ${fmtDate(b.updatedAt)}</span></span><span class="faint">${ic('forward', 20)}</span></button>`).join('')
        : `<div class="empty"><div class="empty-t">اجمع صورًا وألوانًا ولوحات وملاحظات في مكان واحد.</div><button class="btn btn-primary btn-auto" data-act="new">${ic('plus', 20)}لوحة جديدة</button></div>`}</div>`;
  },
  acts: {
    open: (el, f, ctx) => ctx.go('board', { id: el.dataset.id }),
    new: async (el, f, ctx) => { const t = await promptSheet({ title: 'لوحة جديدة', placeholder: 'مثال: إطلالة شتوية، ألوان الصالة', ok: 'إنشاء' }); if (!t) return; const b = await ctx.repo.createBoard(t); ctx.go('board', { id: b.id }); },
  },
};
export const board = {
  title: 'لوحة إلهام', live: true,
  async view(f, ctx) {
    const b = await ctx.repo.getBoard(f.params.id); f.ui.b = b;
    if (!b) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button></div>${empty('هذه اللوحة لم تعد موجودة.')}`;
    const ed = f.ui.edit, last = b.items.length - 1;
    const item = (it, i) => {
      const ctl = ed ? `<span class="b-ctl"><button class="icon-btn" data-act="move" data-id="${it.id}" data-d="-1" aria-label="تقديم"${i === 0 ? ' disabled' : ''}>${ic('up', 18)}</button><button class="icon-btn" data-act="move" data-id="${it.id}" data-d="1" aria-label="تأخير"${i === last ? ' disabled' : ''}>${ic('down', 18)}</button><button class="icon-btn danger-t" data-act="removeItem" data-id="${it.id}" aria-label="حذف">${ic('trash', 18)}</button></span>` : '';
      if (it.type === 'note') return `<div class="b-item b-note"><button class="b-body" data-act="editNote" data-id="${it.id}">${esc(it.text)}</button>${ctl}</div>`;
      if (!it.ref) return `<div class="b-item b-gone"><span class="t-cap">عنصر محذوف</span>${ctl}</div>`;
      if (it.type === 'image') return `<div class="b-item b-img"><button class="b-body" data-act="openSource" data-id="${it.refId}"><img alt="صورة" src="${blobURL('t' + it.refId, it.ref.thumb)}"></button>${ctl}</div>`;
      if (it.type === 'color') return `<div class="b-item"><button class="b-body b-color" data-act="openColor" data-id="${it.refId}" style="background:${it.ref.hex};color:${textOn(it.ref.hex)}"><span class="nm">${esc(it.ref.name)}</span><span class="num">${it.ref.hex}</span></button>${ctl}</div>`;
      return `<div class="b-item"><button class="b-body" data-act="openPalette" data-id="${it.refId}"><span class="pal">${it.ref.entries.map((e) => `<i style="background:${e.hex}"></i>`).join('')}</span><span class="r-sub" style="padding:6px 2px 0">${esc(it.ref.name)}</span></button>${ctl}</div>`;
    };
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">${esc(b.title)}</h1>${b.items.length ? `<button class="text-btn" data-act="edit">${ed ? 'تم' : 'تعديل'}</button>` : ''}<button class="icon-btn" data-act="menu" aria-label="المزيد">${ic('more')}</button></div>
      <div class="scroll">${b.items.length ? `<div class="b-grid">${b.items.map(item).join('')}</div>` : `<div class="empty"><div class="empty-t">أضف صورًا وألوانًا ولوحات وملاحظات.</div></div>`}</div>
      <div class="foot"><button class="btn btn-primary" data-act="add">${ic('plus', 20)}إضافة</button></div>`;
  },
  acts: {
    edit: (el, f, ctx) => { f.ui.edit = !f.ui.edit; ctx.render({ keepScroll: true }); },
    move: (el, f, ctx) => ctx.repo.moveBoardItem(f.params.id, el.dataset.id, Number(el.dataset.d)),
    removeItem: (el, f, ctx) => ctx.repo.removeBoardItem(f.params.id, el.dataset.id),
    openSource: (el, f, ctx) => !f.ui.edit && ctx.go('source', { imageId: el.dataset.id }),
    openColor: (el, f, ctx) => !f.ui.edit && ctx.go('color', { colorId: el.dataset.id }),
    openPalette: (el, f, ctx) => !f.ui.edit && ctx.go('palette', { id: el.dataset.id }),
    editNote: async (el, f, ctx) => { const it = f.ui.b.items.find((x) => x.id === el.dataset.id); const v = await promptSheet({ title: 'ملاحظة', value: it.text, multiline: true }); if (v !== null && v) await ctx.repo.updateBoardNote(f.params.id, it.id, v); },
    add: (el, f, ctx) => {
      const s = openSheet(`<div class="sheet-title">إضافة إلى اللوحة</div><button class="list-row" data-a="image">${ic('images')}<span class="grow">صورة</span></button><button class="list-row" data-a="color">${ic('colors')}<span class="grow">لون</span></button><button class="list-row" data-a="palette">${ic('palettes')}<span class="grow">لوحة ألوان</span></button><button class="list-row" data-a="note">${ic('note')}<span class="grow">ملاحظة</span></button>`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return; const id = f.params.id;
        if (b.dataset.a === 'note') { closeSheet(); const t = await promptSheet({ title: 'ملاحظة', multiline: true, ok: 'إضافة' }); if (t) await ctx.repo.addBoardItem(id, { type: 'note', text: t }); return; }
        if (b.dataset.a === 'image') {
          const imgs = await ctx.repo.listImages();
          const s2 = openSheet(`<div class="sheet-title">صورة</div><button class="list-row" data-i="new">${ic('upload')}<span class="grow">صورة جديدة من جهازك</span></button>${imgs.length ? `<div class="sec-label">المصادر المحفوظة</div><div class="src-grid">${imgs.map((im) => `<button class="src" data-i="${im.id}"><img alt="" src="${blobURL('t' + im.id, im.thumb)}"></button>`).join('')}</div>` : ''}`);
          s2.onclick = async (ev) => { const x = ev.target.closest('[data-i]'); if (!x) return; closeSheet(); let imgId = x.dataset.i; if (imgId === 'new') { const si = await ctx.chooseImage(); if (!si) return; imgId = await ctx.repo.storeImage(si); } await ctx.repo.addBoardItem(id, { type: 'image', refId: imgId }); };
          return;
        }
        if (b.dataset.a === 'color') {
          const cols = await ctx.repo.listColors(); if (!cols.length) { closeSheet(); return toast('لا توجد ألوان محفوظة بعد.'); }
          const s2 = openSheet(`<div class="sheet-title">لون</div><div class="grid g6">${cols.map((c) => `<button class="chip" data-c="${c.id}" style="aspect-ratio:1;background:${c.hex}" aria-label="${esc(c.name)} ${c.hex}"></button>`).join('')}</div>`);
          s2.onclick = async (ev) => { const x = ev.target.closest('[data-c]'); if (!x) return; closeSheet(); await ctx.repo.addBoardItem(id, { type: 'color', refId: x.dataset.c }); };
          return;
        }
        const pals = await ctx.repo.listPalettes(); if (!pals.length) { closeSheet(); return toast('لا توجد لوحات محفوظة بعد.'); }
        const s2 = openSheet(`<div class="sheet-title">لوحة ألوان</div>${pals.map((p) => `<button class="list-row pal-row" data-p="${p.id}"><span class="pal">${p.entries.map((e) => `<i style="background:${e.hex}"></i>`).join('')}</span><span class="r-name">${esc(p.name)}</span></button>`).join('')}`);
        s2.onclick = async (ev) => { const x = ev.target.closest('[data-p]'); if (!x) return; closeSheet(); await ctx.repo.addBoardItem(id, { type: 'palette', refId: x.dataset.p }); };
      };
    },
    menu: (el, f, ctx) => {
      const b = f.ui.b;
      const s = openSheet(`<button class="list-row" data-m="rename">${ic('edit')}<span class="grow">تغيير الاسم</span></button><button class="list-row danger" data-m="del">${ic('trash')}<span class="grow">حذف اللوحة</span></button>`);
      s.onclick = async (e) => {
        const x = e.target.closest('[data-m]'); if (!x) return; closeSheet();
        if (x.dataset.m === 'rename') { const t = await promptSheet({ title: 'تغيير الاسم', value: b.title }); if (t) await ctx.repo.renameBoard(b.id, t); return; }
        if (await confirmSheet({ title: 'حذف «' + b.title + '»؟', body: 'تبقى الصور والألوان واللوحات المحفوظة كما هي.' })) { await ctx.repo.deleteBoard(b.id); toast('تم حذف اللوحة'); ctx.back(); }
      };
    },
  },
};

// ---------- الإعدادات ----------
export const settings = {
  title: 'الإعدادات',
  async view(f, ctx) {
    const theme = await ctx.repo.getSetting('theme', 'auto'), reduced = await ctx.repo.getSetting('reduced', false);
    const [est, persisted, counts] = await Promise.all([ctx.repo.estimate(), ctx.repo.isPersisted(), ctx.repo.counts()]);
    const mb = (b) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0);
    const usage = est && est.usage != null ? `<span class="num">${mb(est.usage)}</span> ميغابايت مستخدمة${est.quota ? ` من نحو <span class="num">${mb(est.quota)}</span>` : ''}` : 'غير معروف';
    const row = (a, label, end = '', cls = '') => `<button class="list-row ${cls}" data-act="${a}"><span class="grow">${label}</span>${end}</button>`;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">الإعدادات</h1></div><div class="scroll">
      <div class="group-label">العرض</div><div class="group"><div class="list-row"><span class="grow">المظهر</span><div class="seg" role="radiogroup" aria-label="المظهر">${[['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']].map(([k, l]) => `<button data-act="theme" data-v="${k}" role="radio" aria-checked="${theme === k}" aria-pressed="${theme === k}">${l}</button>`).join('')}</div></div>
        <div class="list-row"><span class="grow">تقليل الحركة</span><button class="switch" role="switch" aria-label="تقليل الحركة" aria-checked="${!!reduced}" data-act="reduce"></button></div></div>
      <div class="group-label">الألوان والكاميرا</div><div class="group">${row('accuracy', 'دقة الألوان', `<span class="muted">${ic('info', 20)}</span>`)}${row('camPerm', 'إذن الكاميرا', `<span class="muted">${ic('info', 20)}</span>`)}</div>
      <div class="group-label">التخزين</div><div class="group"><div class="list-row"><span class="grow">${usage}</span></div>
        <div class="list-row"><span class="grow">${countColors(counts.colors)} · <span class="num">${counts.images}</span> صور مصدر · ${counts.palettes ? nPal(counts.palettes) : 'لا توجد لوحات'}</span></div>
        ${persisted ? `<div class="list-row"><span class="grow">التخزين الدائم مفعّل</span>${ic('check', 20)}</div>` : row('persist', 'طلب تخزين دائم', `<span class="t-cap">يقلّل احتمال حذف المتصفح للبيانات</span>`)}
        ${row('export', 'تصدير نسخة احتياطية', `<span class="muted">${ic('install', 20)}</span>`)}${row('import', 'استيراد نسخة احتياطية', `<span class="muted">${ic('upload', 20)}</span>`)}</div>
      <div class="group-label">الخصوصية</div><div class="group"><div class="list-row"><span class="grow t-body muted">صورك وألوانك محفوظة على هذا الجهاز فقط، في تخزين المتصفح. لا تُرفع إلى أي خادم ولا تُزامَن بين الأجهزة. إذا مسحت بيانات المتصفح تُحذف، فاحتفظ بنسخة احتياطية.</span></div></div>
      <div class="group">${row('wipe', 'حذف جميع البيانات', '', 'danger')}</div>
      <div class="about"><span class="logo" aria-hidden="true"><i></i><i></i></span><span class="t-cap">مرآة · الإصدار 1.0.0</span></div></div>`;
  },
  acts: {
    theme: async (el, f, ctx) => { await ctx.repo.setSetting('theme', el.dataset.v); (await import('../app.js')).applyTheme(el.dataset.v, await ctx.repo.getSetting('reduced', false)); ctx.render({ keepScroll: true }); },
    reduce: async (el, f, ctx) => { const v = !(await ctx.repo.getSetting('reduced', false)); await ctx.repo.setSetting('reduced', v); (await import('../app.js')).applyTheme(await ctx.repo.getSetting('theme', 'auto'), v); ctx.render({ keepScroll: true }); },
    accuracy: () => openSheet(`<div class="sheet-title">دقة الألوان</div><div class="sheet-pad t-body muted">${ACCURACY} للحصول على أدق نتيجة استخدم ضوء النهار غير المباشر وأبعد الظلال والانعكاسات عن اللون.</div><div class="sheet-pad" style="margin-top:14px"><button class="btn btn-secondary" data-sheet-close>حسنًا</button></div>`),
    camPerm: () => openSheet(`<div class="sheet-title">إذن الكاميرا</div><div class="sheet-pad t-body muted">يطلب التطبيق الكاميرا فقط عند فتحها، ويوقفها عند الخروج منها. يمكنك تغيير الإذن في أي وقت من إعدادات الموقع في المتصفح. تعمل الكاميرا فقط عبر اتصال آمن (https).</div><div class="sheet-pad" style="margin-top:14px"><button class="btn btn-secondary" data-sheet-close>حسنًا</button></div>`),
    persist: async (el, f, ctx) => { const ok = await ctx.repo.requestPersistence(); toast(ok ? 'تم تفعيل التخزين الدائم' : 'لم يوافق المتصفح على التخزين الدائم الآن', null, { error: !ok }); ctx.render({ keepScroll: true }); },
    export: async (el, f, ctx) => {
      ctx.busy(true, 'جارٍ تجهيز النسخة الاحتياطية…');
      try { const blob = await ctx.repo.exportBackup(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mirah-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast('تم تصدير النسخة الاحتياطية'); }
      finally { ctx.busy(false); }
    },
    import: (el, f, ctx) => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        const file = inp.files[0]; if (!file) return;
        if (!(await confirmSheet({ title: 'استبدال البيانات الحالية؟', body: 'ستحلّ النسخة الاحتياطية محلّ كل الألوان والصور والمجموعات الموجودة الآن.', ok: 'استيراد' }))) return;
        ctx.busy(true, 'جارٍ الاستيراد…');
        try { await ctx.repo.importBackup(await file.text()); ctx.app.images.clear(); toast('تم استيراد النسخة الاحتياطية'); } catch (e) { ctx.fail(e); } finally { ctx.busy(false); ctx.render(); }
      };
      inp.click();
    },
    wipe: async (el, f, ctx) => {
      if (!(await confirmSheet({ title: 'حذف جميع البيانات؟', body: 'سيتم حذف كل الألوان والصور واللوحات والمجموعات ولوحات الإلهام من هذا الجهاز. لا يمكن التراجع عن ذلك.' }))) return;
      await ctx.repo.wipeAll(); ctx.app.images.clear(); ctx.app.cmp = [null, null]; toast('تم حذف البيانات'); ctx.render();
    },
  },
};
