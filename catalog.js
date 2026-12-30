/* ShowMasr admin panel — catalog: products */
const CATS = { list: [], groups: [] };
async function loadTaxonomy(force) {
  if (!force && CATS.list.length) return;
  const [c, g] = await Promise.all([
    api('/rest/v1/categories?select=id,name,sort,visible&order=sort.asc'),
    api('/rest/v1/product_groups?select=id,name,cat,sort,active&order=sort.asc')
  ]);
  CATS.list = c || []; CATS.groups = g || [];
}
const imgUrl = (f) => !f ? null : (/^https?:\/\//i.test(String(f)) ? String(f) : siteImgUrl(String(f)));
function priceOf(p) {
  let v = null;
  (p.product_materials || []).filter(m => m.active !== false).forEach(m => {
    const pr = m.prices || {};
    Object.keys(pr).forEach(k => { const n = Number(pr[k]); if (isFinite(n) && n > 0 && (v === null || n < v)) v = n; });
  });
  if (v === null) v = Number(p.base) || 0;
  return v;
}

/* السعر لما يكون لكل كمية (per > 1): «290 ج.م / 100 كارت» مش «/ كارت» */
function priceUnitLabel(p) {
  const per = Number(p && p.per) || 1;
  const u = (p && p.qty_unit) || '';
  if (per > 1) return 'ج.م / ' + per + ' ' + (u || 'قطعة');
  return 'ج.م / ' + (u || 'قطعة');
}
/* الإجمالي الحقيقي = (الكمية ÷ per) × السعر */
function lineTotalOf(qty, price, per) {
  const n = Number(per) || 1;
  return Number(((Number(qty) || 0) / n * (Number(price) || 0)).toFixed(2));
}

/* نوع الطلب: print_only مفيهوش «سادة»، plain_only مفيهوش ذكر للطباعة،
   وحد الكمية في print_only = أكبر من (سادة، مطبوع) */
const pmPill = (m) => m === 'print_only' ? '<span class="pill info">طباعة بس</span>'
  : m === 'plain_and_print' ? '<span class="pill">سادة + طباعة</span>'
  : '<span class="pill">سادة</span>';
function effMin(p) {
  const plain = Number(p.min_qty) || 0, pr = Number(p.print_min) || 0;
  if (p.print_mode === 'print_only') return Math.max(plain, pr);
  return plain;
}

const PROD_FIXED_CATS = ['تغليف', 'طباعة', 'دعاية'];
/* المنتج بيخزّن اسم القسم نفسه (زي تطبيق الإدارة بالظبط)، لو القيمة كود قسم بنحوّلها للاسم */
const catLabel = (v) => { const t = String(v || '').trim(); if (!t) return ''; const c = (CATS.list || []).find(x => x.id === t || x.name === t); return c ? c.name : t; };
const FOLD_OPEN = {};

const PSTATE = { sel: new Set(), filter: '', cat: '' };
const PFOLD_SHOWN = {};
const PPER = 20;

VIEWS.products = {
  title: 'المنتجات',
  async render(el) {
    await loadTaxonomy(true);
    /* 2026-12-30 (خطأ onclick اللي اتلقط في site_errors): الشاشة دي async — لو المستخدم غيّر
       الشاشة أو دوس تاب تاني وإحنا لسه بنحمّل، route() بيستبدل عنصر المحتوى القديم، والرندر
       القديم كان بيكمّل ويستخدم $() اللي بيبحث في الصفحة كلها → null →
       «Cannot set properties of null (setting 'onclick')» وأزرار الشاشة تفضل ميتة.
       الحل: نخرج بهدوء لو العنصر خرج من الصفحة، وكل بحث يبقى جوه el نفسه مش في الـdocument. */
    if (!el || !document.body.contains(el)) return;
    let tab = 'list', q = S.query.q || '';
    PSTATE.sel.clear();
    /* 2026-12-30: الفلاتر ما بتتمسحش عند إعادة رسم الشاشة — بترجع زي ما المستخدم سايبها
       (نفس فكرة «الرجوع للقايمة زي ما كانت»)، والقيمة بتتحط على القايمة نفسها تحت. */
    Object.keys(PFOLD_SHOWN).forEach(k => delete PFOLD_SHOWN[k]);
    const catOpts = CATS.list.map(c => `<option value="${esc(c.name || c.id)}">${esc(c.name || c.id)}</option>`).join('');
    el.innerHTML = `<div class="panel">
      <div class="bar">
        <div class="seg" id="pseg">
          <button data-tab="list" class="on">المنتجات</button>
          <button data-tab="tax">الأقسام والفئات</button>
        </div>
        <div class="sp"></div>
        <input id="pq" placeholder="بحث بالاسم أو الكود" value="${esc(q)}" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;min-width:170px">
        <select id="pflt" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px">
          <option value="">كل المنتجات</option>
          <option value="hidden">المخفي بس</option>
          <option value="noimg">من غير صور</option>
          <option value="nogroup">من غير فئة</option>
        </select>
        <select id="pcat" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px">
          <option value="">كل الأقسام</option>${catOpts}
        </select>
        <button class="btn primary" id="pnew">+ منتج جديد</button>
      </div>
      <div id="pbulk"></div>
      <div id="ptab"></div></div>`;
    const body = el.querySelector('#ptab');
    /* تحديث تلقائي للقايمة وهي مفتوحة: أي إضافة/حذف/تعديل منتج من جهاز تاني لازم يبان
       من غير F5 — بنعيد الرسم كل ٢٥ ثانية ولسه إحنا على شاشة المنتجات ومفيش فورم مفتوح. */
    if (window.__prodTick) { clearInterval(window.__prodTick); window.__prodTick = null; }
    const prodRefresh = () => {
      if (S.page !== 'products' || tab !== 'list') return;
      if (!body || !document.body.contains(body)) {
        if (window.__prodTick) { clearInterval(window.__prodTick); window.__prodTick = null; }
        return;
      }
      if (document.querySelector('.modal-bg')) return;
      const sc = window.scrollY || document.documentElement.scrollTop || 0;
      Promise.resolve(drawFolders(body, q, { keep: true })).then(() => { try { window.scrollTo(0, sc); } catch (e) { } }).catch(() => { });
    };
    window.__prodTick = setInterval(prodRefresh, 25000);
    if (window.__prodVis) document.removeEventListener('visibilitychange', window.__prodVis);
    window.__prodVis = () => { if (!document.hidden) prodRefresh(); };
    document.addEventListener('visibilitychange', window.__prodVis);
    if (window.__prodFocus) window.removeEventListener('focus', window.__prodFocus);
    window.__prodFocus = () => prodRefresh();
    window.addEventListener('focus', window.__prodFocus);
    /* كل عنصر بيتجاب من جوه el — عشان لو الشاشة اتغيّرت في نص التحميل مفيش null */
    const segEl = el.querySelector('#pseg');
    const pqEl = el.querySelector('#pq');
    const fltEl = el.querySelector('#pflt');
    const catEl = el.querySelector('#pcat');
    const newEl = el.querySelector('#pnew');
    const bulkEl = el.querySelector('#pbulk');
    const paint = () => {
      if (segEl) segEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
      /* 2026-12-30: البحث والفلترين بيخصّوا قايمة المنتجات بس. على تاب «الأقسام والفئات»
         كانوا لسه ظاهرين وبيتدوس عليهم ومفيش أي حاجة بتحصل (شكوى محمود) — فبيتخفوا هناك. */
      const onList = tab === 'list';
      [pqEl, fltEl, catEl].forEach(e2 => { if (e2) e2.style.display = onList ? '' : 'none'; });
      if (!onList) { if (bulkEl) bulkEl.innerHTML = ''; VIEWS.categories.render(body); return; }
      if (body) drawFolders(body, q);
    };
    if (segEl) segEl.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.tab; paint(); };
    if (pqEl) pqEl.oninput = () => { clearTimeout(window.__pqT); window.__pqT = setTimeout(() => { q = pqEl.value.trim(); Object.keys(PFOLD_SHOWN).forEach(k => delete PFOLD_SHOWN[k]); if (tab === 'list' && body) drawFolders(body, q); }, 350); };
    if (fltEl) fltEl.onchange = () => { PSTATE.filter = fltEl.value; Object.keys(PFOLD_SHOWN).forEach(k => delete PFOLD_SHOWN[k]); if (tab === 'list' && body) drawFolders(body, q); };
    if (catEl) catEl.onchange = () => { PSTATE.cat = catEl.value; Object.keys(PFOLD_SHOWN).forEach(k => delete PFOLD_SHOWN[k]); if (tab === 'list' && body) drawFolders(body, q); };
    if (newEl) newEl.onclick = () => productEditor(null);
    /* القيم المحفوظة بترجع على الفلاتر قبل أول رسم */
    { if (fltEl) fltEl.value = PSTATE.filter || ''; if (catEl) catEl.value = PSTATE.cat || ''; }
    paint();
  }
};

