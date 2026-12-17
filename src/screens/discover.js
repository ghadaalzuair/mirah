// «اكتشاف»: the discovery home, the live camera, picking a colour from a photo or a captured frame, automatic
// palette extraction, and the source view that shows where saved colours came from.
import { ic } from '../ui/icons.js';
import { esc, copyText, toast, openSheet, closeSheet, confirmSheet, promptSheet } from '../ui/dom.js';
import { Stage } from '../ui/stage.js';
import { arabicName, textOn, countColors } from '../core/color.js';
import { sampleAt } from '../core/sampling.js';
import { extractPalette } from '../core/palette.js';
import { fromCanvas, fromStored, smallCopy } from '../media/image.js';

const urls = new Map();
export function blobURL(id, blob) { if (!blob) return ''; if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob)); return urls.get(id); }
const camLabel = (m) => (m === 'camera' ? 'camera' : 'image');

/** Opens a stored source image as a SessionImage (cached). */
export async function openStoredImage(ctx, imageId) {
  if (ctx.app.images.has(imageId)) return ctx.app.images.get(imageId);
  const rec = await ctx.repo.getImage(imageId); if (!rec) return null;
  const si = await fromStored(rec); ctx.app.images.set(imageId, si); return si;
}
/** The line at the top of the picker / camera panel saying where a colour will go. */
async function modeLine(ctx, p) {
  if (p.target) { const c = await ctx.repo.getCollection(p.target); if (!c) return ''; return `<div class="mode">${ctx.mosaic(c.colors.slice(-4).reverse().map((x) => x.hex), 'sm')}<div class="grow"><div class="mode-t">الإضافة إلى «${esc(c.name)}»</div><div class="t-cap">${countColors(c.colors.length)}</div></div><button class="mode-done" data-act="endTarget">تم</button></div>`; }
  if (p.pick !== undefined && p.pick !== null) return `<div class="mode"><span class="mode-ic">${ic('compare', 22)}</span><div class="grow mode-t">${p.pick === 0 ? 'اختيار اللون الأول للمقارنة' : 'اختيار اللون الثاني للمقارنة'}</div><button class="mode-done" data-act="endPick">إلغاء</button></div>`;
  return '';
}
const endModes = { endTarget: (el, f, ctx) => ctx.popTo('collection'), endPick: (el, f, ctx) => ctx.popTo('compare') };
export const ACCURACY = 'القيم المستخرجة تقريبية وليست قياسًا مضمونًا للون الحقيقي. تتأثر بالإضاءة، وتوازن الأبيض، ومستشعر الكاميرا، والانعكاسات، والظلال، ومعالجة الصورة في الجهاز.';

// ---------- اكتشاف (home) ----------
export const discover = {
  title: 'اكتشاف', live: true,
  async view(f, ctx) {
    const [images, colors] = await Promise.all([ctx.repo.listImages(), ctx.repo.listColors({ sort: 'new' })]);
    const recentSrc = images.slice(0, 8), recent = colors.slice(0, 12);
    return `<div class="bar root"><h1 class="t-title">اكتشاف</h1><button class="icon-btn" data-act="settings" aria-label="الإعدادات">${ic('settings')}</button></div>
    <div class="scroll">
      <div class="start">
        <button class="start-btn" data-act="camera">${ic('camera', 34)}<span>فتح الكاميرا</span></button>
        <button class="start-btn" data-act="image">${ic('images', 34)}<span>اختيار صورة</span></button>
      </div>
      <div class="sheet-pad"><button class="text-btn" data-act="hex">${ic('hex', 20)}إدخال رمز اللون</button></div>
      ${recentSrc.length ? `<div class="sec"><span class="lbl">المصادر الأخيرة</span></div><div class="src-row">${recentSrc.map((im) => `<button class="src" data-act="source" data-id="${im.id}" aria-label="مصدر فيه ${countColors(im.colorCount)}"><img alt="" src="${blobURL('t' + im.id, im.thumb)}"><span class="src-n num">${im.colorCount}</span></button>`).join('')}</div>` : ''}
      ${recent.length ? `<div class="sec"><span class="lbl">آخر الألوان المحفوظة</span></div><div class="grid">${recent.map((c) => `<button class="cell" data-act="color" data-id="${c.id}"><span class="chip" style="background:${c.hex}">${c.hasSource ? `<span class="src-dot" aria-hidden="true"></span>` : ''}</span><span class="n">${esc(c.name)}</span><span class="h num">${c.hex}</span></button>`).join('')}</div>` : `<p class="hint-p">الألوان التي تحفظها تتذكّر الصورة والموضع الذي جاءت منه.</p>`}
    </div>`;
  },
  acts: {
    settings: (el, f, ctx) => ctx.go('settings'),
    camera: (el, f, ctx) => ctx.go('camera', {}),
    image: async (el, f, ctx) => { const si = await ctx.chooseImage(); if (si) ctx.go('picker', { key: si.key }); },
    hex: async (el, f, ctx) => { const hex = await ctx.hexEntry(); if (hex) ctx.go('color', { candidate: { hex, method: 'manual' } }); },
    source: (el, f, ctx) => ctx.go('source', { imageId: el.dataset.id }),
    color: (el, f, ctx) => ctx.go('color', { colorId: el.dataset.id }),
  },
};

