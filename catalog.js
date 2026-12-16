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
const imgUrl = (f) => f ? BUCKET_IMAGES + encodeURIComponent(f) : null;
function priceOf(p) {
  let v = null;
  (p.product_materials || []).filter(m => m.active !== false).forEach(m => {
    const pr = m.prices || {};
    Object.keys(pr).forEach(k => { const n = Number(pr[k]); if (isFinite(n) && n > 0 && (v === null || n < v)) v = n; });
  });
  if (v === null) v = Number(p.base) || 0;
  return v;
}

const PROD_FIXED_CATS = ['تغليف', 'طباعة', 'دعاية'];
/* المنتج بيخزّن اسم القسم نفسه (زي تطبيق الإدارة بالظبط)، لو القيمة كود قسم بنحوّلها للاسم */
const catLabel = (v) => { const t = String(v || '').trim(); if (!t) return ''; const c = (CATS.list || []).find(x => x.id === t || x.name === t); return c ? c.name : t; };
const FOLD_OPEN = {};

VIEWS.products = {
  title: 'المنتجات',
  async render(el) {
    await loadTaxonomy(true);
    let tab = 'list', q = S.query.q || '';
    el.innerHTML = `<div class="panel">
      <div class="bar">
        <div class="seg" id="pseg">
          <button data-tab="list" class="on">المنتجات</button>
          <button data-tab="tax">الأقسام والفئات</button>
        </div>
        <div class="sp"></div>
        <input id="pq" placeholder="بحث بالاسم" value="${esc(q)}" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;min-width:190px">
        <button class="btn primary" id="pnew">+ منتج جديد</button>
      </div>
      <div id="ptab"></div></div>`;
    const body = $('#ptab');
    const paint = () => {
      $('#pseg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
      if (tab === 'tax') { VIEWS.categories.render(body); return; }
      drawFolders(body, q);
    };
    $('#pseg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.tab; paint(); };
    $('#pq').oninput = () => { clearTimeout(window.__pqT); window.__pqT = setTimeout(() => { q = $('#pq').value.trim(); if (tab === 'list') drawFolders(body, q); }, 350); };
    $('#pnew').onclick = () => productEditor(null);
    paint();
  }
};

/* نفس تقسيم لوحة التطبيق: فولدر لكل قسم، والمنتجات جواه، و«+ منتج في <القسم>» تحت */
async function drawFolders(box, q) {
  box.innerHTML = '<div class="empty">جاري التحميل…</div>';
  const f = ['select=id,name,cat,group_id,active,hot,sort,base,min_qty,qty_unit,images,product_materials(prices,active)'];
  if (q) f.push('name=ilike.*' + encodeURIComponent(q) + '*');
  f.push('order=sort.asc,created_at.desc', 'limit=1000');
  let rows = [];
  try { rows = await api('/rest/v1/products?' + f.join('&')); }
  catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; return; }
  const map = {}, order = [];
  rows.forEach(p => { const c = catLabel(p.cat) || 'من غير تصنيف'; if (!map[c]) { map[c] = []; order.push(c); } map[c].push(p); });
  const fixed = PROD_FIXED_CATS.filter(c => map[c]);
  const rest = order.filter(c => fixed.indexOf(c) < 0).sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  const cats = fixed.concat(rest);
  if (!cats.length) { box.innerHTML = '<div class="empty">مفيش منتجات مطابقة</div>'; return; }
  const gname = (id) => (CATS.groups.find(g => g.id === id) || {}).name || '';
  box.innerHTML = cats.map(c => {
    const list = map[c], on = list.filter(p => p.active).length;
    const open = FOLD_OPEN[c] !== false;
    return `<div class="fold${open ? ' open' : ''}" data-cat="${esc(c)}">
      <div class="fold-h"><span class="fold-i">${icoFolder()}</span>
        <span class="fold-m"><span class="fold-t">${esc(c)}</span><span class="fold-s">${list.length} منتج · ${on} ظاهر</span></span>
        <span class="fold-a">${open ? '▴' : '▾'}</span></div>
      ${open ? `<div class="fold-b"><table><thead><tr><th></th><th>الاسم</th><th>الفئة</th><th>السعر</th><th>أقل كمية</th><th>ظاهر</th><th></th></tr></thead><tbody>` +
        list.map(p => `<tr>
          <td>${p.images && p.images[0] ? `<img class="thumb" src="${imgUrl(p.images[0])}" alt="">` : '<span class="thumb ph">—</span>'}</td>
          <td><b>${esc(p.name)}</b><div class="muted mono">${esc(p.id)}</div></td>
          <td>${esc(gname(p.group_id))}</td>
          <td class="num">${money(priceOf(p))}</td>
          <td class="num">${money(p.min_qty)} ${esc(p.qty_unit || '')}</td>
          <td><button class="btn sm" data-tog="${esc(p.id)}" title="إظهار/إخفاء">${p.active ? '<span class="pill ok">ظاهر</span>' : '<span class="pill">مخفي</span>'}</button></td>
          <td class="row-actions"><button class="btn sm" data-edit="${esc(p.id)}">تعديل</button></td></tr>`).join('') +
        '</tbody></table><button class="btn sm padd" data-add="' + esc(c) + '">+ منتج في ' + esc(c) + '</button></div>' : ''}
    </div>`;
  }).join('');

  box.querySelectorAll('.fold-h').forEach(h => h.onclick = () => {
    const c = h.parentNode.getAttribute('data-cat');
    FOLD_OPEN[c] = FOLD_OPEN[c] === false;
    drawFolders(box, q);
  });
  box.querySelectorAll('[data-edit]').forEach(b => b.onclick = (e) => { e.stopPropagation(); productEditor(b.getAttribute('data-edit')); });
  box.querySelectorAll('[data-add]').forEach(b => b.onclick = (e) => { e.stopPropagation(); productEditor(null, b.getAttribute('data-add')); });
  box.querySelectorAll('[data-tog]').forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    const id = b.getAttribute('data-tog');
    const cur = rows.find(x => x.id === id);
    try {
      await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { active: !cur.active }, prefer: 'return=minimal' });
      toast(!cur.active ? 'المنتج ظاهر للعملاء' : 'المنتج اتخفي'); drawFolders(box, q);
    } catch (err) { toast('مش قادر أغيّر: ' + (err.message || err), 'bad'); }
  });
}
function icoFolder() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" style="width:19px;height:19px"><path d="M3.5 8a2 2 0 0 1 2-2h3.3l1.9 2.3h7.8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2z"/></svg>';
}