/* شريط التحديد المتعدد: إظهار/إخفاء/نقل قسم/سعر — بيظهر لما يكون فيه منتجات محددة */
function drawBulkBar(box, q, rows) {
  const el = $('#pbulk'); if (!el) return;
  const n = PSTATE.sel.size;
  if (!n) { el.innerHTML = ''; return; }
  const cats = CATS.list.map(c => `<option value="${esc(c.name || c.id)}">${esc(c.name || c.id)}</option>`).join('');
  el.innerHTML = `<div class="bulkbar">
    <b>${n} منتج محدد</b><div class="sp"></div>
    <button class="btn sm" data-bulk="show">إظهار</button>
    <button class="btn sm" data-bulk="hide">إخفاء</button>
    <select id="bulkcat" style="padding:5px 8px;border:1px solid var(--line);border-radius:6px">${cats}</select>
    <button class="btn sm" data-bulk="move">نقل للقسم</button>
    ${(typeof can === 'function' && can('prices_edit')) ? '<button class="btn sm" data-bulk="price">تعديل السعر الأساسي</button>' : ''}
    <button class="btn sm" data-bulk="wm">علامة مائية</button>
    <button class="btn sm" data-bulk="wmoff">من غير علامة</button>
    <button class="btn sm" data-bulk="clear">إلغاء التحديد</button>
  </div>`;
  const apply = async (body, label) => {
    const ids = Array.from(PSTATE.sel);
    if (!ids.length) return;
    el.querySelectorAll('button').forEach(b => b.disabled = true);
    try {
      await api('/rest/v1/products?id=in.(' + ids.map(encodeURIComponent).join(',') + ')', { method: 'PATCH', body: body, prefer: 'return=minimal' });
      toast(label + ' — ' + ids.length + ' منتج', 'ok');
      PSTATE.sel.clear();
      drawFolders(box, q);
    } catch (e) {
      toast('فشل: ' + errText(e), 'bad');
      el.querySelectorAll('button').forEach(b => b.disabled = false);
    }
  };
  el.querySelector('[data-bulk="show"]').onclick = () => apply({ active: true }, 'اتظهروا');
  el.querySelector('[data-bulk="hide"]').onclick = () => apply({ active: false }, 'اتخفوا');
  el.querySelector('[data-bulk="clear"]').onclick = () => { PSTATE.sel.clear(); drawFolders(box, q); };
  el.querySelector('[data-bulk="move"]').onclick = () => {
    const cat = $('#bulkcat').value;
    if (!cat) return;
    apply({ cat: cat, group_id: null }, 'اتنقلوا لقسم ' + cat);
  };
  el.querySelector('[data-bulk="wm"]').onclick = () => {
    const ids = Array.from(PSTATE.sel);
    if (!ids.length) return;
    confirmBox('هيتعمل علامة مائية على صور ' + ids.length + ' منتج بالشبكة المدوّرة زي المرجع. العملية بتاخد وقت على قد عدد الصور. تكمل؟', async () => {
      el.querySelectorAll('button').forEach(b => b.disabled = true);
      await wmApplyTo(ids, 'auto');
      PSTATE.sel.clear(); drawFolders(box, q);
    }, 'كمّل');
  };
  el.querySelector('[data-bulk="wmoff"]').onclick = () => {
    const ids = Array.from(PSTATE.sel);
    if (!ids.length) return;
    confirmBox('هيتمسح تأثير العلامة من صور ' + ids.length + ' منتج (بيرجع للنسخة النضيفة من images_clean). تكمل؟', async () => {
      el.querySelectorAll('button').forEach(b => b.disabled = true);
      await wmApplyTo(ids, 'off');
      PSTATE.sel.clear(); drawFolders(box, q);
    }, 'كمّل');
  };
  /* كان prompt() المتصفح — جوه WebView تطبيق الإدارة مش شغال */
  const priceBulkBtn = el.querySelector('[data-bulk="price"]');
  if (priceBulkBtn) priceBulkBtn.onclick = () => {
    const ids = Array.from(PSTATE.sel);
    if (!ids.length) { toast('اختار منتجات الأول', 'bad'); return; }
    const m = modal({ title: 'تعديل السعر الأساسي' });
    m.body.innerHTML = `<p class="muted" style="margin:0 0 10px">هيتطبق على <b>${ids.length}</b> منتج محدد.</p>
      <div class="field"><label>السعر الأساسي الجديد (جنيه)</label><input id="bpVal" type="number" step="any" inputmode="decimal" placeholder="0"></div>
      <div class="err-box" id="bpErr" style="display:none;margin-top:10px"></div>`;
    const vEl = m.body.querySelector('#bpVal');
    const errEl = m.body.querySelector('#bpErr');
    const ok = document.createElement('button'); ok.className = 'btn primary'; ok.textContent = 'تطبيق';
    ok.onclick = () => {
      const raw = vEl.value.trim();
      const num = Number(raw);
      if (!raw || !isFinite(num) || num < 0) { errEl.style.display = ''; errEl.innerHTML = '<b>اكتب سعر صحيح (رقم صفر أو أكبر)</b>'; vEl.focus(); return; }
      m.close();
      apply({ base: num }, 'السعر الأساسي بقى ' + num + ' ج.م');
    };
    const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
    m.foot.prepend(ok); m.foot.prepend(cancel);
    setTimeout(() => vEl.focus(), 50);
  };
}

/* ---- إعادة رسم العلامة المائية على صور منتجات موجودة (زي «علامة مائية على كل صور المنتجات» في المرجع) ---- */
function wmPublic(name){
  return BUCKET_IMAGES + String(name || '').replace(/^https?:\/\/showmasr\.com\/img\//i, '').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
}
async function wmUpload(path, blob){
  const r = await fetch(SB + '/storage/v1/object/product-images/' + String(path).split('/').map(encodeURIComponent).join('/'), {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + S.sess.access_token, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
    body: blob
  });
  if (!r.ok) throw new Error((await r.text()).slice(0, 140));
}
async function wmApplyTo(ids, mode){
  let done = 0, imgs = 0, fail = 0;
  for (const id of ids) {
    try {
      const rows = await api('/rest/v1/products?select=id,images,images_clean&id=eq.' + encodeURIComponent(id));
      const p = rows && rows[0]; if (!p) continue;
      const cur = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
      const clean = Array.isArray(p.images_clean) ? p.images_clean : [];
      if (!cur.length) continue;
      const outImg = [], outClean = [];
      for (let i = 0; i < cur.length; i++) {
        const rawSrc = clean[i] || cur[i];
        const src = /^https?:/i.test(String(rawSrc || '')) ? rawSrc : wmPublic(rawSrc);
        const out = await smRenderUrl(src, 1200, 0.72, mode === 'off' ? 'auto' : mode);
        const nm = siteImgName('.jpg');
        const seg = keySeg(id);
        const mPath = 'products/' + seg + '/' + nm, cPath = 'originals/products/' + seg + '/' + nm;
        /* 2026-12-28: الرابط اللي بيتحفظ هو اللي الدالة رجّعته — المسار بيتولّد جوه السيرفر */
        const mUrl = await siteUpload(mPath, mode === 'off' ? out.clean : out.marked);
        const cUrl = await siteUpload(cPath, out.clean);
        outImg.push(mUrl); outClean.push(cUrl);
      }
      await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { images: outImg, images_clean: outClean, watermark: mode !== 'off', watermark_mode: mode },
        prefer: 'return=minimal'
      });
      done++; imgs += outImg.length;
      toast('العلامة: ' + done + '/' + ids.length + ' منتج', 'ok');
    } catch (e) { fail++; }
  }
  toast('خلص: ' + imgs + ' صورة في ' + done + ' منتج' + (fail ? (' · ' + fail + ' فشل') : ''), fail ? 'bad' : 'ok');
  return { done, imgs, fail };
}

/* نفس تقسيم لوحة التطبيق: فولدر لكل قسم، والمنتجات جواه، و«+ منتج في <القسم>» تحت */
/* الرسم الواحد بيمنع رسم تاني في نفس الوقت — التحديث التلقائي كان ممكن يبدأ رسم
   والتحديث اليدوي يبدأ رسم تاني، فالقايمة تفضل على «جاري التحميل…» */
/* 2026-12-30: لو فيه رسم شغال، الضغطة الجديدة بتتحفظ وتتنفذ بعده — قبل كده كانت بتترمي
   بصمت، فضغطة الفلتر وقت التحديث التلقائي كانت بتضيع والليستة تفضل زي ما هي. */