// ---------- الكاميرا ----------
const CAM_ERR = {
  insecure: ['تحتاج الكاميرا إلى اتصال آمن', 'افتح التطبيق عبر رابط يبدأ بـ https، أو اختر صورة بدلًا من ذلك.'],
  unsupported: ['المتصفح لا يدعم الكاميرا', 'جرّب متصفحًا حديثًا، أو اختر صورة بدلًا من ذلك.'],
  denied: ['لا يمكن الوصول إلى الكاميرا', 'اسمح باستخدام الكاميرا من إعدادات المتصفح، ثم حاول مرة أخرى.'],
  nocam: ['لا توجد كاميرا متاحة', 'يمكنك اختيار صورة أو إدخال رمز اللون.'],
  busy: ['الكاميرا مستخدمة الآن', 'أغلق التطبيقات الأخرى التي تستخدم الكاميرا، ثم حاول مرة أخرى.'],
  failed: ['تعذّر تشغيل الكاميرا', 'حاول مرة أخرى، أو اختر صورة بدلًا من ذلك.'],
};
export const camera = {
  fullscreen: true, title: 'الكاميرا',
  async view(f, ctx) {
    const mode = await modeLine(ctx, f.params);
    return `<div class="cam" id="cam"><video id="vid" playsinline muted autoplay></video><div class="reticle" id="ret" hidden></div>
      <div class="cam-msg" id="cmsg" role="status"><span class="spin" aria-hidden="true"></span><span>جارٍ تشغيل الكاميرا…</span></div></div>
      <div class="cam-top"><button class="cam-btn" data-act="back" aria-label="رجوع">${ic('back', 22)}</button>
        <span class="grow"></span><button class="cam-btn" data-act="info" aria-label="دقة الألوان">${ic('info', 22)}</button><button class="cam-btn" data-act="flip" id="flip" aria-label="تبديل الكاميرا" hidden>${ic('flip', 22)}</button></div>
      <div class="dock">${mode}<div class="live" aria-live="polite"><span class="chip" id="lsw"></span><div class="grow"><div class="live-name" id="lname">—</div><div class="live-hex num" id="lhex">—</div></div></div>
        <div class="dock-row"><button class="side" data-act="image">${ic('images')}صورة</button>
        <button class="shutter" data-act="capture" id="shutter" aria-label="التقاط" disabled><i id="shut"></i></button>
        <button class="side" data-act="hex">${ic('hex')}رمز اللون</button></div></div>`;
  },
  mount(root, f, ctx) {
    const video = root.querySelector('#vid'), ret = root.querySelector('#ret'), msg = root.querySelector('#cmsg');
    let stream = null, timer = 0, alive = true, starting = false;
    const tiny = document.createElement('canvas'); tiny.width = 9; tiny.height = 9; const tctx = tiny.getContext('2d', { willReadFrequently: true });
    const showError = (code) => {
      const [t, b] = CAM_ERR[code] || CAM_ERR.failed; f.ui.error = code;
      msg.innerHTML = `<div class="t-h" style="color:#fff">${t}</div><div class="t-body" style="color:rgba(255,255,255,.75)">${b}</div><div class="actions">${code === 'insecure' || code === 'unsupported' || code === 'nocam' ? '' : '<button class="btn btn-light" data-act="retryCam">حاول مرة أخرى</button>'}<button class="btn btn-ghost-light" data-act="image">اختيار صورة</button></div>`;
      msg.classList.add('err'); msg.hidden = false; ret.hidden = true; root.querySelector('#shutter').disabled = true;
    };
    // Maps the on-screen reticle (centre of the visible camera area) into video pixels for object-fit: cover.
    const map = () => {
      const vw = video.videoWidth, vh = video.videoHeight, W = video.clientWidth, H = video.clientHeight; if (!vw || !W) return null;
      const dock = root.querySelector('.dock'), rx = W / 2, ry = (H - dock.offsetHeight) / 2 + 10;
      const k = Math.max(W / vw, H / vh), ox = (W - vw * k) / 2, oy = (H - vh * k) / 2;
      ret.style.left = rx + 'px'; ret.style.top = ry + 'px';
      return { sx: Math.min(vw - 1, Math.max(0, (rx - ox) / k)), sy: Math.min(vh - 1, Math.max(0, (ry - oy) / k)), vw, vh };
    };
    const tick = () => {
      if (!alive || !stream) return;
      const m = map();
      if (m) {
        tctx.drawImage(video, Math.round(m.sx) - 4, Math.round(m.sy) - 4, 9, 9, 0, 0, 9, 9);
        const s = sampleAt(tctx.getImageData(0, 0, 9, 9), 4, 4, 2);
        if (s && s.hex !== f.ui.live) { f.ui.live = s.hex; root.querySelector('#lsw').style.background = s.hex; root.querySelector('#shut').style.background = s.hex; root.querySelector('#lname').textContent = arabicName(s.hex); root.querySelector('#lhex').textContent = s.hex; }
      }
      timer = setTimeout(() => requestAnimationFrame(tick), 110);
    };
    const stop = () => { clearTimeout(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; };
    const start = async () => {
      if (starting) return; starting = true; stop();
      msg.className = 'cam-msg'; msg.hidden = false; msg.innerHTML = '<span class="spin" aria-hidden="true"></span><span>جارٍ تشغيل الكاميرا…</span>';
      try {
        if (!window.isSecureContext) return showError('insecure');
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return showError('unsupported');
        const facing = f.ui.facing || 'environment';
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; video.srcObject = s; await video.play().catch(() => {});
        video.classList.toggle('mirror', facing === 'user');
        msg.hidden = true; ret.hidden = false; root.querySelector('#shutter').disabled = false;
        try { const devs = await navigator.mediaDevices.enumerateDevices(); root.querySelector('#flip').hidden = devs.filter((d) => d.kind === 'videoinput').length < 2; } catch { /* optional */ }
        tick();
      } catch (e) {
        const n = e && e.name;
        showError(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocam' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'failed');
      } finally { starting = false; }
    };
    f.ui.start = start;
    f.ui.capture = async () => {
      if (!stream || !video.videoWidth) return;
      const m = map(), c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      const x = c.getContext('2d'); if (video.classList.contains('mirror')) { x.translate(c.width, 0); x.scale(-1, 1); }
      x.drawImage(video, 0, 0); ctx.busy(true, 'جارٍ تجهيز اللقطة…');
      try {
        const si = await fromCanvas(c, 'camera'); ctx.app.images.set(si.key, si);
        const point = { x: (Math.floor(video.classList.contains('mirror') ? c.width - 1 - m.sx : m.sx) + 0.5) / c.width, y: (Math.floor(m.sy) + 0.5) / c.height };
        ctx.go('picker', { key: si.key, point, target: f.params.target, pick: f.params.pick });
      } catch (e) { ctx.fail(e); } finally { ctx.busy(false); }
    };
    const vis = () => { if (document.hidden) stop(); else if (alive) start(); };
    document.addEventListener('visibilitychange', vis);
    start();
    return () => { alive = false; document.removeEventListener('visibilitychange', vis); stop(); };
  },
  key(e, f) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); f.ui.capture && f.ui.capture(); } },
  acts: {
    ...endModes,
    capture: (el, f) => f.ui.capture(),
    retryCam: (el, f) => f.ui.start(),
    flip: (el, f) => { f.ui.facing = f.ui.facing === 'user' ? 'environment' : 'user'; f.ui.start(); },
    info: () => openSheet(`<div class="sheet-title">دقة الألوان</div><div class="sheet-pad t-body muted">${ACCURACY}</div><div class="sheet-pad" style="margin-top:14px"><button class="btn btn-secondary" data-sheet-close>حسنًا</button></div>`),
    image: async (el, f, ctx) => { const si = await ctx.chooseImage(); if (si) ctx.replace('picker', { key: si.key, target: f.params.target, pick: f.params.pick }); },
    hex: async (el, f, ctx) => {
      const p = f.params, hex = await ctx.hexEntry(p.target ? 'إضافة إلى المجموعة' : p.pick !== undefined && p.pick !== null ? 'استخدام اللون' : 'عرض اللون'); if (!hex) return;
      return useCandidate(ctx, f, { hex, method: 'manual' });
    },
  },
};

