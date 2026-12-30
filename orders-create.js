/* ShowMasr admin panel — create order (sm_admin_order_create) */
VIEWS.orders.create = true;

async function orderCreate() {
  const m = modal({ title: 'طلب جديد', wide: true, footer: false });
  m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
  let custs = [], prods = [], picked = null, lines = [];
  try {
    try { custs = await rpc('admin_list_customers') || []; } catch (e) { custs = []; }
    prods = await api('/rest/v1/products?select=id,name,cat,qty_unit,min_qty,print_min,print_mode,per,step,base,images,tiers&active=eq.true&order=name.asc&limit=500') || [];
  } catch (e) { showErr(m.body, e); return; }

  m.body.innerHTML = `
  <div class="sect"><h4>العميل</h4>
    <div class="field"><input id="oc_search" placeholder="اكتب اسم العميل أو الإيميل أو الموبايل…"><small>العميل لازم يكون عنده عنوان مسجّل وإلا الطلب هيترفض.</small></div>
    <div id="oc_list" style="margin-top:8px;max-height:150px;overflow:auto"></div>
  </div>
  <div class="sect"><h4>البنود</h4>
    <div class="field" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <input id="op_search" placeholder="ابحث باسم المنتج أو الكود…" style="flex:1;min-width:220px">
      <select id="op_cat" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px">
        <option value="">كل الأقسام</option>
        ${Array.from(new Set(prods.map(x => x.cat).filter(Boolean))).map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
      </select>
    </div>
    <div class="muted" id="op_hint" style="font-size:12px;margin-top:6px"></div>
    <div id="op_list" style="margin-top:8px;max-height:150px;overflow:auto"></div>
    <div id="oc_lines" style="margin-top:10px"></div>
  </div>
  <div style="display:flex;gap:10px;align-items:center;margin-top:12px">
    <button class="btn primary" id="oc_save">إنشاء الطلب</button>
    <div class="sp" style="flex:1"></div>
    <b id="oc_total">0 ج.م</b>
    <button class="btn" id="oc_cancel">إلغاء</button>
  </div>
  <div class="err-box hide" id="oc_err" style="margin:12px 0 0"></div>`;

  const custName2 = (c) => c.name || c.email || c.phone || c.id;

  /* 2026-12-30 (قاعدة محمود ١٠:١٧م، نفس الموقع والتطبيق): الشريحة اختيار مش عتبة —
     كل شريحة خطوتها = كميتها وسعرها إجمالي لخطوتها. السعر = (الكمية ÷ خطوة الشريحة) × سعر الشريحة،
     والشريحة المناسبة = أكبر شريحة بتقسم الكمية بالظبط. مفيش تفكيك على أكتر من شريحة. */
  const ocTiers = (list) => {
    if (!Array.isArray(list)) return [];
    return list.map(x => {
      if (!x || typeof x !== 'object') return null;
      const q = Number(x.q != null ? x.q : (x.min_qty != null ? x.min_qty : (x.qty != null ? x.qty : x.min)));
      const t = Number(x.t != null ? x.t : (x.price != null ? x.price : x.unit_price));
      return (q > 0 && t > 0) ? { q: q, t: t } : null;
    }).filter(Boolean).sort((a, b) => a.q - b.q);
  };
  const ocTierFor = (qty, tiers) => {
    const q = Math.round(Number(qty) || 0);
    const list = ocTiers(tiers);
    let best = null;
    if (q <= 0) return null;
    for (const t of list) { if (q >= t.q && q % t.q === 0) best = t; }
    return best;
  };
  const ocRound = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const ocLineTotal = (l) => {
    const q = Number(l.qty) || 0, per = Number(l.per) > 0 ? Number(l.per) : 1;
    if (l.tier_q > 0 && l.tier_t > 0 && q > 0) return ocRound(q / l.tier_q * l.tier_t);
    return ocRound(q * (Number(l.unit_price) || 0) / per);
  };
  const ocApplyTier = (l) => {
    if (l.manual) { l.tier_q = 0; l.tier_t = 0; return; }
    const t = ocTierFor(l.qty, l.tiers);
    l.tier_q = t ? t.q : 0; l.tier_t = t ? t.t : 0;
  };
  function drawCusts(q) {
    const list = custs.filter(c => !q || [c.name, c.email, c.phone, c.id].some(v => v && String(v).toLowerCase().includes(q.toLowerCase()))).slice(0, 20);
    $('#oc_list').innerHTML = list.length ? list.map(c => `<button class="btn sm" data-c="${esc(c.id || c.user_id)}" style="margin:0 0 6px 6px">${esc(custName2(c))}${c.phone ? ' · ' + esc(c.phone) : ''}</button>`).join('') : '<div class="muted">مفيش نتائج</div>';
    $('#oc_list').querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      picked = custs.find(c => String(c.id || c.user_id) === b.getAttribute('data-c'));
      $('#oc_list').innerHTML = `<div class="tag" style="font-size:13px">العميل: ${esc(custName2(picked))} — ${esc(picked.id || picked.user_id)}</div>`;
    });
  }
  function drawProds(q) {
    const cat = $('#op_cat') ? $('#op_cat').value : '';
    const all = prods.filter(p => (!cat || p.cat === cat) && (!q || (p.name || '').includes(q) || String(p.id).toLowerCase().includes(q.toLowerCase())));
    const list = all.slice(0, 20);
    if ($('#op_hint')) $('#op_hint').textContent = (q || cat)
      ? (all.length + ' منتج مطابق' + (all.length > list.length ? ' — ظاهر أول ٢٠، ضيّق البحث' : ''))
      : ('ظاهر أول ٢٠ من ' + prods.length + ' منتج — اكتب في البحث أو اختار قسم');
    $('#op_list').innerHTML = list.length ? list.map(p => `<button class="btn sm" data-p="${esc(p.id)}" style="margin:0 0 6px 6px">${esc(p.name)} · ${money(p.base)} ${esc(typeof priceUnitLabel === 'function' ? priceUnitLabel(p) : '')}${p.print_mode === 'print_only' ? ' · طباعة بس' : (p.print_mode === 'plain_and_print' ? ' · سادة أو مطبوع' : '')}</button>`).join('') : '<div class="muted">مفيش نتائج</div>';
    $('#op_list').querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      const p = prods.find(x => x.id === b.getAttribute('data-p'));
      const eff = p.print_mode === 'print_only' ? Math.max(Number(p.min_qty) || 0, Number(p.print_min) || 0) : (Number(p.min_qty) || 0);
      const ln = { product_id: p.id, product_name: p.name, qty: eff || 1, qty_unit: p.qty_unit || 'قطعة', size: null, material_id: null, material_name: null, unit_price: Number(p.base) || 0, per: Number(p.per) || 1, line_total: 0, tiers: p.tiers || [], tier_q: 0, tier_t: 0, manual: false };
      ocApplyTier(ln);
      lines.push(ln);
      recalc(); drawLines();
    });
  }
  function recalc() { lines.forEach(l => l.line_total = ocLineTotal(l)); $('#oc_total').textContent = money(lines.reduce((s, l) => s + l.line_total, 0)) + ' ج.م'; }
  function drawLines() {
    $('#oc_lines').innerHTML = lines.length ? `<table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th></th></tr></thead><tbody>` +
      lines.map((l, i) => `<tr><td>${esc(l.product_name)}</td>
        <td><input data-q="${i}" type="number" step="any" value="${l.qty}" style="width:90px;padding:5px;border:1px solid var(--line);border-radius:6px"> <span class="muted">${esc(l.qty_unit)}</span></td>
        <td><input data-u="${i}" type="number" step="any" value="${l.unit_price}" style="width:100px;padding:5px;border:1px solid var(--line);border-radius:6px">${(Number(l.per) || 1) > 1 ? `<div class="muted" style="font-size:11px">لكل ${l.per} ${esc(l.qty_unit || '')}</div>` : ''}${l.tier_q > 0 ? `<div class="muted" style="font-size:11px">شريحة ${money(l.tier_q)} → ${money(l.tier_t)} ج.م</div>` : ''}${l.manual ? '<div class="muted" style="font-size:11px">سعر يدوي</div>' : ''}</td>
        <td class="num">${money(l.line_total)}</td>
        <td><button class="btn sm danger" data-x="${i}">حذف</button></td></tr>`).join('') + '</tbody></table>'
      : '<div class="muted">ضيف بنود من فوق</div>';
    $('#oc_lines').querySelectorAll('[data-q]').forEach(inp => inp.onchange = () => {
      const l = lines[+inp.getAttribute('data-q')];
      l.qty = Number(inp.value) || 0;
      ocApplyTier(l);   /* كمية جديدة = شريحة جديدة (إلا لو السعر مكتوب بإيد الموظف) */
      recalc(); drawLines();
    });
    $('#oc_lines').querySelectorAll('[data-u]').forEach(inp => inp.onchange = () => {
      const l = lines[+inp.getAttribute('data-u')];
      l.unit_price = Number(inp.value) || 0;
      l.manual = true; l.tier_q = 0; l.tier_t = 0;   /* الموظف كتب السعر بنفسه — بنحترمه */
      recalc(); drawLines();
    });
    $('#oc_lines').querySelectorAll('[data-x]').forEach(b => b.onclick = () => { lines.splice(+b.getAttribute('data-x'), 1); recalc(); drawLines(); });
  }
  $('#oc_search').oninput = () => drawCusts($('#oc_search').value.trim());
  $('#op_search').oninput = () => drawProds($('#op_search').value.trim());
  if ($('#op_cat')) $('#op_cat').onchange = () => drawProds($('#op_search').value.trim());
  $('#oc_cancel').onclick = m.close;
  $('#oc_save').onclick = async () => {
    const err = $('#oc_err'); err.classList.add('hide');
    const fail = (msg) => { err.textContent = msg; err.classList.remove('hide'); };
    if (!picked) return fail('اختار العميل الأول.');
    if (!lines.length) return fail('ضيف بند واحد على الأقل.');
    const btn = $('#oc_save'); btn.disabled = true;
    try {
      const id = await rpc('sm_admin_order_create', { p_user: picked.id || picked.user_id, p_items: lines });
      toast('اتعمل الطلب: ' + (typeof id === 'string' ? id : JSON.stringify(id)), 'ok');
      m.close(); route();
    } catch (e) {
      const map = { EMPTY_ITEMS: 'مفيش بنود.', USER_NOT_FOUND: 'العميل مش موجود.', NOT_STAFF: 'الحساب مش موظف.', NO_PERM_orders_update: 'مفيش صلاحية إنشاء طلبات.' };
      fail('فشل إنشاء الطلب: ' + (map[e.message] || e.message));
    } finally { btn.disabled = false; }
  };
  drawCusts(''); drawProds(''); drawLines(); recalc();
}