async function drawFolders(box, q, opts) {
  if (window.__prodBusy) { window.__prodQueued = { box, q, opts }; return; }
  window.__prodBusy = true;
  try { await drawFoldersInner(box, q, opts); }
  finally {
    window.__prodBusy = false;
    const nq = window.__prodQueued;
    if (nq) { window.__prodQueued = null; drawFolders(nq.box, nq.q, nq.opts); }
  }
}
async function drawFoldersInner(box, q, opts) {
  /* التحديث التلقائي مابيمسحش الليستة من تحت إيد المستخدم — علامة التحميل للرسم الأول بس */
  if (!(opts && opts.keep)) box.innerHTML = '<div class="empty">جاري التحميل…</div>';
  const f = ['select=id,name,cat,group_id,active,hot,sort,base,per,min_qty,print_min,print_mode,print_note,print_kind,print_faces_max,qty_unit,images,product_materials(prices,active)'];
  if (q) f.push('or=(name.ilike.*' + encodeURIComponent(q) + '*,id.ilike.*' + encodeURIComponent(q) + '*)');
  f.push('order=sort.asc,created_at.desc', 'limit=1000');
  let rows = [];
  try { rows = await api('/rest/v1/products?' + f.join('&')); }
  catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; return; }
  if (!Array.isArray(rows)) rows = [];
  const totalAll = rows.length;
  const onAll = rows.filter(p => p.active).length;
  if (PSTATE.filter === 'hidden') rows = rows.filter(p => !p.active);
  if (PSTATE.filter === 'noimg') rows = rows.filter(p => !p.images || !p.images.length);
  if (PSTATE.filter === 'nogroup') rows = rows.filter(p => !p.group_id);
  if (PSTATE.cat) rows = rows.filter(p => (catLabel(p.cat) || 'من غير تصنيف') === PSTATE.cat);

  const map = {}, order = [];
  rows.forEach(p => { const c = catLabel(p.cat) || 'من غير تصنيف'; if (!map[c]) { map[c] = []; order.push(c); } map[c].push(p); });
  const fixed = PROD_FIXED_CATS.filter(c => map[c]);
  const rest = order.filter(c => fixed.indexOf(c) < 0).sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  const cats = fixed.concat(rest);

  const head = `<div class="pstat"><b>${totalAll}</b> منتج · <b>${onAll}</b> ظاهر · <b>${totalAll - onAll}</b> مخفي` +
    ((PSTATE.filter || PSTATE.cat || q) ? ` · نتيجة الفلتر: <b>${rows.length}</b>` : '') + `</div>`;
  if (!cats.length) { box.innerHTML = head + '<div class="empty">مفيش منتجات مطابقة</div>'; drawBulkBar(box, q, rows); return; }
  const gname = (id) => (CATS.groups.find(g => g.id === id) || {}).name || '';
  box.innerHTML = head + cats.map(c => {
    const list = map[c], on = list.filter(p => p.active).length;
    const open = FOLD_OPEN[c] === true;
    const shown = PFOLD_SHOWN[c] || PPER;
    const part = list.slice(0, shown);
    return `<div class="fold${open ? ' open' : ''}" data-cat="${esc(c)}">
      <div class="fold-h"><span class="fold-i">${icoFolder()}</span>
        <span class="fold-m"><span class="fold-t">${esc(c)}</span><span class="fold-s">${list.length} منتج · ${on} ظاهر</span></span>
        <span class="fold-a">${open ? '▴' : '▾'}</span></div>
      ${open ? `<div class="fold-b"><table><thead><tr><th style="width:34px"><input type="checkbox" class="pall" data-cat="${esc(c)}"></th><th></th><th>الاسم</th><th>الفئة</th><th>السعر</th><th>أقل كمية</th><th>نوع الطلب</th><th>ظاهر</th><th></th></tr></thead><tbody>` +
        part.map(p => `<tr>
          <td><input type="checkbox" class="psel" data-id="${esc(p.id)}" ${PSTATE.sel.has(p.id) ? 'checked' : ''}></td>
          <td>${p.images && p.images[0] ? `<img class="thumb" src="${imgUrl(p.images[0])}" alt="">` : '<span class="thumb ph">—</span>'}</td>
          <td><b>${esc(p.name)}</b><div class="muted mono">${esc(p.id)}</div></td>
          <td>${esc(gname(p.group_id))}</td>
          <td class="num">${money(priceOf(p))}<div class="muted" style="font-size:11px">${esc(priceUnitLabel(p))}</div></td>
          <td class="num">${money(effMin(p))} ${esc(p.qty_unit || '')}</td>
          <td>${pmPill(p.print_mode)}</td>
          <td><button class="btn sm" data-tog="${esc(p.id)}" title="إظهار/إخفاء">${p.active ? '<span class="pill ok">ظاهر</span>' : '<span class="pill">مخفي</span>'}</button></td>
          <td class="row-actions"><button class="btn sm" data-edit="${esc(p.id)}">تعديل</button><button class="btn sm" data-dup="${esc(p.id)}" title="نسخة من المنتج">نسخ</button></td></tr>`).join('') +
        '</tbody></table>' +
        (list.length > shown ? `<button class="btn sm padd" data-more="${esc(c)}">عرض المزيد (${list.length - shown} متبقي)</button>` : '') +
        `<button class="btn sm padd" data-add="${esc(c)}">+ منتج في ${esc(c)}</button></div>` : ''}
    </div>`;
  }).join('');
  drawBulkBar(box, q, rows);

  box.querySelectorAll('.fold-h').forEach(h => h.onclick = () => {
    const c = h.parentNode.getAttribute('data-cat');
    FOLD_OPEN[c] = FOLD_OPEN[c] !== true;
    drawFolders(box, q);
  });
  box.querySelectorAll('[data-more]').forEach(b => b.onclick = (e) => {
    e.stopPropagation();
    const c = b.getAttribute('data-more');
    PFOLD_SHOWN[c] = (PFOLD_SHOWN[c] || PPER) + PPER * 2;
    drawFolders(box, q);
  });
  box.querySelectorAll('[data-edit]').forEach(b => b.onclick = (e) => { e.stopPropagation(); productEditor(b.getAttribute('data-edit')); });
  box.querySelectorAll('[data-dup]').forEach(b => b.onclick = (e) => { e.stopPropagation(); duplicateProduct(b.getAttribute('data-dup')); });
  box.querySelectorAll('[data-add]').forEach(b => b.onclick = (e) => { e.stopPropagation(); productEditor(null, b.getAttribute('data-add')); });
  box.querySelectorAll('.psel').forEach(cb => cb.onchange = () => {
    const id = cb.getAttribute('data-id');
    if (cb.checked) PSTATE.sel.add(id); else PSTATE.sel.delete(id);
    drawBulkBar(box, q, rows);
  });
  box.querySelectorAll('.pall').forEach(cb => cb.onchange = () => {
    const list = map[cb.getAttribute('data-cat')] || [];
    list.forEach(p => { if (cb.checked) PSTATE.sel.add(p.id); else PSTATE.sel.delete(p.id); });
    drawFolders(box, q);
  });
  box.querySelectorAll('[data-tog]').forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    const id = b.getAttribute('data-tog');
    const cur = rows.find(x => x.id === id);
    if (!cur) return;
    b.disabled = true;
    try {
      await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { active: !cur.active }, prefer: 'return=minimal' });
      cur.active = !cur.active;
      /* بنحدّث الصف والعدّاد في مكانهم بدل ما نعيد تحميل القايمة كلها */
      b.innerHTML = cur.active ? '<span class="pill ok">ظاهر</span>' : '<span class="pill">مخفي</span>';
      const fold = b.closest('.fold');
      if (fold) {
        const list = map[fold.getAttribute('data-cat')] || [];
        const sub = fold.querySelector('.fold-s');
        if (sub) sub.textContent = list.length + ' منتج · ' + list.filter(p => p.active).length + ' ظاهر';
      }
      toast(cur.active ? 'المنتج ظاهر للعملاء' : 'المنتج اتخفي', 'ok');
    } catch (err) { toast('مش قادر أغيّر: ' + errText(err), 'bad'); }
    finally { b.disabled = false; }
  });
}

/* نسخ منتج: بيكرّر كل الحقول والمواد والصور، والنسخة تبدأ مخفية عشان ماتظهرش للعملاء قبل المراجعة */
async function duplicateProduct(id) {
  let p = null;
  try { const r = await api('/rest/v1/products?select=*&id=eq.' + encodeURIComponent(id)); p = r && r[0]; } catch (e) { }
  if (!p) { toast('المنتج مش موجود', 'bad'); return; }
  const mats = await api('/rest/v1/product_materials?select=*&product_id=eq.' + encodeURIComponent(id) + '&order=sort.asc').catch(() => []) || [];
  const newId = 'p-' + Date.now().toString(36);
  const body = Object.assign({}, p, { id: newId, name: (p.name || 'منتج') + ' — نسخة', active: false, created_at: undefined, updated_at: undefined });
  delete body.created_at; delete body.updated_at;
  try {
    await api('/rest/v1/products', { method: 'POST', body: body, prefer: 'return=minimal' });
    for (const m of mats) {
      const row = Object.assign({}, m, { product_id: newId });
      delete row.id;
      await api('/rest/v1/product_materials', { method: 'POST', body: row, prefer: 'return=minimal' });
    }
    toast('اتعملت نسخة مخفية — عدّلها واحفظ', 'ok');
    productEditor(newId);
  } catch (e) { toast('النسخ فشل: ' + errText(e), 'bad'); }
}

function icoFolder() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" style="width:19px;height:19px"><path d="M3.5 8a2 2 0 0 1 2-2h3.3l1.9 2.3h7.8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2z"/></svg>';
}