/* ---------- product editor ---------- */
async function productEditor(id, presetCat) {
  await loadTaxonomy();
  const m = modal({ title: id ? 'تعديل منتج' : 'منتج جديد', wide: true, footer: false });
  m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
  let p = { active: true, hot: false, pricing_mode: 'legacy', sort: 0, min_qty: 1, step: 1, base: 0, images: [], opt1: [], opt2: [], tiers: [], qty_discounts: {}, print_grid: {}, print_overlap_grid: {} };
  /* «+ منتج في <قسم>» بيفتح الفورم على نفس القسم زي لوحة التطبيق */
  if (!id && presetCat) p.cat = presetCat;
  let mats = [];
  if (id) {
    const [row] = await api('/rest/v1/products?select=*&id=eq.' + encodeURIComponent(id));
    if (!row) { m.close(); toast('المنتج مش موجود', 'bad'); return; }
    p = row;
    try { mats = await api('/rest/v1/product_materials?select=*&product_id=eq.' + encodeURIComponent(id) + '&order=sort.asc'); } catch (e) { mats = []; }
  }
  const catVals = [];
  CATS.list.forEach(c => { const n = c.name || c.id; if (catVals.indexOf(n) < 0) catVals.push(n); });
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
      <div class="field"><label>منتج أب (اختياري)</label><input id="f_parent" value="${esc(p.parent_id || '')}"></div>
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
    <div class="grid3">
      <div class="field"><label>أقل كمية</label><input id="f_minqty" type="number" step="any" value="${p.min_qty == null ? 1 : p.min_qty}"></div>
      <div class="field"><label>خطوة الكمية</label><input id="f_step" type="number" step="any" value="${p.step == null ? 1 : p.step}"></div>
      <div class="field"><label>وحدة الكمية</label><input id="f_qtyunit" value="${esc(p.qty_unit || '')}" placeholder="علبة / متر / كيلو"></div>
      <div class="field"><label>السعر الأساسي</label><input id="f_base" type="number" step="any" value="${p.base == null ? 0 : p.base}"></div>
      <div class="field"><label>نص الوحدة</label><input id="f_unit" value="${esc(p.unit || '')}" placeholder="ج.م / علبة"></div>
      <div class="field"><label>نوع الوحدة (unit_kind)</label><input id="f_unitkind" value="${esc(p.unit_kind || '')}"></div>
      <div class="field"><label>لكل (per)</label><input id="f_per" type="number" step="any" value="${p.per == null ? 1 : p.per}"></div>
      <div class="field"><label>وحدة السعر</label><input id="f_priceunit" value="${esc(p.price_unit || '')}"></div>
      <div class="field"><label>نظام التسعير</label><input id="f_pmode" value="${esc(p.pricing_mode || 'legacy')}" list="pmodeList"><datalist id="pmodeList"><option value="legacy"><option value="tier"><option value="material"></datalist></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label>خيار 1 — عنوان</label><input id="f_o1lab" value="${esc(p.opt1_lab || '')}"></div>
      <div class="field"><label>خيار 1 — قيم (بفاصلة)</label><input id="f_o1" value="${esc(arrv(p.opt1))}"></div>
      <div class="field"><label>خيار 2 — عنوان</label><input id="f_o2lab" value="${esc(p.opt2_lab || '')}"></div>
      <div class="field"><label>خيار 2 — قيم (بفاصلة)</label><input id="f_o2" value="${esc(arrv(p.opt2))}"></div>
      <div class="field"><label>tiers (JSON)</label><input id="f_tiers" class="mono" value="${esc(jv(p.tiers))}"><small>مصفوفة شرائح سعرية</small></div>
      <div class="field"><label>qty_discounts (JSON)</label><input id="f_qdisc" class="mono" value="${esc(jv(p.qty_discounts))}"><small>خصومات كمية</small></div>
    </div>
  </div>

  <div class="sect"><h4>الطباعة والتصميم</h4>
    <div class="grid3">
      <div class="field"><label>نص المادة</label><input id="f_matlabel" value="${esc(p.material_label || '')}"></div>
      <div class="field"><label>حد الطباعة (print_min)</label><input id="f_printmin" type="number" value="${p.print_min == null ? '' : p.print_min}"></div>
      <div class="field"><label>أقصى تصميمات</label><input id="f_designsmax" type="number" value="${p.designs_max == null ? '' : p.designs_max}"></div>
      <div class="field"><label>رسم تصميم لوجو</label><input id="f_feelogo" type="number" step="any" value="${p.design_fee_logo == null ? 0 : p.design_fee_logo}"></div>
      <div class="field"><label>رسم تصميم لاي أوت</label><input id="f_feelayout" type="number" step="any" value="${p.design_fee_layout == null ? 0 : p.design_fee_layout}"></div>
      <div class="field"><label>تصميم إضافي</label><input id="f_feeextra" type="number" step="any" value="${p.design_extra_price == null ? 0 : p.design_extra_price}"></div>
      <div class="field"><label>تداخل الطباعة (overlap_min)</label><input id="f_overlapmin" type="number" step="any" value="${p.overlap_min == null ? '' : p.overlap_min}"></div>
      <div class="field"><label>print_grid (JSON)</label><input id="f_pgrid" class="mono" value="${esc(jv(p.print_grid))}"></div>
      <div class="field"><label>print_overlap_grid (JSON)</label><input id="f_pogrid" class="mono" value="${esc(jv(p.print_overlap_grid))}"></div>
    </div>
    <div style="display:flex;gap:20px;margin-top:10px;flex-wrap:wrap">
      <label class="chk"><input type="checkbox" id="f_printen" ${p.print_enabled ? 'checked' : ''}> طباعة مفعّلة</label>
      <label class="chk"><input type="checkbox" id="f_printreq" ${p.print_required ? 'checked' : ''}> الطباعة إلزامية</label>
      <label class="chk"><input type="checkbox" id="f_overlapen" ${p.overlap_enabled ? 'checked' : ''}> تداخل مفعّل</label>
    </div>
  </div>

  <div class="sect"><h4>الصور والفيديو</h4>
    <div id="imgList"></div>
    <div class="imgrow"><input id="imgNew" placeholder="اسم ملف الصورة في bucket product-images (مثال: p8.jpg)"><button class="btn sm" id="imgAdd">إضافة</button></div>
    <div class="imgrow"><input id="imgUpload" type="file" accept="image/*"><button class="btn sm" id="imgUpBtn">رفع صورة جديدة</button></div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label>رابط فيديو يوتيوب</label><input id="f_yt" value="${esc(p.youtube_url || '')}" dir="ltr"></div>
      <div class="field"><label>تعليق الفيديو</label><input id="f_ytcap" value="${esc(p.video_caption || '')}"></div>
    </div>
  </div>

  <div class="sect"><h4>مواد/مقاسات المنتج (product_materials)</h4>
    <div id="matList"></div>
    <button class="btn sm" id="matAdd">+ مادة</button>
  </div>

  <div class="sect" style="display:flex;gap:10px">
    <button class="btn primary" id="pSave">حفظ المنتج</button>
    <button class="btn" id="pCancel">إلغاء</button>
    ${id ? '<div class="sp" style="flex:1"></div><button class="btn danger" id="pDel">حذف المنتج</button>' : ''}
  </div>`;

  /* images */
  let imgs = Array.isArray(p.images) ? p.images.slice() : [];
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
    const name = (p.id || 'new') + '-' + Date.now() + '.' + (f.name.split('.').pop() || 'jpg');
    try {
      const r = await fetch(UPLOAD_BASE + 'product-images/' + encodeURIComponent(name), {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + S.sess.access_token, 'Content-Type': f.type || 'image/jpeg', 'x-upsert': 'true' },
        body: f
      });
      if (!r.ok) throw new Error((await r.text()).slice(0, 160));
      imgs.push(name); drawImgs(); toast('اترفعت — متنساش تحفظ', 'ok');
    } catch (e) { toast('الرفع فشل: ' + e.message, 'bad'); }
  };

  /* materials */
  function drawMats() {
    $('#matList').innerHTML = mats.length ? `<table><thead><tr><th>الاسم</th><th>أسعار (JSON)</th><th>أقل كمية</th><th>خطوة</th><th>طباعة</th><th>مفعّل</th><th></th></tr></thead><tbody>` +
      mats.map((mm, i) => `<tr>
        <td><input data-mi="${i}" data-k="name" value="${esc(mm.name || '')}" style="width:120px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="prices" class="mono" value="${esc(jv(mm.prices))}" style="width:230px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="min_qty" type="number" step="any" value="${mm.min_qty == null ? '' : mm.min_qty}" style="width:80px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="qty_step" type="number" step="any" value="${mm.qty_step == null ? '' : mm.qty_step}" style="width:70px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input data-mi="${i}" data-k="print_price" type="number" step="any" value="${mm.print_price == null ? '' : mm.print_price}" style="width:80px;padding:5px;border:1px solid var(--line);border-radius:6px"></td>
        <td><input type="checkbox" data-mi="${i}" data-k="active" ${mm.active === false ? '' : 'checked'}></td>
        <td><button class="btn sm danger" data-mdel="${i}">حذف</button></td></tr>`).join('') + '</tbody></table>'
      : '<div class="muted" style="margin-bottom:8px">مفيش مواد</div>';
    $('#matList').querySelectorAll('[data-mi]').forEach(inp => {
      inp.onchange = () => {
        const i = +inp.getAttribute('data-mi'), k = inp.getAttribute('data-k');
        let v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (['min_qty', 'qty_step', 'print_price'].indexOf(k) >= 0) v = v === '' ? null : Number(v);
        if (k === 'prices') { try { v = JSON.parse(v || '{}'); } catch (e) { toast('أسعار المادة لازم تكون JSON صحيح', 'bad'); return; } }
        mats[i][k] = v;
      };
    });
    $('#matList').querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { mats.splice(+b.getAttribute('data-mdel'), 1); drawMats(); });
  }
  drawMats();
  $('#matAdd').onclick = () => { mats.push({ product_id: p.id || null, name: '', prices: {}, min_qty: null, qty_step: null, active: true, sort: mats.length + 1 }); drawMats(); };

  /* save */
  const numOrNull = (v) => v === '' ? null : Number(v);
  const jsonOr = (sel, dflt) => { const v = $(sel).value.trim(); if (!v) return dflt; return JSON.parse(v); };
  const csv = (v) => v.split(/[،,]/).map(s => s.trim()).filter(Boolean);
  $('#pCancel').onclick = m.close;
  $('#pSave').onclick = async () => {
    const btn = $('#pSave'); btn.disabled = true;
    try {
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
        tiers: jsonOr('#f_tiers', []),
        qty_discounts: jsonOr('#f_qdisc', {}),
        material_label: $('#f_matlabel').value.trim() || null,
        print_min: numOrNull($('#f_printmin').value),
        designs_max: numOrNull($('#f_designsmax').value),
        design_fee_logo: numOrNull($('#f_feelogo').value) || 0,
        design_fee_layout: numOrNull($('#f_feelayout').value) || 0,
        design_extra_price: numOrNull($('#f_feeextra').value) || 0,
        overlap_min: numOrNull($('#f_overlapmin').value),
        print_grid: jsonOr('#f_pgrid', {}),
        print_overlap_grid: jsonOr('#f_pogrid', {}),
        print_enabled: $('#f_printen').checked,
        print_required: $('#f_printreq').checked,
        overlap_enabled: $('#f_overlapen').checked,
        images: imgs,
        youtube_url: $('#f_yt').value.trim() || null,
        video_caption: $('#f_ytcap').value.trim() || null
      };
      if (!body.name) throw new Error('اسم المنتج مطلوب');
      /* required columns: never send null where the table says NOT NULL */
      const REQ_NUM = { designs_max: 1, min_qty: 1, step: 1, per: 1, base: 0, sort: 0, design_fee_logo: 0, design_fee_layout: 0, design_extra_price: 0 };
      const REQ_TXT = { icon: 'box', pricing_mode: 'legacy', qty_unit: 'قطعة', unit: 'ج.م / قطعة', unit_kind: 'piece', price_unit: 'piece', description: '' };
      Object.keys(REQ_TXT).forEach(k => { if (body[k] == null || body[k] === '') body[k] = REQ_TXT[k]; });
      Object.keys(REQ_NUM).forEach(k => { if (body[k] == null) body[k] = REQ_NUM[k]; });
      Object.keys(body).forEach(k => { if (body[k] === null && ['tiers','qty_discounts','print_grid','print_overlap_grid','images','opt1','opt2'].indexOf(k) >= 0) body[k] = (k === 'tiers' || k === 'images' || k === 'opt1' || k === 'opt2') ? [] : {}; });
      let pid = id;
      if (id) {
        await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body, prefer: 'return=minimal' });
      } else {
        pid = ($('#f_id').value.trim() || ('p' + Date.now().toString(36)));
        body.id = pid;
        await api('/rest/v1/products', { method: 'POST', body: body, prefer: 'return=minimal' });
      }
      /* materials: upsert the rows we have, delete removed ones */
      if (mats.length || id) {
        const existing = id ? await api('/rest/v1/product_materials?select=id&product_id=eq.' + encodeURIComponent(pid)).catch(() => []) : [];
        const keep = mats.filter(x => x.id).map(x => x.id);
        for (const dead of (existing || []).filter(x => keep.indexOf(x.id) < 0)) {
          await api('/rest/v1/product_materials?id=eq.' + encodeURIComponent(dead.id), { method: 'DELETE', prefer: 'return=minimal' });
        }
        for (const mm of mats) {
          const row = Object.assign({}, mm, { product_id: pid });
          if (!row.id) delete row.id;
          if (row.id) await api('/rest/v1/product_materials?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body: row, prefer: 'return=minimal' });
          else await api('/rest/v1/product_materials', { method: 'POST', body: row, prefer: 'return=minimal' });
        }
      }
      m.close(); toast('اتحفظ', 'ok'); route();
    } catch (e) { toast('الحفظ فشل: ' + e.message, 'bad'); }
    finally { btn.disabled = false; }
  };
  if (id) $('#pDel').onclick = () => confirmBox('حذف المنتج نهائيًا؟', async () => {
    try {
      await api('/rest/v1/product_materials?product_id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
      await api('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
      m.close(); toast('اتحذف', 'ok'); route();
    } catch (e) { toast('الحذف فشل: ' + e.message, 'bad'); }
  }, 'حذف');
}
