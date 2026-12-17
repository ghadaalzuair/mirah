// «المقارنة»: two colours from any source, a movable divider, their values and the CIEDE2000 difference.
import { ic } from '../ui/icons.js';
import { esc, copyText, toast, openSheet, closeSheet } from '../ui/dom.js';
import { colorValues, arabicName, deltaEHex, deltaEText, fmtRgb, fmtLab } from '../core/color.js';

export const compare = {
  title: 'المقارنة', live: true,
  async view(f, ctx) {
    const [a, b] = ctx.app.cmp, pos = f.ui.pos ?? 50;
    const savedIds = new Set((await ctx.repo.listColors()).map((c) => c.id));
    for (const s of [a, b]) if (s && s.colorId && !savedIds.has(s.colorId)) delete s.colorId; // deleted meanwhile → becomes an unsaved candidate
    const half = (c, i) => c ? `<div class="cf-side cf-${i}" style="background:${c.hex}"></div>` : `<button class="cf-side cf-${i} cf-empty" data-act="choose" data-i="${i}">${ic('plus', 26)}<span>اختيار لون</span></button>`;
    const meta = (c, i) => {
      if (!c) return `<div class="cm-col"><div class="r-name muted">${i === 0 ? 'اللون الأول' : 'اللون الثاني'}</div><button class="text-btn" data-act="choose" data-i="${i}">${ic('plus', 18)}اختيار لون</button></div>`;
      const v = colorValues(c.hex), row = (k, val, hex) => `<button class="cm-val" data-act="copy" data-v="${hex ? val : k + ' ' + val}" aria-label="نسخ ${k}"><span class="k num">${k}</span><span class="num">${val}</span></button>`;
      return `<div class="cm-col"><div class="r-name">${esc(c.name || arabicName(c.hex))}</div>${row('HEX', v.hex, true)}${row('RGB', fmtRgb(v.rgb))}${row('LAB', fmtLab(v.lab))}
        <div class="cm-acts"><button class="text-btn" data-act="choose" data-i="${i}">${ic('edit', 18)}تغيير</button><button class="text-btn" data-act="saveOne" data-i="${i}">${ic(c.colorId ? 'saved' : 'save', 18)}${c.colorId ? 'محفوظ' : 'حفظ'}</button></div></div>`;
    };
    let res = '';
    if (a && b) {
      const de = deltaEHex(a.hex, b.hex), t = deltaEText(de); // from unrounded LAB
      res = `<div class="result" aria-live="polite"><div class="row"><span class="grow verdict">${t[0]}</span><button class="row muted" data-act="deInfo" style="gap:6px"><span class="num de" id="de">ΔE00 ${de.toFixed(2)}</span>${ic('info', 18)}</button></div><div class="t-body muted">${t[1]}</div></div>`;
    }
    return `<div class="bar root"><h1 class="t-title">المقارنة</h1>${a && b ? `<button class="icon-btn" data-act="swap" aria-label="تبديل اللونين">${ic('swap')}</button>` : ''}</div>
      <div class="scroll"><div class="cfield" id="cfield" style="--pos:${pos}%">${half(a, 0)}${half(b, 1)}
        ${a && b ? `<div class="cf-handle" id="cfh" role="slider" tabindex="0" aria-label="الفاصل بين اللونين" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pos)}"><span></span></div>` : ''}</div>
        <div class="cm-grid">${meta(a, 0)}${meta(b, 1)}</div>${res}</div>
      ${a && b ? `<div class="foot"><button class="btn btn-secondary" data-act="saveBoth">${ic('plus', 20)}حفظ اللونين أو إضافتهما إلى مجموعة</button></div>` : ''}`;
  },
  mount(root, f) {
    const field = root.querySelector('#cfield'), h = root.querySelector('#cfh'); if (!h) return;
    const set = (p) => { f.ui.pos = Math.max(0, Math.min(100, p)); field.style.setProperty('--pos', f.ui.pos + '%'); h.setAttribute('aria-valuenow', Math.round(f.ui.pos)); };
    let drag = false;
    // The first colour sits on the right (RTL start); the divider position is the first colour's share from the right.
    const fromEvent = (e) => { const r = field.getBoundingClientRect(); set(((r.right - e.clientX) / r.width) * 100); };
    const down = (e) => { drag = true; field.setPointerCapture(e.pointerId); fromEvent(e); }, move = (e) => drag && fromEvent(e), up = () => { drag = false; };
    field.addEventListener('pointerdown', down); field.addEventListener('pointermove', move); field.addEventListener('pointerup', up); field.addEventListener('pointercancel', up);
    h.addEventListener('keydown', (e) => { const d = e.shiftKey ? 10 : 2; if (e.key === 'ArrowLeft') { set(f.ui.pos + d); e.preventDefault(); } if (e.key === 'ArrowRight') { set(f.ui.pos - d); e.preventDefault(); } if (e.key === 'Home') set(100); if (e.key === 'End') set(0); });
    if (f.ui.pos === undefined) f.ui.pos = 50;
  },
  acts: {
    copy: (el) => copyText(el.dataset.v, el.dataset.v.startsWith('#') ? 'تم نسخ الرمز' : 'تم نسخ القيمة'),
    swap: (el, f, ctx) => { ctx.app.cmp.reverse(); ctx.render({ keepScroll: true }); },
    deInfo: () => openSheet(`<div class="sheet-title">ما معنى ΔE00؟</div><div class="sheet-pad t-body muted">يقيس ΔE00 (معادلة CIEDE2000) الفرق بين لونين كما تراه العين. كلما قلّ الرقم زاد التشابه. أقل من 1: لا يكاد يُرى فرق. أكثر من 5: لونان مختلفان بوضوح. الألوان المأخوذة من الكاميرا أو الصور تقريبية، فتأثّر النتيجة بالإضاءة.</div><div class="sheet-pad" style="margin-top:14px"><button class="btn btn-secondary" data-sheet-close>حسنًا</button></div>`),
    saveOne: (el, f, ctx) => { const c = ctx.app.cmp[+el.dataset.i]; return c.colorId ? ctx.openCollectionsSheet([{ colorId: c.colorId, hex: c.hex }], 'manage') : ctx.openCollectionsSheet([c], 'save', { onDone: () => ctx.render({ keepScroll: true }) }); },
    saveBoth: (el, f, ctx) => ctx.openCollectionsSheet(ctx.app.cmp.map((c) => (c.colorId ? { colorId: c.colorId, hex: c.hex } : c)), 'add', { onDone: () => ctx.render({ keepScroll: true }) }),
    choose: async (el, f, ctx) => {
      const i = +el.dataset.i, saved = (await ctx.repo.listColors()).slice(0, 30);
      const s = openSheet(`<div class="sheet-title">${i === 0 ? 'اختيار اللون الأول' : 'اختيار اللون الثاني'}</div>
        <button class="list-row" data-c="cam">${ic('camera')}<span class="grow">الكاميرا</span></button><button class="list-row" data-c="img">${ic('images')}<span class="grow">اختيار صورة</span></button><button class="list-row" data-c="hex">${ic('hex')}<span class="grow">إدخال رمز اللون</span></button>
        ${saved.length ? `<div class="sec-label">الألوان المحفوظة</div><div class="grid g6">${saved.map((c) => `<button class="chip" data-c="saved" data-id="${c.id}" data-h="${c.hex}" style="aspect-ratio:1;background:${c.hex}" aria-label="${esc(c.name)} ${c.hex}"></button>`).join('')}</div>` : ''}`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c; closeSheet();
        if (k === 'cam') return ctx.go('camera', { pick: i });
        if (k === 'img') { const si = await ctx.chooseImage(); if (si) ctx.go('picker', { key: si.key, pick: i }); return; }
        if (k === 'hex') { const hex = await ctx.hexEntry('استخدام اللون'); if (hex) { ctx.app.cmp[i] = { hex, method: 'compare' }; ctx.render(); } return; }
        if (k === 'saved') { const c = saved.find((x) => x.id === b.dataset.id); ctx.app.cmp[i] = { colorId: c.id, hex: c.hex, name: c.name }; ctx.render(); }
      };
    },
  },
};