/* ---------- product editor ---------- */
async function productEditor(id, presetCat, presetParent) {
  /* صلاحية الأسعار: من غير «تعديل الأسعار» كل حقول السعر للقراءة بس،
     والحفظ مابيبعتش أي سعر — يعني الصلاحية بقت حقيقية مش checkbox. */
  const PX = (typeof can === 'function') ? can('prices_edit') : false;
  const RO = PX ? '' : ' readonly style="background:#f6f7f9"';
  const DIS = PX ? '' : ' disabled';
  const priceLockNote = PX ? '' : '<div class="muted" style="font-size:12px;margin:0 0 10px">تعديل الأسعار مش ضمن صلاحياتك — حقول السعر ظاهرة للقراءة بس.</div>';
  await loadTaxonomy();
  const m = modal({ title: id ? 'تعديل منتج' : 'منتج جديد', wide: true, footer: false });
  m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
  let p = { active: true, hot: false, pricing_mode: 'legacy', sort: 0, min_qty: 1, step: 1, base: 0, images: [], opt1: [], opt2: [], tiers: [], qty_discounts: {}, print_grid: {}, print_overlap_grid: {} };
  /* «+ منتج في <قسم>» بيفتح الفورم على نفس القسم زي لوحة التطبيق */
  if (!id && presetCat) p.cat = presetCat;
  if (!id && presetParent) p.parent_id = presetParent;
  let mats = [], allProds = [];
  try { allProds = await api('/rest/v1/products?select=id,name&order=name.asc&limit=1000') || []; } catch (e) { allProds = []; }
  if (id) {
    const [row] = await api('/rest/v1/products?select=*&id=eq.' + encodeURIComponent(id));
    if (!row) { m.close(); toast('المنتج مش موجود', 'bad'); return; }
    p = row;
    try { mats = await api('/rest/v1/product_materials?select=*&product_id=eq.' + encodeURIComponent(id) + '&order=sort.asc'); } catch (e) { mats = []; }
  }
  /* المنتجات المرفقة: منتجات parent_id بتاعها = المنتج ده */
  let kids = [];
  if (id) { try { kids = await api('/rest/v1/products?select=id,name,base,min_qty,step,images,active,print_min,sort&parent_id=eq.' + encodeURIComponent(id) + '&order=sort.asc') || []; } catch (e) { kids = []; } }
  const catVals = [];
  CATS.list.forEach(c => { const n = c.name || c.id; if (catVals.indexOf(n) < 0) catVals.push(n); });
  /* أنظمة التسعير المعروفة + أي قيمة محفوظة مش معروفة بتتضاف زي ما هي عشان الحفظ ما يغيّرهاش */
  const curPmode = p.pricing_mode || 'legacy';
  const pmodeOpts = [['legacy', 'سعر أساسي + شرائح (الافتراضي)'], ['simple', 'سعر واحد لكل قطعة (simple)'], ['tier', 'شرائح سعرية (tier)'], ['material', 'مواد / مقاسات (material)']];
  if (!pmodeOpts.some(o => o[0] === curPmode)) pmodeOpts.push([curPmode, curPmode + ' — قيمة محفوظة']);
  const curCat = catLabel(p.cat);
  if (curCat && catVals.indexOf(curCat) < 0) catVals.push(curCat);
  const catOpts = catVals.map(n => `<option value="${esc(n)}" ${curCat === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const grpOpts = ['<option value="">— بدون —</option>'].concat(CATS.groups.map(g => `<option value="${esc(g.id)}" ${p.group_id === g.id ? 'selected' : ''}>${esc(g.cat)} / ${esc(g.name)}</option>`)).join('');
  const jv = (v) => { try { return JSON.stringify(v == null ? null : v, null, 0) || ''; } catch (e) { return ''; } };
  const arrv = (a) => Array.isArray(a) ? a.join('، ') : '';

  m.body.innerHTML = `
  <div class="sect"><h4>الأساسيات</h4>
    <div class="grid2">
      <div class="field"><label>اسم المنتج *</label><input id="f_name" value="${esc(p.name || '')}"></div>
      <div class="field"><label>كود المنتج</label><input id="f_id" value="${esc(p.id || '')}" ${id ? 'disabled' : ''} placeholder="يتولد تلقائيًا"></div>
      <div class="field"><label>القسم</label><select id="f_cat">${catOpts}</select></div>
      <div class="field"><label>الفئة الفرعية</label><select id="f_group">${grpOpts}</select></div>
      <div class="field"><label>منتج أب (اختياري)</label><select id="f_parent"><option value="">— بدون —</option>${allProds.filter(x => x.id !== id).map(x => `<option value="${esc(x.id)}" ${p.parent_id === x.id ? 'selected' : ''}>${esc(x.name)} · ${esc(x.id)}</option>`).join('')}</select></div>
      <div class="field"><label>الترتيب</label><input id="f_sort" type="number" value="${p.sort == null ? 0 : p.sort}"></div>
      <div class="field"><label>أيقونة (اسم)</label><input id="f_icon" value="${esc(p.icon || '')}"></div>
      <div class="field"><label>الوصف</label><textarea id="f_desc">${esc(p.description || '')}</textarea></div>
    </div>
    <div style="display:flex;gap:20px;margin-top:10px">
      <label class="chk"><input type="checkbox" id="f_active" ${p.active ? 'checked' : ''}> ظاهر للعملاء</label>
      <label class="chk"><input type="checkbox" id="f_hot" ${p.hot ? 'checked' : ''}> مميز (hot)</label>
    </div>
  </div>

  <div class="sect"><h4>الكميات والسعر</h4>
    ${priceLockNote}
    <div class="grid3">
      <div class="field"><label>خطوة الكمية</label><input id="f_step" type="number" step="any" value="${p.step == null ? 1 : p.step}"></div>
      <div class="field"><label>وحدة الكمية</label><input id="f_qtyunit" value="${esc(p.qty_unit || '')}" placeholder="علبة / متر / كيلو"></div>
      <div class="field"><label>السعر الأساسي</label><input id="f_base" type="number" step="any" value="${p.base == null ? 0 : p.base}"${RO}></div>
      <div class="field"><label>نص الوحدة</label><input id="f_unit" value="${esc(p.unit || '')}" placeholder="ج.م / علبة"></div>
      <div class="field"><label>نظام التسعير</label><select id="f_pmode"${DIS}>${pmodeOpts.map(o => `<option value="${esc(o[0])}" ${o[0] === curPmode ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select><small>لو المنتج ليه مواد ومقاسات بأسعارها، اختار «مواد / مقاسات» والسعر الأساسي بيتساب 0.</small></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label>خيار 1 — عنوان</label><input id="f_o1lab" value="${esc(p.opt1_lab || '')}"></div>
      <div class="field"><label>خيار 1 — قيم (بفاصلة)</label><input id="f_o1" value="${esc(arrv(p.opt1))}"></div>
      <div class="field"><label>خيار 2 — عنوان</label><input id="f_o2lab" value="${esc(p.opt2_lab || '')}"></div>
      <div class="field"><label>خيار 2 — قيم (بفاصلة)</label><input id="f_o2" value="${esc(arrv(p.opt2))}"></div>
    </div>
  </div>

  <div class="sect"><h4>نوع الطلب والكميات <span class="req">*</span></h4>
    <div class="seg" id="f_pmseg" style="margin-bottom:10px">
      <button type="button" data-pm="plain_and_print">سادة وطباعة</button>
      <button type="button" data-pm="plain_only">سادة بس</button>
      <button type="button" data-pm="print_only">طباعة بس</button>
    </div>
    <div class="grid2">
      <div class="field"><label>أقل كمية سادة</label><input id="f_minqty" type="number" step="any" value="${p.min_qty == null ? 1 : p.min_qty}"><small>أقل كمية للطلب السادة</small></div>
      <div class="field"><label>أقل كمية مطبوع</label><input id="f_printmin" type="number" step="any" value="${p.print_min == null ? '' : p.print_min}"><small>أقل كمية للطلب المطبوع</small></div>
    </div>
    <div class="grid2">
      <div class="field"><label>أقصى حد للطلب</label><input id="f_maxqty" type="number" step="any" min="1" value="${p.max_qty == null ? '' : p.max_qty}"><small>اتركه فاضي = مفيش حد أقصى. لو اتحدد، العميل ميقدرش يطلب كمية أكبر منه — لا بالكتابة ولا بالزيادة.</small></div>
    </div>
    <div class="muted" id="f_pmhint" style="font-size:12px;margin-top:8px"></div>
    <div class="grid3" style="margin-top:10px">
      <div class="field" style="grid-column:span 3"><label>أنواع الطباعة المتاحة للعميل</label>
        <div id="f_printopts" class="chips" style="display:flex;gap:8px;flex-wrap:wrap"></div>
        <small>اختار واحدة أو أكتر من قايمة الطباعة. لو أكتر من واحدة العميل بيختار، ولو واحدة بس بتظهر كسطر ثابت.</small></div>
      <div class="field" style="grid-column:span 2"><label>وصف الطباعة للعميل (بيتولد من القايمة)</label>
        <input id="f_printnote" value="${esc(p.print_note || '')}" readonly style="background:#f6f7f9"></div>
      <div class="field"><label>أقصى عدد أوجه</label>
        <select id="f_printfaces">
          <option value="1"${Number(p.print_faces_max || 1) === 1 ? ' selected' : ''}>وجه واحد</option>
          <option value="2"${Number(p.print_faces_max || 1) === 2 ? ' selected' : ''}>وجه أو وجهين</option>
        </select></div>
      <div class="field"><label>خانة اسم اللون</label>
        <select id="f_printnames">
          <option value="auto"${p.print_color_names == null ? ' selected' : ''}>أوتوماتيك حسب نوع الطباعة</option>
          <option value="yes"${p.print_color_names === true ? ' selected' : ''}>تظهر وإجبارية</option>
          <option value="no"${p.print_color_names === false ? ' selected' : ''}>متظهرش</option>
        </select></div>
    </div>
  </div>

  <div class="sect"><h4>الطباعة والتصميم</h4>
    <div class="grid3">
      <div class="field"><label>نص المادة</label><input id="f_matlabel" value="${esc(p.material_label || '')}"></div>
      <div class="field"><label>رسم تصميم لوجو</label><input id="f_feelogo" type="number" step="any" value="${p.design_fee_logo == null ? 0 : p.design_fee_logo}"${RO}></div>
      <div class="field"><label>رسم تصميم لاي أوت</label><input id="f_feelayout" type="number" step="any" value="${p.design_fee_layout == null ? 0 : p.design_fee_layout}"${RO}></div>
      <div class="field"><label>تصميم إضافي</label><input id="f_feeextra" type="number" step="any" value="${p.design_extra_price == null ? 0 : p.design_extra_price}"${RO}></div>
    </div>
    <div style="display:flex;gap:20px;margin-top:10px;flex-wrap:wrap">
      <label class="chk"><input type="checkbox" id="f_printreq" ${p.print_required ? 'checked' : ''}> الطباعة إلزامية</label>
      <label class="chk"><input type="checkbox" id="f_overlapen" ${p.overlap_enabled ? 'checked' : ''}> تداخل مفعّل</label>
      <label class="chk"><input type="checkbox" id="f_custsize" ${p.custom_size_enabled === false ? '' : 'checked'}> المقاس المخصوص متاح</label>
    </div>
  </div>

  <details class="adv"><summary>إعدادات متقدمة — أكواد وJSON (للمبرمج)</summary>
    <div class="muted" style="font-size:12px;margin:6px 0 10px">الحقول دي بتتظبط مرة واحدة وقت تجهيز المنتج. لو مش متأكد من قيمة، سيبها زي ما هي.</div>
    <div class="grid3">
      <div class="field"><label>نوع الوحدة (unit_kind)</label><input id="f_unitkind" value="${esc(p.unit_kind || '')}" dir="ltr"></div>
      <div class="field"><label>لكل (per)</label><input id="f_per" type="number" step="any" value="${p.per == null ? 1 : p.per}"></div>
      <div class="field"><label>وحدة السعر (price_unit)</label><input id="f_priceunit" value="${esc(p.price_unit || '')}" dir="ltr"></div>
      <div class="field"><label>أقصى عدد تصميمات</label><input id="f_designsmax" type="number" value="${p.designs_max == null ? '' : p.designs_max}"></div>
      <div class="field"><label>تداخل الطباعة (overlap_min)</label><input id="f_overlapmin" type="number" step="any" value="${p.overlap_min == null ? '' : p.overlap_min}"></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label>شرائح السعر (tiers — JSON)</label><input id="f_tiers" class="mono" value="${esc(jv(p.tiers))}"${RO}><small>مصفوفة شرائح: الكمية والسعر</small></div>
      <div class="field"><label>خصومات الكمية (qty_discounts — JSON)</label><input id="f_qdisc" class="mono" value="${esc(jv(p.qty_discounts))}"${RO}><small>مثال: {"100":5,"500":10}</small></div>
      <div class="field"><label>شبكة الطباعة (print_grid — JSON)</label><input id="f_pgrid" class="mono" value="${esc(jv(p.print_grid))}"${RO}></div>
      <div class="field"><label>شبكة التداخل (print_overlap_grid — JSON)</label><input id="f_pogrid" class="mono" value="${esc(jv(p.print_overlap_grid))}"${RO}></div>
    </div>
  </details>

  <div class="sect"><h4>الصور والفيديو</h4>
    <div id="imgList"></div>
    <div class="imgrow"><input id="imgNew" placeholder="رابط الصورة الكامل أو اسم ملف على الموقع (مثال: https://showmasr.com/img/products/p8.jpg)"><button class="btn sm" id="imgAdd">إضافة</button></div>
    <div class="imgrow"><input id="imgUpload" type="file" accept="image/*"><button class="btn sm" id="imgUpBtn">رفع صورة جديدة</button></div>
    <div class="muted" style="font-size:12px;margin:6px 0 2px">المقاس المثالي للصورة: 1024×1024 مربع (1:1) — زي كارت التطبيق. أي صورة مش مربعة بتتقص من الجوانب في الكروت.</div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label>رابط فيديو يوتيوب</label><input id="f_yt" value="${esc(p.youtube_url || '')}" dir="ltr"></div>
      <div class="field"><label>تعليق الفيديو</label><input id="f_ytcap" value="${esc(p.video_caption || '')}"></div>
    </div>
  </div>

  <div class="sect"><h4>العلامة المائية</h4>
    <div class="muted" style="font-size:12px;margin:0 0 8px">زي المرجع: شبكة لوجو مدوّرة −٢٣°، ٧.٤٪ من الصورة، شفافية ٢٥٪. «تلقائي» بيختار اللون حسب إضاءة المكان.</div>
    <div id="wmChips" style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn sm wmchip" data-wm="auto">تلقائي</button>
      <button type="button" class="btn sm wmchip" data-wm="dark">غامق</button>
      <button type="button" class="btn sm wmchip" data-wm="light">فاتح</button>
      <button type="button" class="btn sm wmchip" data-wm="off">مقفول</button>
    </div>
    <div class="muted" id="wmHint" style="font-size:12px;margin-top:6px"></div>
  </div>

  <div class="sect"><h4>مواد/مقاسات المنتج (product_materials)</h4>
    <div id="matList"></div>
    <button class="btn sm" id="matAdd">+ مادة</button>
  </div>

  <div class="sect" style="display:flex;gap:10px">
  ${id ? `<div class="sect"><h4>المنتج المرفق (${kids.length})</h4>
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">كل واحد فيهم بيظهر للعميل كاختيار تحت المنتج الأساسي: صوره وسعره وحدّه الأدنى لوحده. تعدّلهم من هنا على طول.</p>
    <div id="kidsList"></div>
    <button class="btn" type="button" id="kidAdd" style="margin-top:10px">+ إضافة منتج مرفق</button>
  </div>` : ''}
    <button class="btn primary" id="pSave">حفظ المنتج</button>
    <button class="btn" id="pCancel">${id ? 'رجوع' : 'إلغاء'}</button>
    ${id ? '<div class="sp" style="flex:1"></div><button class="btn danger" id="pDel">حذف المنتج</button>' : ''}
  </div>`;

  /* لسه محفوظ: بنقول للمستخدم إن القيم اللي في الشاشة دي جاية من السيرفر بعد الحفظ */
  if (window.__justSaved && String(window.__justSaved) === String(id)) {
    window.__justSaved = null;
    const okb = document.createElement('div');
    okb.className = 'err-box';
    okb.style.cssText = 'margin:0 0 12px;background:#ecfdf3;border-color:#abefc6;color:#067647';
    okb.textContent = 'اتحفظ — القيم اللي في الشاشة دي هي اللي رجعت من السيرفر. تدوس «رجوع» ترجع للقايمة زي ما كنت.';
    const siteLine = document.createElement('div');
    siteLine.id = 'siteSyncLine';
    siteLine.style.cssText = 'margin-top:6px;font-size:12.5px;font-weight:600';
    siteLine.textContent = 'بنتأكد إن الموقع شايف التعديل…';
    okb.appendChild(siteLine);
    m.body.insertBefore(okb, m.body.firstChild);
    const savedAt = window.__justSavedAt || null;
    setTimeout(async () => {
      const want = { name: (document.getElementById('f_name') || {}).value, base: (document.getElementById('f_base') || {}).value };
      const st = await siteCatalogCheck(id, want, savedAt);
      if (!siteLine.isConnected) return;
      if (!st.checked) { siteLine.textContent = 'مش قادر أتأكد من الموقع دلوقتي (' + (st.err || 'شبكة') + ')'; siteLine.style.color = '#b54708'; return; }
      if (!st.stale) { siteLine.textContent = 'الموقع بيوري القيم دي بالفعل ✓'; siteLine.style.color = '#067647'; return; }
      siteLine.style.color = '#b54708';
      siteLine.textContent = st.missing
        ? 'اتحفظ ✓ — المنتج هيظهر على الموقع خلال ثواني.'
        : 'اتحفظ ✓ — هيتحدّث على الموقع خلال ثواني.';
    }, 60);
  }

  /* ---------- رسالة خطأ واضحة جوه الفورم ----------
     التوست لوحده كان بيختفي في ٣ ثواني والدرج طويل، فالمستخدم كان بيحس إن «مفيش حاجة حصلت».
     دلوقتي أي فشل بيظهر في صندوق أحمر ثابت فوق الفورم + الخانة الغلط بتتعلم. */
  const showFormErr = (msg, sel) => {
    let b = document.getElementById('pErrBox');
    if (!b) {
      b = document.createElement('div');
      b.id = 'pErrBox'; b.className = 'err-box';
      b.style.margin = '0 0 12px';
      m.body.insertBefore(b, m.body.firstChild);
    }
    b.style.display = 'block';
    b.innerHTML = '<b>مش اتحفظ:</b> ' + esc(msg);
    if (sel) {
      const f = document.querySelector(sel);
      if (f) {
        f.style.outline = '2px solid #b42318';
        f.addEventListener('input', () => { f.style.outline = ''; }, { once: true });
        try { f.scrollIntoView({ block: 'center' }); } catch (e) {}
      }
    }
    try { b.scrollIntoView({ block: 'center' }); } catch (e) {}
  };
  const clearFormErr = () => { const b = document.getElementById('pErrBox'); if (b) { b.style.display = 'none'; b.innerHTML = ''; } };
  /* ترجمة أخطاء الداتابيز لرسالة المستخدم يفهمها */
  const saveErrText = (e) => {
    const s = String((e && (e.raw || e.message)) || '');
    if (/duplicate key|23505/i.test(s)) return 'الكود ده موجود بالفعل — غيّر كود المنتج أو سيبه فاضي عشان يتولّد تلقائي.';
    if (/permission denied|42501|row-level security|violates row-level/i.test(s)) return 'مالكش صلاحية إضافة/تعديل المنتجات على الحساب ده.';
    if (/null value in column/i.test(s)) { const mm = s.match(/column "([^"]+)"/); return 'خانة إجبارية فاضية' + (mm ? ': ' + mm[1] : '') + ' — املأها وجرب تاني.'; }
    if (/Failed to fetch|NetworkError|load failed/i.test(s)) return 'الشبكة قطعت وسط الحفظ — جرب تاني.';
    return s || 'حصل خطأ مش معروف';
  };

  /* images */
  let imgs = Array.isArray(p.images) ? p.images.slice() : [];
  /* 2026-12-29: الرفع async — كان ممكن «حفظ المنتج» يتداس قبل ما يخلص، فتتحفظ images فاضية
     والمنتج يطلع من غير صورة. IMG_BUSY بيمنع الحفظ طول ما فيه رفع، وIMG_ERR بيمنعه لو الرفع فشل. */
  let IMG_BUSY = 0, IMG_ERR = null;
  function imgErrText(e, f) {
    const t = (f && f.type) || '', n = (f && f.name) || '';
    if (/heic|heif/i.test(t) || /\.(heic|heif)$/i.test(n)) return 'الملف HEIC — حوّله JPG أو PNG الأول';
    if (f && f.size > 8 * 1024 * 1024) return 'الصورة أكبر من ٨ ميجا — صغّرها وارفعها تاني';
    if (/Failed to fetch|NetworkError/i.test(String((e && e.message) || e))) return 'مفيش اتصال بالسيرفر وقت الرفع — جرّب تاني';
    return (e && e.message) || 'سبب غير معروف';
  }
  let wmMode = (p.watermark_mode === 'dark' || p.watermark_mode === 'light') ? p.watermark_mode : (p.watermark === false ? 'off' : 'auto');
  function paintWm() {
    document.querySelectorAll('#wmChips .wmchip').forEach(b => b.classList.toggle('primary', b.getAttribute('data-wm') === wmMode));
    const hint = $('#wmHint');
    if (hint) hint.textContent = wmMode === 'off' ? 'الصور بتترفع من غير علامة، والأصل النضيف بيتحفظ في images_clean.' : 'الصور الجديدة بتترفع عليها العلامة، والأصل النضيف بيتحفظ في images_clean.';
  }
  document.querySelectorAll('#wmChips .wmchip').forEach(b => b.onclick = () => { wmMode = b.getAttribute('data-wm'); paintWm(); });
  paintWm();
  function drawImgs() {
    $('#imgList').innerHTML = imgs.length ? imgs.map((f, i) => `<div class="imgrow"><img class="thumb" src="${imgUrl(f)}" alt=""><input value="${esc(f)}" data-i="${i}" class="imgIn"><button class="btn sm" data-up="${i}">↑</button><button class="btn sm" data-del="${i}">حذف</button></div>`).join('') : '<div class="muted" style="margin-bottom:8px">مفيش صور</div>';
    $('#imgList').querySelectorAll('.imgIn').forEach(inp => inp.onchange = () => { imgs[+inp.getAttribute('data-i')] = inp.value.trim(); drawImgs(); });
    $('#imgList').querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.getAttribute('data-up'); if (i > 0) { const t = imgs[i - 1]; imgs[i - 1] = imgs[i]; imgs[i] = t; drawImgs(); } });
    $('#imgList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { imgs.splice(+b.getAttribute('data-del'), 1); drawImgs(); });
  }
  drawImgs();
  $('#imgAdd').onclick = () => { const v = $('#imgNew').value.trim(); if (v) { imgs.push(v); $('#imgNew').value = ''; drawImgs(); } };
  $('#imgUpBtn').onclick = async () => {
    const f = $('#imgUpload').files[0]; if (!f) { toast('اختار صورة الأول'); return; }
    const pid = keySeg(p.id || $('#f_id').value.trim() || 'new');
    const nm = siteImgName('.jpg');
    const shownPath = 'products/' + pid + '/' + nm;
    const cleanPath = 'originals/products/' + pid + '/' + nm;
    const _sb = $('#pSave');
    IMG_BUSY++; IMG_ERR = null;
    if (_sb) { _sb.dataset.txt = _sb.dataset.txt || _sb.textContent; _sb.disabled = true; _sb.textContent = 'بترفع الصورة…'; }
    try {
      const out = await smProcess(f, 1200, 0.72, wmMode);
      const shown = (wmMode === 'off') ? out.clean : (out.marked || out.clean);
      /* نفس المسار في التخزين وفي الرابط — ده شرط مزامنة الموقع */
      const url = await siteUpload(shownPath, shown);
      siteUpload(cleanPath, out.clean).catch(() => {});
      imgs.push(url); drawImgs();
      toast('الصورة اترفعت — هتظهر على الموقع خلال ٥ دقايق', 'ok');
    } catch (e) {
      IMG_ERR = imgErrText(e, f);
      toast('الرفع فشل: ' + IMG_ERR + ' — المنتج مش هيتحفظ من غير الصورة', 'bad');
    } finally {
      IMG_BUSY--;
      if (_sb) { _sb.disabled = false; _sb.textContent = _sb.dataset.txt || 'حفظ المنتج'; }
    }
  };

  /* materials */
  function drawMats() {
    $('#matList').innerHTML = mats.length ? `<table><thead><tr><th>الاسم</th><th>أسعار (JSON)</th><th>صور الخامة</th><th>أقل كمية</th><th>خطوة</th><th>طباعة</th><th>مفعّل</th><th></th></tr></thead><tbody>` +
      mats.map((mm, i) => `<tr>
        <td><input data-mi="${i}" data-k="name" value="${esc(mm.name || '')}" style="width:120px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="prices" class="mono" value="${esc(jv(mm.prices))}" style="width:230px;padding:5px;border:1px solid var(--line);border-radius:6px"${RO}></td>
        <td style="min-width:150px"><input data-mi="${i}" data-k="images" value="${esc((mm.images || []).join('، '))}" placeholder="أسماء الصور مفصولة بفاصلة" style="width:130px;padding:5px;border:1px solid var(--line);border-radius:6px"><button class="btn sm" type="button" data-mup="${i}" title="ارفع صورة للخامة دي">↑</button></td>
        <td><input data-mi="${i}" data-k="min_qty" type="number" step="any" value="${mm.min_qty == null ? '' : mm.min_qty}" style="width:80px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="qty_step" type="number" step="any" value="${mm.qty_step == null ? '' : mm.qty_step}" style="width:70px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="print_price" type="number" step="any" value="${mm.print_price == null ? '' : mm.print_price}" style="width:80px;padding:5px;border:1px solid var(--line);border-radius:6px"${RO}></td>
        <td><input type="checkbox" data-mi="${i}" data-k="active" ${mm.active === false ? '' : 'checked'}></td>
        <td><button class="btn sm danger" data-mdel="${i}">حذف</button></td></tr>`).join('') + '</tbody></table>'
      : '<div class="muted" style="margin-bottom:8px">مفيش مواد</div>';
    /* رفع صورة لخامة معيّنة على نفس bucket المنتجات */
    $('#matList').querySelectorAll('[data-mup]').forEach(b => b.onclick = () => {
      const idx = +b.getAttribute('data-mup');
      const fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*';
      fi.onchange = async () => {
        const f = fi.files && fi.files[0]; if (!f) return;
        const pid = keySeg(id || $('#f_id').value.trim() || 'new');
        const nm = siteImgName('.jpg');
        const shownPath = 'products/' + pid + '/m' + idx + '-' + nm;
        try {
          const out = await smProcess(f, 1200, 0.82);
          const url = await siteUpload(shownPath, out.clean);
          siteUpload('originals/' + shownPath, out.clean).catch(() => {});
          mats[idx].images = (mats[idx].images || []).concat([url]);
          drawMats(); toast('الصورة اترفعت للخامة — هتظهر على الموقع خلال ٥ دقايق', 'ok');
        } catch (e) { toast('الرفع فشل: ' + errText(e), 'bad'); }
      };
      fi.click();
    });
    $('#matList').querySelectorAll('[data-mi]').forEach(inp => {
      inp.onchange = () => {
        const i = +inp.getAttribute('data-mi'), k = inp.getAttribute('data-k');
        let v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (['min_qty', 'qty_step', 'print_price'].indexOf(k) >= 0) v = v === '' ? null : Number(v);
        if (k === 'images') v = String(v || '').split(/[،,\n]/).map(x => x.trim()).filter(Boolean);
        if (k === 'prices') { try { v = JSON.parse(v || '{}'); } catch (e) { toast('أسعار المادة لازم تكون JSON صحيح', 'bad'); return; } }
        mats[i][k] = v;
      };
    });
    $('#matList').querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { mats.splice(+b.getAttribute('data-mdel'), 1); drawMats(); });
  }
  drawMats();
  $('#matAdd').onclick = () => { mats.push({ product_id: p.id || null, name: '', prices: {}, min_qty: null, qty_step: null, active: true, sort: mats.length + 1 }); drawMats(); };

  /* نوع الطلب: print_mode — سادة وطباعة / سادة بس / طباعة بس */
  let pmodeVal = p.print_mode || '';
  const PM_HINT = {
    plain_and_print: 'العميل يختار سادة أو مطبوع، والحد الأدنى بيتطبق على اللي يختاره.',
    plain_only: 'مفيش طباعة على المنتج — العميل بيطلب سادة بس، وحد الكمية = أقل كمية سادة.',
    print_only: 'العميل بيطلب مطبوع بس — مفيش خيار «سادة»، وحد الكمية = أكبر من (سادة، مطبوع).'
  };
  function paintPmode() {
    const seg = $('#f_pmseg'); if (!seg) return;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.pm === pmodeVal));
    const h = $('#f_pmhint'); if (h) h.textContent = PM_HINT[pmodeVal] || 'اختار نوع الطلب: المنتج ده بيتباع سادة ولا مطبوع ولا الاتنين.';
    /* «سادة بس» = مفيش طباعة: نقفل أنواع الطباعة وأوجهها وخانة اسم اللون ونتفضيهم */
    const lock = pmodeVal === 'plain_only';
    const box = $('#f_printopts');
    if (box) {
      box.style.opacity = lock ? '.45' : '1';
      box.querySelectorAll('button').forEach(b => { b.disabled = lock; });
      if (lock && window.__pickedPrintOpts && window.__pickedPrintOpts.length) {
        window.__pickedPrintOpts.length = 0;
        const note = $('#f_printnote'); if (note) note.value = '';
        if (box.__paint) box.__paint();
      }
    }
    ['#f_printfaces', '#f_printnames'].forEach(sel => { const el = $(sel); if (el) el.disabled = lock; });
    if (lock) { const nm = $('#f_printnames'); if (nm) nm.value = 'no'; }
  }
  if ($('#f_pmseg')) {
    $('#f_pmseg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; pmodeVal = b.dataset.pm; $('#f_pmseg').classList.remove('req-miss'); paintPmode(); };

    /* قايمة الطباعة: اختيار متعدد من print_options */
    window.__pickedPrintOpts = Array.isArray(p.print_option_ids) ? p.print_option_ids.slice() : [];
    (async () => {
      const box = $('#f_printopts'); if (!box) return;
      let opts = [];
      try { opts = await api('/rest/v1/print_options?select=id,name,note,sort,active&active=eq.true&order=sort.asc') || []; } catch (e) { opts = []; }
      if (!opts.length) { box.innerHTML = '<span class="muted">مفيش أنواع طباعة في القايمة — ضيفها من «الإدارة ← أنواع الطباعة».</span>'; return; }
      const paint = () => {
        box.innerHTML = opts.map(o => `<button type="button" class="btn sm${window.__pickedPrintOpts.includes(o.id) ? ' primary' : ''}" data-po="${esc(o.id)}" title="${esc(o.note || '')}">${esc(o.name)}</button>`).join('');
        box.querySelectorAll('[data-po]').forEach(b => { if (pmodeVal === 'plain_only') b.disabled = true; });
        box.querySelectorAll('[data-po]').forEach(b => b.onclick = () => {
          if (pmodeVal === 'plain_only') { pmodeVal = 'plain_and_print'; paintPmode(); }
          const id = b.getAttribute('data-po');
          const i = window.__pickedPrintOpts.indexOf(id);
          if (i >= 0) window.__pickedPrintOpts.splice(i, 1); else window.__pickedPrintOpts.push(id);
          const chosen = opts.filter(o => window.__pickedPrintOpts.includes(o.id));
          const note = $('#f_printnote'); if (note) note.value = chosen.map(o => o.name).join(' · ');
          paint();
        });
      };
      box.__paint = paint;
      paint();
      const chosen = opts.filter(o => window.__pickedPrintOpts.includes(o.id));
      const note = $('#f_printnote'); if (note && !note.value) note.value = chosen.map(o => o.name).join(' · ');
      paintPmode();
    })();
    paintPmode();
  }

  /* save */
  const numOrNull = (v) => v === '' ? null : Number(v);
  const jsonOr = (sel, dflt, label) => {
    const v = $(sel).value.trim();
    if (!v) return dflt;
    try { return JSON.parse(v); } catch (e) { throw new Error('صيغة «' + (label || sel) + '» مش JSON صحيح — راجعها أو سيبها فاضية'); }
  };
  const csv = (v) => v.split(/[،,]/).map(s => s.trim()).filter(Boolean);
  $('#pCancel').onclick = m.close;
  /* --- المنتجات المرفقة: عرض وتعديل من نفس الشاشة --- */
  (function(){
    const box = $('#kidsList'); if (!box) return;
    if (!kids.length) { box.innerHTML = '<div class="empty" style="padding:10px">مفيش منتج مرفق على المنتج ده.</div>'; }
    else box.innerHTML = kids.map(k => {
      const img = (k.images && k.images[0]) ? imgUrl(k.images[0]) : '';
      return `<div class="row" style="display:flex;gap:12px;align-items:center;padding:10px;border:1px solid var(--line);border-radius:12px;margin-bottom:8px">
        <div style="width:64px;height:64px;border-radius:10px;overflow:hidden;background:var(--line);flex:none">${img ? `<img src="${esc(img)}" style="width:100%;height:100%;object-fit:cover">` : ''}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:800">${esc(k.name || k.id)} ${k.active === false ? '<span class="muted">(مخفي)</span>' : ''}</div>
          <div class="muted" style="font-size:12.5px">${esc(k.id)} · ${money(k.base)} ج.م · أقل كمية ${k.min_qty == null ? '—' : k.min_qty}${k.print_min ? ' · طباعة من ' + k.print_min : ''}</div>
        </div>
        <button class="btn" type="button" data-kid="${esc(k.id)}">تعديل</button>
      </div>`;
    }).join('');
    box.addEventListener('click', function(e){
      const b = e.target.closest ? e.target.closest('[data-kid]') : null; if (!b) return;
      const kid = b.getAttribute('data-kid'); m.close(); productEditor(kid);
    });
    const add = $('#kidAdd');
    if (add) add.onclick = function(){ m.close(); productEditor(null, p.cat, id); };
  })();
  ['#f_name', '#f_id'].forEach(sel => { const el = $(sel); if (el) el.addEventListener('input', clearFormErr); });
  $('#pSave').onclick = async () => {
    const btn = $('#pSave');
    /* 2026-12-29: ممنوع نحفظ والرفع لسه شغال أو فشل — دي كانت بتخلي المنتج يتسجل بصور فاضية */
    if (IMG_BUSY > 0) { toast('الصورة لسه بترفع — استنى ثانية وبعدين احفظ', 'bad'); return; }
    if (IMG_ERR) { toast('الصورة مرفعتش (' + IMG_ERR + ') — ارفعها تاني أو شيلها من الشاشة قبل الحفظ', 'bad'); return; }
    btn.disabled = true;
    clearFormErr();
    /* نوع الطلب إلزامي — بنوقف قبل الداتابيز بدل ما نحفظ بنوع مش مقصود */
    if (!pmodeVal) {
      const m0 = 'اختار نوع الطلب: «سادة وطباعة» ولا «سادة بس» ولا «طباعة بس» — ده إجباري.';
      showFormErr(m0, '#f_pmseg');
      toast(m0, 'bad');
      const seg = $('#f_pmseg');
      if (seg) seg.classList.add('req-miss');
      btn.disabled = false; return;
    }
    try {
      /* رابط فيديو المنتج: لازم يوتيوب صحيح (watch / youtu.be / shorts / embed / live / كود 11 حرف).
         قبل كده أي كلام كان بيتحفظ ويطلع المنتج من غير فيديو من غير ما حد يعرف ليه. */
      const ytRaw = ($('#f_yt') ? $('#f_yt').value.trim() : '');
      let ytUrl = null;
      if (ytRaw) {
        const mm = ytRaw.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
        const vid = mm ? mm[1] : (/^[A-Za-z0-9_-]{11}$/.test(ytRaw) ? ytRaw : '');
        if (!vid) {
          showFormErr('رابط الفيديو مش لينك يوتيوب صحيح. الصق رابط زي youtube.com/watch?v=… أو youtu.be/… أو shorts/… (أو كود الفيديو 11 حرف بس).', '#f_yt');
          throw Object.assign(new Error('رابط الفيديو غلط'), { shown: true });
        }
        ytUrl = 'https://www.youtube.com/watch?v=' + vid;
      }
      const body = {
        name: $('#f_name').value.trim(),
        cat: $('#f_cat').value,
        group_id: $('#f_group').value || null,
        parent_id: $('#f_parent').value.trim() || null,
        sort: numOrNull($('#f_sort').value) || 0,
        icon: $('#f_icon').value.trim() || null,
        description: $('#f_desc').value.trim() || null,
        active: $('#f_active').checked,
        hot: $('#f_hot').checked,
        min_qty: numOrNull($('#f_minqty').value),
        max_qty: numOrNull($('#f_maxqty').value),
        step: numOrNull($('#f_step').value),
        qty_unit: $('#f_qtyunit').value.trim() || null,
        base: numOrNull($('#f_base').value),
        unit: $('#f_unit').value.trim() || null,
        unit_kind: $('#f_unitkind').value.trim() || null,
        per: numOrNull($('#f_per').value),
        price_unit: $('#f_priceunit').value.trim() || null,
        pricing_mode: $('#f_pmode').value.trim() || 'legacy',
        opt1_lab: $('#f_o1lab').value.trim() || null,
        opt1: csv($('#f_o1').value),
        opt2_lab: $('#f_o2lab').value.trim() || null,
        opt2: csv($('#f_o2').value),
        tiers: jsonOr('#f_tiers', [], 'شرائح السعر'),
        qty_discounts: jsonOr('#f_qdisc', {}, 'خصومات الكمية'),
        material_label: $('#f_matlabel').value.trim() || null,
        print_min: numOrNull($('#f_printmin').value),
        print_mode: pmodeVal || null,
        print_option_ids: pmodeVal === 'plain_only' ? [] : (window.__pickedPrintOpts || []),
        print_faces_max: pmodeVal === 'plain_only' ? null : Number($('#f_printfaces').value || 1),
        print_color_names: pmodeVal === 'plain_only' ? false : ($('#f_printnames').value === 'auto' ? null : ($('#f_printnames').value === 'yes')),
        designs_max: numOrNull($('#f_designsmax').value),
        design_fee_logo: numOrNull($('#f_feelogo').value) || 0,
        design_fee_layout: numOrNull($('#f_feelayout').value) || 0,
        design_extra_price: numOrNull($('#f_feeextra').value) || 0,
        overlap_min: numOrNull($('#f_overlapmin').value),
        print_grid: jsonOr('#f_pgrid', {}, 'شبكة الطباعة'),
        print_overlap_grid: jsonOr('#f_pogrid', {}, 'شبكة التداخل'),
        /* print_enabled مابيتكتبش إلا لما نوع الطلب يتغيّر — عشان أي حفظ عادي ما يمسحهوش */
        print_required: $('#f_printreq').checked,
        overlap_enabled: $('#f_overlapen').checked,
        custom_size_enabled: $('#f_custsize') ? $('#f_custsize').checked : true,
        images: imgs,
        watermark: wmMode !== 'off',
        watermark_mode: wmMode,
        youtube_url: ytUrl,
        video_caption: $('#f_ytcap').value.trim() || null
      };
      /* من غير «تعديل الأسعار»: السعر مابيتكتبش خالص في التعديل (القيمة اللي في الداتابيز بتفضل زي ما هي) */
      if (!PX && id) { ['base','pricing_mode','tiers','qty_discounts','design_fee_logo','design_fee_layout','design_extra_price','print_grid','print_overlap_grid'].forEach(k => { delete body[k]; }); }
      if (!body.name) { showFormErr('اسم المنتج مطلوب — الخانة الأولى فوق.', '#f_name'); throw Object.assign(new Error('اسم المنتج مطلوب'), { shown: true }); }
      if (pmodeVal && pmodeVal !== 'plain_only' && !(body.print_option_ids || []).length) {
        showFormErr('المنتج ده فيه طباعة — اختار نوع طباعة واحد على الأقل من «أنواع الطباعة المتاحة للعميل»، أو حوّله «سادة بس».', '#f_printopts');
        throw Object.assign(new Error('نوع الطباعة مطلوب'), { shown: true });
      }
      if (pmodeVal && pmodeVal !== (p.print_mode || '')) body.print_enabled = (pmodeVal !== 'plain_only');
      /* required columns: never send null where the table says NOT NULL */
      const REQ_NUM = { designs_max: 1, min_qty: 1, step: 1, per: 1, base: 0, sort: 0, design_fee_logo: 0, design_fee_layout: 0, design_extra_price: 0 };
      const REQ_TXT = { icon: 'box', pricing_mode: 'legacy', qty_unit: 'قطعة', unit: 'ج.م / قطعة', unit_kind: 'piece', price_unit: 'piece', description: '' };
      /* تعديل: الحقل الفاضي مايتكتبش بقيمة من عندنا — بنسيبه زي ما هو في الداتابيز.
         إنشاء: لازم قيمة افتراضية للأعمدة اللي مش بتقبل فاضي. */
      Object.keys(REQ_TXT).forEach(k => {
        if (body[k] == null || body[k] === '') { if (id) delete body[k]; else body[k] = REQ_TXT[k]; }
      });
      Object.keys(REQ_NUM).forEach(k => {
        if (body[k] == null) { if (id) delete body[k]; else body[k] = REQ_NUM[k]; }
      });
      Object.keys(body).forEach(k => { if (body[k] === null && ['tiers','qty_discounts','print_grid','print_overlap_grid','images','opt1','opt2'].indexOf(k) >= 0) body[k] = (k === 'tiers' || k === 'images' || k === 'opt1' || k === 'opt2') ? [] : {}; });
      let pid = id;
      if (id) {
        await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body, prefer: 'return=minimal' });
      } else {
        pid = ($('#f_id').value.trim() || ('p' + Date.now().toString(36)));
        body.id = pid;
        /* كود مكرر = 409 من الداتابيز؛ بنفحصه قبل الإرسال عشان الرسالة تبقى واضحة واسمها الكود */
        try {
          const dup = await api('/rest/v1/products?select=id&id=eq.' + encodeURIComponent(pid));
          if (dup && dup.length) {
            showFormErr('كود المنتج «' + pid + '» مستخدم بالفعل — غيّره أو سيب الخانة فاضية عشان يتولّد تلقائي.', '#f_id');
            throw Object.assign(new Error('كود مكرر'), { shown: true });
          }
        } catch (e3) { if (e3 && e3.shown) throw e3; }
        await api('/rest/v1/products', { method: 'POST', body: body, prefer: 'return=minimal' });
      }
      /* materials: upsert the rows we have, delete removed ones */
      if (mats.length || id) {
        const existing = id ? await api('/rest/v1/product_materials?select=id&product_id=eq.' + encodeURIComponent(pid)).catch(() => []) : [];
        const keep = mats.filter(x => x.id).map(x => x.id);
        for (const dead of (existing || []).filter(x => keep.indexOf(x.id) < 0)) {
          await api('/rest/v1/product_materials?id=eq.' + encodeURIComponent(dead.id), { method: 'DELETE', prefer: 'return=minimal', allowEmpty: true });
        }
        for (const mm of mats) {
          const row = Object.assign({}, mm, { product_id: pid });
          if (!row.id) delete row.id;
          if (!PX) { if (row.id) { delete row.prices; delete row.print_price; } else { row.prices = {}; row.print_price = null; } }
          if (row.id) await api('/rest/v1/product_materials?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body: row, prefer: 'return=minimal' });
          else await api('/rest/v1/product_materials', { method: 'POST', body: row, prefer: 'return=minimal' });
        }
      }
      /* صور اتشالت من المنتج: بنمسح ملفاتها من التخزين كمان عشان مايفضلوش يتامى */
      const removedImgs = (Array.isArray(p.images) ? p.images : []).filter(x => x && imgs.indexOf(x) < 0);
      /* بعد الحفظ: بنقرا الصف من السيرفر ونقارن اللي بعتناه باللي رجع فعلاً.
         «اتحفظ» مش بتتقال غير لما القيم اللي رجعت تطابق اللي طلبناه. */
      let diffFields = [];
      try {
        const back = await api('/rest/v1/products?select=*&id=eq.' + encodeURIComponent(pid));
        const got = Array.isArray(back) ? back[0] : null;
        if (got) {
          const emptyish = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
          diffFields = Object.keys(body).filter(k => {
            if (['images', 'images_clean', 'description', 'tiers', 'qty_discounts', 'print_grid', 'print_overlap_grid', 'opt1', 'opt2'].indexOf(k) >= 0) return false;
            const a = body[k], b = got[k];
            /* فاضي = فاضي: [] وnull نفس المعنى في الداتابيز، مش فرق يستاهل تحذير */
            if (emptyish(a) && emptyish(b)) return false;
            if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(a.slice().sort()) !== JSON.stringify(b.slice().sort());
            if (a === null || b === null) return (a === null) !== (b === null);
            if (typeof a === 'number' || typeof b === 'number') return Number(a) !== Number(b);
            if (typeof a === 'boolean' || typeof b === 'boolean') return !!a !== !!b;
            if (typeof a === 'object') return false;
            return String(a) !== String(b);
          });
        }
      } catch (e) { }
      m.close();
      if (diffFields.length) {
        toast('اتحفظ، بس السيرفر رجّع قيم مختلفة في: ' + diffFields.slice(0, 4).join('، '), 'bad');
      } else {
        toast('اتحفظ', 'ok');
      }
      /* مفيش رجوع تلقائي للقايمة: بنعيد فتح نفس المنتج بالقيم اللي رجعت من السيرفر،
         والقايمة اللي ورا مابتترسمش من جديد فالفلاتر والسكرول زي ما هما */
      window.__justSaved = pid;
      window.__justSavedAt = Date.now();
      await siteBuildFlag('product', pid, Object.keys(body || {}));
      try { await productEditor(pid); } catch (e) { window.__justSaved = null; route(); }
      if (removedImgs.length) {
        const sr = await storageRemove('product-images', removedImgs);
        if (!sr.ok) toast('اتحفظ، بس مش قادر أمسح ' + sr.failed.length + ' صورة قديمة من التخزين', 'bad');
      }
    } catch (e) {
      if (!e || !e.shown) {
        const msg = saveErrText(e);
        showFormErr(msg);
        toast('الحفظ فشل: ' + msg, 'bad');
      }
    }
    finally { btn.disabled = false; }
  };
  if (id) $('#pDel').onclick = () => confirmBox('حذف المنتج نهائيًا؟ (ومعاه صوره من التخزين)', async () => {
    try {
      /* المنتج الأول — هو اللي بيفشل لو الصلاحية ناقصة. المواد تنضيف بعده، وممكن تكون مش موجودة أصلاً. */
      const imgsToDrop = (Array.isArray(p.images) ? p.images : []).concat(Array.isArray(p.images_clean) ? p.images_clean : []);
      await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
      await api('/rest/v1/product_materials?product_id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal', allowEmpty: true });
      m.close(); toast('اتحذف', 'ok'); route();
      /* الملفات بتتشال بعد ما الصف يمسح — ولو فشلت بنقولها صريح بدل ما نسكت */
      if (imgsToDrop.length) {
        const sr = await storageRemove('product-images', imgsToDrop);
        if (!sr.ok) alertBox('المنتج اتحذف من اللوحة، بس مش قادر أمسح ' + sr.failed.length + ' صورة من التخزين:\n' + sr.failed.slice(0, 6).join('\n') + '\nجرب تاني أو امسحها من لوحة Supabase.', 'الصور لسه في التخزين');
      }
    } catch (e) { const msg = saveErrText(e); showFormErr(msg); toast('الحذف فشل: ' + msg, 'bad'); }
  }, 'حذف');
}