/** What happens to a chosen colour depends on how the screen was opened: collection target, compare slot, or normal. */
export async function useCandidate(ctx, f, cand, { stay = false } = {}) {
  const p = f.params;
  if (p.target) {
    const r = await ctx.repo.addCandidateToCollection(p.target, cand);
    const c = await ctx.repo.getCollection(p.target);
    if (r.status === 'duplicate') toast('اللون موجود في المجموعة');
    else toast('تمت الإضافة إلى مجموعة ' + c.name, { label: 'تراجع', fn: async () => { await ctx.repo.removeFromCollection(p.target, r.color.id); if (r.created) await ctx.repo.deleteColors([r.color.id]); toast('تم التراجع'); ctx.render({ keepScroll: true }); } });
    return ctx.render({ keepScroll: true });
  }
  if (p.pick !== undefined && p.pick !== null) { ctx.app.cmp[p.pick] = cand; ctx.popTo('compare'); return toast('تم اختيار اللون'); }
  if (!stay) ctx.go('color', { candidate: cand });
}

// ---------- اختيار اللون من صورة أو لقطة ----------
export const picker = {
  fullscreen: false, title: 'اختيار اللون',
  async view(f, ctx) {
    const si = ctx.app.images.get(f.params.key);
    if (!si) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">اختيار اللون</h1></div><div class="empty"><div class="empty-t">الصورة لم تعد مفتوحة.</div><button class="btn btn-primary btn-auto" data-act="newImage">${ic('images', 20)}اختيار صورة</button></div>`;
    const p = f.params, target = !!p.target, pick = p.pick !== undefined && p.pick !== null;
    const primary = target ? 'إضافة اللون' : pick ? 'استخدام اللون' : 'حفظ اللون';
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">${si.method === 'camera' ? 'اللقطة' : 'اختيار اللون'}</h1>
      ${target || pick ? '' : `<button class="text-btn" data-act="extract">${ic('palettes', 20)}ألوان الصورة</button>`}</div>
      <div class="stage" id="stage"><div class="hint" id="hint"${f.ui.touched ? ' hidden' : ''}>المس الصورة أو اسحب لاختيار لون</div></div>
      <div class="pick-panel">${await modeLine(ctx, p)}
        <div class="live"><button class="chip-btn" data-act="details" aria-label="تفاصيل اللون"><span class="chip" id="lsw"></span></button><div class="grow"><div class="live-name" id="lname">—</div><div class="live-hex num" id="lhex">—</div></div>
        <button class="icon-btn" data-act="copy" aria-label="نسخ الرمز">${ic('copy', 22)}</button></div>
        <div class="btn-row" style="margin-top:12px">${!target && !pick ? `<button class="btn btn-secondary" data-act="details">${ic('info', 20)}التفاصيل</button>` : ''}<button class="btn btn-primary" data-act="use">${target || pick ? '' : ic('save', 20)}${primary}</button></div></div>`;
  },
  mount(root, f, ctx) {
    const si = ctx.app.images.get(f.params.key); if (!si) return;
    const set = (s, pt) => { f.ui.hex = s.hex; f.ui.point = pt; root.querySelector('#lsw').style.background = s.hex; root.querySelector('#lname').textContent = arabicName(s.hex); root.querySelector('#lhex').textContent = s.hex; };
    const stage = new Stage(root.querySelector('#stage'), si, { mode: 'pick', point: f.ui.point || f.params.point, onPick: set, onTouch: () => { f.ui.touched = true; const h = root.querySelector('#hint'); if (h) h.hidden = true; } });
    f.ui.stage = stage;
    const loadMarkers = async () => { if (!si.savedId) return; const cols = (await ctx.repo.listColors()).filter((c) => c.imageId === si.savedId && c.x != null); stage.setMarkers(cols.map((c, i) => ({ id: c.id, x: c.x, y: c.y, hex: c.hex, n: '', label: c.name }))); };
    loadMarkers(); f.ui.loadMarkers = loadMarkers;
    return () => stage.destroy();
  },
  acts: {
    ...endModes,
    copy: (el, f) => f.ui.hex && copyText(f.ui.hex),
    newImage: async (el, f, ctx) => { const si = await ctx.chooseImage(); if (si) ctx.replace('picker', { ...f.params, key: si.key }); },
    extract: (el, f, ctx) => ctx.go('extract', { key: f.params.key }),
    details: (el, f, ctx) => { const si = ctx.app.images.get(f.params.key); ctx.go('color', { candidate: cand(si, f) }); },
    use: async (el, f, ctx) => {
      const si = ctx.app.images.get(f.params.key), c = cand(si, f);
      if (f.params.target || (f.params.pick !== undefined && f.params.pick !== null)) { await useCandidate(ctx, f, c); return f.ui.loadMarkers && f.ui.loadMarkers(); }
      await ctx.openCollectionsSheet([c], 'save', { onDone: () => f.ui.loadMarkers && f.ui.loadMarkers() });
    },
  },
};
function cand(si, f) { return { hex: f.ui.hex, method: camLabel(si.method), x: f.ui.point.x, y: f.ui.point.y, radius: 2, image: si }; }

// ---------- ألوان الصورة (automatic palette extraction) ----------
export const extract = {
  title: 'ألوان الصورة',
  async view(f, ctx) {
    const si = ctx.app.images.get(f.params.key);
    if (!si) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">ألوان الصورة</h1></div><div class="empty"><div class="empty-t">الصورة لم تعد مفتوحة.</div></div>`;
    const k = f.ui.k || 6;
    if (!f.ui.result || f.ui.resultK !== k) { f.ui.result = extractPalette(smallCopy(si, 220), k); f.ui.resultK = k; f.ui.sel = new Set(f.ui.result.map((_, i) => i)); }
    const res = f.ui.result, sel = f.ui.sel;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">ألوان الصورة</h1></div>
      <div class="stage stage-sm" id="stage"></div>
      <div class="scroll">
        <div class="sec"><span class="lbl">عدد الألوان</span><div class="stepper"><button class="icon-btn" data-act="k" data-d="-1" aria-label="أقل"${k <= 3 ? ' disabled' : ''}>${ic('minus', 20)}</button><span class="num" aria-live="polite">${k}</span><button class="icon-btn" data-act="k" data-d="1" aria-label="أكثر"${k >= 10 ? ' disabled' : ''}>${ic('plus', 20)}</button></div></div>
        <div class="pal ex-pal">${res.filter((_, i) => sel.has(i)).map((c) => `<i style="background:${c.hex};flex:${Math.max(0.15, c.share)}"></i>`).join('')}</div>
        <p class="note">ألوان تمثيلية مستخرجة تلقائيًا من الصورة، وقد تختلف عمّا تراه حسب الإضاءة.</p>
        ${res.map((c, i) => `<div class="list-row${f.ui.focus === i ? ' focus' : ''}"><button class="row grow" data-act="toggle" data-i="${i}" role="checkbox" aria-checked="${sel.has(i)}"><span class="chk${sel.has(i) ? ' on' : ''}">${sel.has(i) ? ic('check', 16) : ''}</span><span class="chip" style="width:40px;height:40px;background:${c.hex}"></span><span class="grow"><span class="r-name">${esc(arabicName(c.hex))} <span class="t-cap num">${Math.round(c.share * 100)}%</span></span><span class="r-sub num">${c.hex}</span></span></button>
          <button class="icon-btn" data-act="locate" data-i="${i}" aria-label="مكانه في الصورة">${ic('source', 22)}</button><button class="icon-btn" data-act="copy" data-i="${i}" aria-label="نسخ الرمز">${ic('copy', 20)}</button></div>`).join('')}
      </div>
      <div class="foot"><div class="btn-row"><button class="btn btn-primary" data-act="savePal"${sel.size ? '' : ' disabled'}>${ic('palettes', 20)}حفظ اللوحة</button><button class="btn btn-secondary" data-act="saveSel"${sel.size ? '' : ' disabled'}>${ic('save', 20)}حفظ المحددة</button></div></div>`;
  },
  mount(root, f, ctx) {
    const si = ctx.app.images.get(f.params.key); if (!si) return;
    const st = new Stage(root.querySelector('#stage'), si, { mode: 'view', markers: f.ui.result.map((c, i) => ({ id: String(i), x: c.x, y: c.y, hex: c.hex, n: i + 1, active: f.ui.focus === i })), onMarker: (id) => { f.ui.focus = +id; ctx.render({ keepScroll: true }); } });
    return () => st.destroy();
  },
  acts: {
    k: (el, f, ctx) => { f.ui.k = Math.max(3, Math.min(10, (f.ui.k || 6) + Number(el.dataset.d))); f.ui.focus = null; ctx.render({ keepScroll: true }); },
    toggle: (el, f, ctx) => { const i = +el.dataset.i; f.ui.sel.has(i) ? f.ui.sel.delete(i) : f.ui.sel.add(i); ctx.render({ keepScroll: true }); },
    locate: (el, f, ctx) => { f.ui.focus = +el.dataset.i; ctx.render({ keepScroll: true }); },
    copy: (el, f) => copyText(f.ui.result[+el.dataset.i].hex),
    savePal: async (el, f, ctx) => {
      const si = ctx.app.images.get(f.params.key), name = await promptSheet({ title: 'حفظ اللوحة', value: 'ألوان ' + (si.method === 'camera' ? 'لقطة' : 'صورة') + ' ' + new Date().toLocaleDateString('ar', { numberingSystem: 'latn' }), ok: 'حفظ' });
      if (!name) return;
      const entries = f.ui.result.filter((_, i) => f.ui.sel.has(i)).map((c) => ({ hex: c.hex, x: c.x, y: c.y }));
      const p = await ctx.repo.savePalette({ name, kind: 'image', image: si, entries });
      toast('تم حفظ اللوحة', { label: 'عرض', fn: () => { ctx.switchTab('lib', { reset: true }); ctx.go('palette', { id: p.id }); } });
    },
    saveSel: async (el, f, ctx) => {
      const si = ctx.app.images.get(f.params.key);
      const items = f.ui.result.filter((_, i) => f.ui.sel.has(i)).map((c) => ({ hex: c.hex, method: 'palette', x: c.x, y: c.y, radius: 0, image: si }));
      await ctx.openCollectionsSheet(items, 'add');
    },
  },
};

// ---------- المصدر (source image with every saved sample) ----------
export const source = {
  title: 'المصدر', live: true,
  async view(f, ctx) {
    const rec = await ctx.repo.getImage(f.params.imageId);
    if (!rec) return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">المصدر</h1></div><div class="empty"><div class="empty-t">الصورة الأصلية غير متاحة. ما زالت قيم الألوان محفوظة.</div></div>`;
    const cols = (await ctx.repo.listColors({ sort: 'old' })).filter((c) => c.imageId === rec.id);
    f.ui.cols = cols; f.ui.rec = rec;
    return `<div class="bar"><button class="icon-btn" data-act="back" aria-label="رجوع">${ic('back')}</button><h1 class="t-title">المصدر</h1><button class="icon-btn" data-act="menu" aria-label="المزيد">${ic('more')}</button></div>
      <div class="stage stage-md" id="stage"></div>
      <div class="scroll">
        <div class="sec"><span class="lbl">${cols.length ? countColors(cols.length) + ' من هذه الصورة' : 'لا توجد ألوان محفوظة من هذه الصورة'}</span><span class="t-cap num">${rec.width} × ${rec.height}</span></div>
        ${cols.map((c, i) => `<button class="list-row${f.ui.focus === c.id ? ' focus' : ''}" data-act="color" data-id="${c.id}"><span class="mk-n" style="background:${c.hex};color:${textOn(c.hex)}">${i + 1}</span><span class="grow"><span class="r-name">${esc(c.name)}</span><span class="r-sub num">${c.hex}</span></span><span class="faint">${ic('forward', 20)}</span></button>`).join('')}
      </div>
      <div class="foot"><div class="btn-row"><button class="btn btn-primary" data-act="pick">${ic('scan', 20)}اختيار لون</button><button class="btn btn-secondary" data-act="extract">${ic('palettes', 20)}ألوان الصورة</button></div></div>`;
  },
  mount(root, f, ctx) {
    let st = null, dead = false;
    openStoredImage(ctx, f.params.imageId).then((si) => {
      if (!si || dead) return; f.ui.si = si;
      st = new Stage(root.querySelector('#stage'), si, { mode: 'view', markers: (f.ui.cols || []).map((c, i) => ({ id: c.id, x: c.x, y: c.y, hex: c.hex, n: i + 1, label: c.name })), onMarker: (id) => ctx.go('color', { colorId: id }) });
    }).catch((e) => ctx.fail(e));
    return () => { dead = true; if (st) st.destroy(); };
  },
  acts: {
    color: (el, f, ctx) => ctx.go('color', { colorId: el.dataset.id }),
    pick: async (el, f, ctx) => { const si = await openStoredImage(ctx, f.params.imageId); if (si) ctx.go('picker', { key: si.key }); },
    extract: async (el, f, ctx) => { const si = await openStoredImage(ctx, f.params.imageId); if (si) ctx.go('extract', { key: si.key }); },
    menu: (el, f, ctx) => {
      const s = openSheet(`<button class="list-row" data-m="open">${ic('open')}<span class="grow">فتح الصورة الأصلية</span></button><button class="list-row danger" data-m="del">${ic('trash')}<span class="grow">حذف الصورة</span></button>`);
      s.onclick = async (e) => {
        const b = e.target.closest('[data-m]'); if (!b) return; closeSheet();
        if (b.dataset.m === 'open') { const r = await ctx.repo.getImage(f.params.imageId); const u = URL.createObjectURL(r.blob); const w = window.open(u, '_blank', 'noopener'); if (!w) location.assign(u); setTimeout(() => URL.revokeObjectURL(u), 60000); }
        else if (await confirmSheet({ title: 'حذف الصورة؟', body: 'تبقى الألوان المحفوظة منها بقيمها كاملة، لكن لن يظهر مكانها في الصورة.' })) {
          await ctx.repo.deleteImage(f.params.imageId); ctx.app.images.delete(f.params.imageId); toast('تم حذف الصورة'); ctx.back();
        }
      };
    },
  },
};
