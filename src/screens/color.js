// Colour details (with its source memory) and colour harmony.
import { ic } from '../ui/icons.js';
import { esc, copyText, toast, openSheet, closeSheet, confirmSheet, promptSheet, fmtDate, METHOD_LABEL } from '../ui/dom.js';
import { Stage } from '../ui/stage.js';
import { colorValues, arabicName, textOn, fmtRgb, fmtHsl, fmtLab, harmony as harmonyOf, HARMONY_TYPES, isNeutral, hexToHsl } from '../core/color.js';
import { openStoredImage } from './discover.js';

async function load(f, ctx) {
  if (f.params.colorId) {
    const d = await ctx.repo.getColor(f.params.colorId); if (!d) return null;
    return { saved: true, id: d.color.id, hex: d.color.hex, name: d.color.name, note: d.color.note, method: d.sample ? d.sample.method : 'manual', createdAt: d.color.createdAt,
      x: d.sample && d.sample.x, y: d.sample && d.sample.y, imageId: d.image && d.image.id, image: d.image, sourceRemoved: d.sourceRemoved, siblings: d.siblings, collections: d.collections };
  }
  const c = f.params.candidate;
  return { saved: false, hex: c.hex, name: arabicName(c.hex), method: c.method, x: c.x, y: c.y, session: c.image || null, candidate: c, siblings: [], collections: [] };
}
const valRow = (k, v, isHex) => `<div class="val"><span class="k num">${k}</span><span class="v num${isHex ? '' : ' s'}">${v}</span><button class="icon-btn" data-act="copy" data-v="${isHex ? v : k + ' ' + v}" data-hex="${isHex ? 1 : ''}" aria-label="نسخ ${k}">${ic('copy', 20)}</button></div>`;

export const color = {
  live: true, title: (f) => 'تفاصيل اللون',
  async view(f, ctx) {
    const d = await load(f, ctx); f.ui.d = d;
    if (!d) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button></div><div class="empty"><div class="empty-t">هذا اللون لم يعد محفوظًا.</div><button class="btn btn-primary btn-auto" data-act="back">رجوع</button></div>`;
    const v = colorValues(d.hex), fg = textOn(d.hex), mut = fg === '#FFFFFF' ? 'rgba(255,255,255,.76)' : 'rgba(22,21,20,.62)';
    const hasSrc = (d.saved && d.image) || (!d.saved && d.session);
    const prev = ctx.app.stacks[ctx.app.tab].slice(-2, -1)[0];
    const cont = prev && prev.name === 'picker' ? ['backToPicker', ctx.app.images.get(prev.params.key)?.method === 'camera' ? 'متابعة المسح' : 'اختيار لون آخر'] : null;
    const src = hasSrc ? `<div class="src-block"><div class="stage stage-src" id="srcstage" aria-label="مكان اللون في الصورة الأصلية"></div>
        <div class="src-meta"><span class="grow t-cap">${METHOD_LABEL[d.method] || ''}${d.saved ? ' · ' + fmtDate(d.createdAt) : ''}</span>${d.saved ? `<button class="text-btn" data-act="source">${ic('source', 20)}عرض المصدر</button>` : ''}</div></div>`
      : d.sourceRemoved ? `<p class="note">الصورة الأصلية غير متاحة. ما زالت قيم اللون محفوظة كاملة.</p>`
      : `<p class="note">${METHOD_LABEL[d.method] || ''}${d.saved ? ' · ' + fmtDate(d.createdAt) : ''}</p>`;
    const sib = d.siblings.length ? `<div class="sec"><span class="lbl">ألوان أخرى من الصورة نفسها</span></div><div class="sib-row">${d.siblings.map((s) => `<button class="chip sib" data-act="sibling" data-id="${s.id}" style="background:${s.hex}" aria-label="${esc(s.name)} ${s.hex}"></button>`).join('')}</div>` : '';
    const note = d.saved ? `<button class="note-row" data-act="note">${ic('note', 20)}<span class="grow">${d.note ? esc(d.note) : '<span class="muted">إضافة ملاحظة</span>'}</span></button>` : '';
    const foot = d.saved
      ? `<button class="status" data-act="collections"><span class="status-ic">${ic('check', 14)}</span><span class="grow">محفوظ في ألواني${d.collections.length ? `<span class="status-c"> · ${esc(d.collections.map((c) => c.name).join('، '))}</span>` : ''}</span><span class="status-e">تعديل</span></button>
         <div class="btn-row"><button class="btn btn-secondary" data-act="collections">${ic('plus', 20)}إضافة إلى مجموعة</button>${cont ? `<button class="btn btn-primary" data-act="${cont[0]}">${cont[1]}</button>` : ''}</div>`
      : `<div class="btn-row"><button class="btn btn-primary" data-act="save">${ic('save', 20)}حفظ اللون</button>${cont ? `<button class="btn btn-secondary" data-act="${cont[0]}">${cont[1]}</button>` : ''}</div>`;
    return `<div class="hero" style="background:${d.hex};color:${fg}"><div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><span class="grow"></span><button class="icon-btn" data-act="menu" aria-label="المزيد">${ic('more')}</button></div>
      <div class="hero-text"><h1 class="hero-name">${esc(d.name)}</h1><div class="num" style="font-size:15px;color:${mut}">${d.hex}</div></div></div>
      <div class="scroll">${src}${sib}
        <div class="vals">${valRow('HEX', v.hex, true)}${valRow('RGB', fmtRgb(v.rgb))}${valRow('HSL', fmtHsl(v.hsl))}${valRow('LAB', fmtLab(v.lab))}</div>
        ${note}
        <div class="acts"><button data-act="harmony">${ic('harmony', 22)}تناسق الألوان</button><button data-act="compare">${ic('compare', 22)}مقارنة</button></div>
      </div><div class="foot">${foot}</div>`;
  },
  mount(root, f, ctx) {
    const d = f.ui.d; if (!d) return;
    const el = root.querySelector('#srcstage'); if (!el) return;
    let st = null, dead = false;
    const show = (si) => { if (!si || dead) return; st = new Stage(el, si, { mode: 'view', markers: Number.isFinite(d.x) ? [{ id: 'self', x: d.x, y: d.y, hex: d.hex, n: '', active: true, label: 'مكان اللون' }] : [] }); if (Number.isFinite(d.x)) { const [l, t] = st.toScreen(d.x, d.y); st.zoomAt(l, t, st.fs * 1.0001); } };
    if (d.saved) openStoredImage(ctx, d.imageId).then(show).catch(() => {}); else show(d.session);
    return () => { dead = true; if (st) st.destroy(); };
  },
  acts: {
    copy: (el) => copyText(el.dataset.v, el.dataset.hex ? 'تم نسخ الرمز' : 'تم نسخ القيمة'),
    source: (el, f, ctx) => ctx.go('source', { imageId: f.ui.d.imageId }),
    sibling: (el, f, ctx) => ctx.go('color', { colorId: el.dataset.id }),
    harmony: (el, f, ctx) => ctx.go('harmony', { hex: f.ui.d.hex, type: 'analog' }),
    compare: (el, f, ctx) => {
      const d = f.ui.d; ctx.app.cmp[0] = d.saved ? { colorId: d.id, hex: d.hex } : d.candidate;
      ctx.switchTab('cmp', { reset: true });
    },
    backToPicker: (el, f, ctx) => { const prev = ctx.app.stacks[ctx.app.tab].slice(-2, -1)[0], si = ctx.app.images.get(prev.params.key); if (si && si.method === 'camera') ctx.popTo('camera'); else ctx.back(); },
    save: async (el, f, ctx) => {
      await ctx.openCollectionsSheet([f.ui.d.candidate], 'save', { onDone: (r) => { const id = f.ui.d.candidate.colorId; if (id) { f.params = { colorId: id }; ctx.render({ keepScroll: true }); } } });
    },
    collections: (el, f, ctx) => ctx.openCollectionsSheet([{ colorId: f.ui.d.id, hex: f.ui.d.hex, name: f.ui.d.name }], 'manage', { onDone: () => ctx.render({ keepScroll: true }) }),
    note: async (el, f, ctx) => { const v = await promptSheet({ title: 'ملاحظة', value: f.ui.d.note || '', placeholder: 'مثال: قميص من المتجر، إضاءة نهارية', multiline: true }); if (v === null) return; await ctx.repo.updateColor(f.ui.d.id, { note: v }); toast('تم حفظ الملاحظة'); },
    menu: (el, f, ctx) => {
      const d = f.ui.d;
      const s = openSheet(`${d.saved ? `<button class="list-row" data-m="rename">${ic('edit')}<span class="grow">تغيير الاسم</span></button>` : ''}<button class="list-row" data-m="copyall">${ic('copy')}<span class="grow">نسخ كل القيم</span></button>${d.saved ? `<button class="list-row danger" data-m="del">${ic('trash')}<span class="grow">حذف من ألواني</span></button>` : ''}`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-m]'); if (!b) return; closeSheet();
        const v = colorValues(d.hex);
        if (b.dataset.m === 'copyall') return copyText(`HEX ${v.hex}\nRGB ${fmtRgb(v.rgb)}\nHSL ${fmtHsl(v.hsl)}\nLAB ${fmtLab(v.lab)}`, 'تم نسخ القيم');
        if (b.dataset.m === 'rename') { const n = await promptSheet({ title: 'تغيير الاسم', value: d.name }); if (n) { await ctx.repo.updateColor(d.id, { name: n }); toast('تم تغيير الاسم'); } return; }
        if (b.dataset.m === 'del') {
          const body = d.collections.length ? 'سيُحذف أيضًا من: ' + d.collections.map((c) => c.name).join('، ') + '.' : '';
          if (!(await confirmSheet({ title: 'حذف اللون من ألواني؟', body }))) return;
          await ctx.repo.deleteColors([d.id]); toast('تم حذف اللون'); ctx.back();
        }
      };
    },
  },
};

// ---------- تناسق الألوان ----------
function strip(hx, base) { let o = ''; for (let i = 0; i < 5; i++) { const h = hx[i]; o += `<i class="${h === base ? 'base' : ''}" style="${h ? `flex-grow:1;background-color:${h};--fg:${textOn(h)}` : `flex-grow:0;background-color:${hx[hx.length - 1]}`}"></i>`; } return o; }
export const harmony = {
  title: 'تناسق الألوان', live: true,
  async view(f, ctx) {
    const base = f.params.hex, neutral = isNeutral(base); if (neutral) f.params.type = 'mono';
    const type = f.params.type || 'analog', hx = harmonyOf(base, type);
    const saved = await ctx.repo.listColors(); const byHex = new Map(saved.map((c) => [c.hex, c]));
    const pals = await ctx.repo.listPalettes(); const palSaved = pals.some((p) => p.kind === 'harmony' && p.entries.map((e) => e.hex).join() === hx.join());
    f.ui.hx = hx; f.ui.byHex = byHex;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">تناسق الألوان</h1></div>
      <div class="hstrip" aria-hidden="true">${strip(hx, base)}</div>
      <div class="hsel" role="radiogroup" aria-label="نوع التناسق">${HARMONY_TYPES.map(([t, label]) => { const c = harmonyOf(base, t), off = neutral && t !== 'mono'; return `<button class="hopt" role="radio" data-act="type" data-t="${t}" aria-checked="${t === type}"${off ? ' disabled' : ''}><span class="hdots n${c.length}">${c.map((h) => `<i style="background:${h}"></i>`).join('')}</span><span class="hlab">${label}</span></button>`; }).join('')}</div>
      <div class="scroll"><div class="hlist">${hx.map((h) => { const s = byHex.get(h); return `<div class="list-row"><button class="row grow" data-act="open" data-h="${h}"><span class="chip" style="width:40px;height:40px;background:${h}"></span><span class="grow"><span class="r-name">${esc(s ? s.name : arabicName(h))}${h === base ? ' <span class="t-cap">· الأصل</span>' : ''}</span><span class="r-sub num">${h}</span></span></button>
        <button class="icon-btn" data-act="copy" data-h="${h}" aria-label="نسخ الرمز">${ic('copy', 20)}</button><button class="icon-btn${s ? '' : ' muted'}" data-act="saveOne" data-h="${h}" aria-label="${s ? 'محفوظ — إضافة إلى مجموعة' : 'حفظ اللون'}">${ic(s ? 'saved' : 'save', 22)}</button></div>`; }).join('')}</div></div>
      <div class="foot"><div class="btn-row">${palSaved ? `<button class="btn btn-secondary" data-act="viewPals">${ic('check', 20)}اللوحة محفوظة</button>` : `<button class="btn btn-primary" data-act="savePal">${ic('palettes', 20)}حفظ اللوحة</button>`}<button class="btn btn-secondary" data-act="addAll">${ic('plus', 20)}إضافة إلى مجموعة</button></div></div>`;
  },
  acts: {
    type: (el, f, ctx) => { f.params.type = el.dataset.t; ctx.render({ keepScroll: true }); },
    copy: (el) => copyText(el.dataset.h),
    open: (el, f, ctx) => { const s = f.ui.byHex.get(el.dataset.h); ctx.go('color', s ? { colorId: s.id } : { candidate: { hex: el.dataset.h, method: 'harmony' } }); },
    saveOne: (el, f, ctx) => { const h = el.dataset.h, s = f.ui.byHex.get(h); return s ? ctx.openCollectionsSheet([{ colorId: s.id, hex: h, name: s.name }], 'manage') : ctx.openCollectionsSheet([{ hex: h, method: 'harmony' }], 'save'); },
    addAll: (el, f, ctx) => ctx.openCollectionsSheet(f.ui.hx.map((h) => { const s = f.ui.byHex.get(h); return s ? { colorId: s.id, hex: h } : { hex: h, method: 'harmony' }; }), 'add'),
    savePal: async (el, f, ctx) => {
      const label = HARMONY_TYPES.find((t) => t[0] === (f.params.type || 'analog'))[1];
      const name = await promptSheet({ title: 'حفظ اللوحة', value: label + ' — ' + arabicName(f.params.hex) }); if (!name) return;
      await ctx.repo.savePalette({ name, kind: 'harmony', harmonyType: f.params.type || 'analog', baseHex: f.params.hex, entries: f.ui.hx.map((hex) => ({ hex })) });
      toast('تم حفظ اللوحة', { label: 'عرض', fn: () => { ctx.switchTab('lib', { reset: true }); ctx.app.libPart = 'pals'; ctx.render(); } });
    },
    viewPals: (el, f, ctx) => { ctx.app.libPart = 'pals'; ctx.switchTab('lib', { reset: true }); },
  },
};
