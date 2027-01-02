/* ShowMasr admin panel — orders, support, reports */
const STATUS = { sent: 'جديد', confirmed: 'تأكيد سعر', progress: 'تحت التنفيذ', ready: 'جاهز', shipping: 'قيد الشحن', shipped: 'تم الشحن', done: 'تم التسليم', canceled: 'ملغي' };
const stPill = (s) => `<span class="pill ${s === 'done' ? 'ok' : s === 'canceled' ? 'bad' : (s === 'ready' || s === 'shipping' || s === 'shipped') ? 'info' : s === 'progress' ? 'warn' : ''}">${esc(STATUS[s] || s || '')}</span>`;

let CUST = { byId: {}, ok: false };
async function loadCustomers() {
  if (CUST.ok) return;
  try {
    const rows = await rpc('admin_list_customers');
    (rows || []).forEach(r => { CUST.byId[r.id || r.user_id] = r; });
    CUST.ok = true;
  } catch (e) { CUST.ok = false; }
}
/* اسم العميل: بنجرّب الاسم بعدين الإيميل — وعمرنا ما بنعرض الـUUID في الواجهة.
   لو مفيش اسم خالص بنرجع فاضي، واللي بيرسم بيحط بديل مقروء. */
const custName = (uid) => {
  if (!uid) return '';
  const c = CUST.byId[uid];
  if (!c) return '';
  return c.name || c.full_name || c.display_name || c.email || '';
};
/* اسم يظهر للعميل على الطلب: orders.customer_name الأول (مصدر الحقيقة وقت الطلب)،
   وبعده اسم البروفايل بالـuser_id، وأخيرًا بديل مقروء. */
const custLabel = (o) => (o && (o.customer_name || custName(o.user_id))) || '';
/* أسماء ناقصة للطلبات اللي معهاش customer_name — طلب واحد للصفحة كلها */
async function fillMissingNames(rows) {
  try {
    const ids = Array.from(new Set((rows || []).filter(o => o && o.user_id && !o.customer_name).map(o => o.user_id)));
    if (!ids.length) return;
    const pr = await api('/rest/v1/profiles?select=id,name&id=in.(' + ids.map(encodeURIComponent).join(',') + ')');
    (pr || []).forEach(p => { if (p && p.id && p.name) CUST.byId[p.id] = Object.assign({}, CUST.byId[p.id] || {}, { name: p.name }); });
  } catch (e) {}
}

/* ---------- orders ---------- */
/* تفاصيل البند اللي العميل كتبها وبتضيع من الشاشة: ملاحظته، لون الطباعة، الوجهين، والملف.
   الأعمدة الحقيقية في order_items: notes / print_color_names / print_faces / file_name / file_path / files */
/* 2027-01-02: أكواد داخلية (print_only / plain_only / plain_and_print) ممنوع تظهر في تفاصيل الطلب
   كأنها كلام العميل — بتتحول لعربي مفهوم وقت العرض، والبيانات نفسها مش بتتغير. */
const CODE_AR = { print_only: 'مطبوع', printed_only: 'مطبوع', plain_only: 'سادة', plain_and_print: 'سادة أو مطبوع' };
function noteText(v) {
  let s = String(v == null ? '' : v).trim();
  if (!s) return '';
  /* الكود لوحده (اسم نوع الطباعة) → كلمة عربية مفهومة */
  if (CODE_AR[s.toLowerCase()] !== undefined) return CODE_AR[s.toLowerCase()];
  s = s.replace(/^\s*طباعة\s*:\s*(print_only|printed_only|plain_only|plain_and_print)\s*$/i,
    (_m, c) => 'طباعة: ' + (CODE_AR[String(c).toLowerCase()] || ''));
  s = s.replace(/\b(print_only|printed_only|plain_only|plain_and_print)\b/gi, m => CODE_AR[String(m).toLowerCase()] || m);
  return s.replace(/\s{2,}/g, ' ').trim();
}
function itemExtras(it, urls){
  var out = '';
  try{
    var cn = it.print_color_names;
    if (Array.isArray(cn)) cn = cn.filter(Boolean).join(' · ');
    if (cn) out += ' <span class="muted">· لون: ' + esc(String(cn)) + '</span>';
    if (Number(it.print_faces) === 2) out += ' <span class="muted">· وجهين</span>';
    var note = noteText(it.notes);
    if (note) out += '<div style="margin-top:5px;font-size:12px;line-height:1.7;background:#fff8ec;border:1px solid #f3dcb3;border-radius:8px;padding:6px 8px"><b>ملاحظة العميل:</b> ' + esc(String(note)) + '</div>';
    var f0 = (Array.isArray(it.files) && it.files[0]) ? it.files[0] : null;
    var fn = it.file_name || (f0 && (f0.name || f0.file_name)) || null;
    var fp = it.file_path || (f0 && (f0.path || f0.url)) || null;
    if (fn || fp) {
      /* ملف العميل في bucket خاص — اللينك الموقّع (٧ أيام) بيتحسب قبل الرسم، ولو مش جاهز بنقولها صريح */
      var u = '';
      if (fp && /^https?:/i.test(String(fp))) u = String(fp);
      else if (fp && urls && urls[String(fp).replace(/^\/+/, '')]) u = urls[String(fp).replace(/^\/+/, '')];
      if (u) out += '<div style="margin-top:6px"><a class="btn sm" href="' + esc(u) + '" target="_blank" rel="noopener">افتح ملف العميل' + (fn ? ': ' + esc(String(fn)) : '') + '</a></div>';
      else out += '<div class="muted" style="margin-top:5px;font-size:11.5px">ملف مرفق: ' + esc(String(fn || fp)) + ' — الرابط مش جاهز، حدّث الطلب</div>';
    }
  }catch(e){}
  return out;
}

/* حالة التصميم على البند: القيمة المسجّلة على الطلب، ولو مش مسجّلة وفيه ملف مرفق
   بنقول إن التصميم مع العميل من الملف — بدل «لسه ما اتحددش» اللي كانت بتطلع غلط. */
function designCell(it) {
  var ds = String(it.design_service || it.design_choice || '').trim();
  var map = { ready: 'جاهز عندي', design: 'تصميم من شومصر', logo: 'تصميم لوجو' };
  var f0 = (Array.isArray(it.files) && it.files[0]) ? it.files[0] : null;
  var hasFile = !!(it.file_name || it.file_path || (f0 && (f0.name || f0.path)));
  var label = map[ds] || '';
  if (!label && hasFile) label = 'جاهز عندي (فيه ملف)';
  if (!label) label = '—';
  var fee = Number(it.design_fee) || 0;
  return esc(label) + (fee ? '<div class="muted" style="font-size:11px">' + money(fee) + '</div>' : '');
}

/* ملفات العملاء في bucket «order-files» الخاص: لينك موقّع صالح ٧ أيام بيفتح في تاب جديد.
   المسار المخزّن على البند مش لينك، فمن غيره الإدارة مش قادرة تفتح التصميم. */
async function signOrderFiles(items) {
  const out = {};
  const paths = [];
  (items || []).forEach(function (it) {
    var f0 = (Array.isArray(it.files) && it.files[0]) ? it.files[0] : null;
    var fp = it.file_path || (f0 && (f0.path || f0.url)) || null;
    if (!fp || /^https?:/i.test(String(fp))) return;
    var p = String(fp).replace(/^\/+/, '');
    if (p && paths.indexOf(p) < 0) paths.push(p);
  });
  for (var i = 0; i < paths.length; i++) {
    var p = paths[i];
    try {
      var j = await api('/storage/v1/object/sign/order-files/' + p.split('/').map(encodeURIComponent).join('/'), { method: 'POST', body: { expiresIn: 604800 } });
      var tok = j && (j.signedURL || j.signedUrl);
      if (tok) out[p] = SB + '/storage/v1/object/sign/order-files/' + p.split('/').map(encodeURIComponent).join('/') + '?token=' + encodeURIComponent(String(tok).split('token=')[1] || tok);
    } catch (e) { /* ملف مش موجود أو صلاحية — البند هيقول إن الرابط مش جاهز */ }
  }
  return out;
}

VIEWS.orders = {
  title: 'الطلبات',
  async render(el) {
    /* قايمة العملاء بتتاخد في الخلفية — الأولوية إن الطلبات تظهر فورًا */
    let status = S.query.status || '', q = S.query.q || '', page = 0, per = 25, showTest = false;
    el.innerHTML = `<div class="panel">
      <div class="bar"><b>الطلبات</b>
        <select id="ostatus" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px">
          <option value="">كل الحالات</option>${Object.keys(STATUS).map(k => `<option value="${k}" ${k === status ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}
        </select>
        <input id="oq" placeholder="رقم الطلب" value="${esc(q)}" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;min-width:160px">
        <label class="muted" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer"><input type="checkbox" id="otest"> طلبات الاختبار</label>
        <div class="sp"></div>
        <button class="btn" id="oreload" title="تحديث الطلبات">تحديث</button>
        <button class="btn" id="onew" title="إنشاء طلب من اللوحة">+ طلب جديد</button>
      </div><div id="camps" style="margin:0 0 10px;display:flex;flex-wrap:wrap;gap:4px"></div><div id="olist"></div></div>`;
    const box = $('#olist');
    /* 1.12.230: ريل تايم — طلب جديد يعيد تحميل القايمة من غير تحديث يدوي */
    window.__ordersLive = () => {
      if (S.page !== 'orders') return;
      clearTimeout(window.__ordLiveT);
      window.__ordLiveT = setTimeout(() => { try { load(); } catch (e) { } }, 400);
    };
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      const f = ['select=id,user_id,customer_name,status,item_count,subtotal,shipping_method,shipping_amount,est_price,quote_needed,created_at,delivered_at,notes,src_campaign'];
      if (status) f.push('status=eq.' + status);
      if (q) f.push('id=ilike.*' + encodeURIComponent(q) + '*');
      /* طلبات الاختبار (is_test=true) متستثناة من العرض الافتراضي والعدّاد — بتظهر بس لو حد علّم على الخانة */
      if (!showTest) f.push('is_test=not.is.true');
      f.push('order=created_at.desc', 'limit=' + per, 'offset=' + page * per);
      try {
        /* محاولة تانية لو رجع صفر وفيه إجمالي — الشبكة بترجع فاضي أحيانًا والطلبات موجودة */
        let r = null, lastErr = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try { r = await api('/rest/v1/orders?' + f.join('&'), { count: true }); lastErr = null; } catch (e) { lastErr = e; r = null; }
          if (r && (r.rows.length || !r.total)) break;
          await new Promise(res => setTimeout(res, 500));
        }
        if (lastErr && !r) throw lastErr;
        await fillMissingNames(r.rows);
        box.innerHTML = r.rows.length ? `<table><thead><tr><th>الطلب</th><th>العميل</th><th>الحالة</th><th>عدد البنود</th><th>الإجمالي</th><th>الشحن</th><th>تاريخ</th><th></th></tr></thead><tbody>` +
          r.rows.map(o => `<tr>
            <td><b class="mono">${esc(o.id)}</b>${o.quote_needed ? ' <span class="pill warn">تسعير</span>' : ''}${(o.notes && String(o.notes).trim()) ? ' <span class="pill" title="' + esc(String(o.notes)) + '">ملاحظة</span>' : ''}${o.src_campaign ? ' <span class="pill info" title="حملة">' + esc(o.src_campaign) + '</span>' : ''}</td>
            <td>${o.user_id ? (esc(custLabel(o)) || '<span class="muted">عميل مسجل</span>') : '<span class="pill info">زائر</span>' + (o.customer_name ? ' <span class="muted">' + esc(o.customer_name) + '</span>' : '')}</td><td>${stPill(o.status)}</td><td class="num">${o.item_count == null ? '' : o.item_count}</td>
            <td class="num">${money((o.subtotal != null && o.subtotal !== '') ? o.subtotal : (o.est_price != null ? o.est_price : 0))}</td><td class="num">${money(o.shipping_amount)}</td><td class="nowrap">${dt(o.created_at)}</td>
            <td class="row-actions"><button class="btn sm" data-o="${esc(o.id)}">فتح</button>${o.user_id ? ` <button class="btn sm" data-msg="${esc(o.user_id)}" data-nm="${esc(custLabel(o) || '')}" title="ابعت رسالة دعم توصل للعميل في التطبيق">كلّم العميل</button>` : ''}</td></tr>`).join('') + '</tbody></table>' +
          `<div class="pager"><span>${r.total} طلب · صفحة ${page + 1}</span><div class="sp"></div>
            <button class="btn sm" id="oprev" ${page === 0 ? 'disabled' : ''}>السابق</button>
            <button class="btn sm" id="onext" ${(page + 1) * per >= r.total ? 'disabled' : ''}>التالي</button></div>`
          : (r.total ? '<div class="empty">مفيش طلبات في الصفحة دي — دوس «تحديث».</div>'
                     : '<div class="empty">مفيش طلبات — قاعدة الطلبات لسه فاضية (ده طبيعي لو مفيش طلبات حقيقية).</div>');
        if ($('#oprev')) $('#oprev').onclick = () => { page--; load(); };
        if ($('#onext')) $('#onext').onclick = () => { page++; load(); };
        box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => orderOpen(b.getAttribute('data-o')));
        box.querySelectorAll('[data-msg]').forEach(b => b.onclick = () => messageCustomer(b.getAttribute('data-msg'), b.getAttribute('data-nm')));
      } catch (e) { showErr(box, e); }
    }
    $('#ostatus').onchange = () => { status = $('#ostatus').value; page = 0; load(); };
    $('#oq').oninput = () => { clearTimeout(window.__oqT); window.__oqT = setTimeout(() => { q = $('#oq').value.trim(); page = 0; load(); }, 350); };
    $('#otest').onchange = () => { showTest = $('#otest').checked; page = 0; load(); };
    $('#onew').onclick = () => orderCreate();
    /* إشعار طلب بيفتح الطلب نفسه على طول */
    if (S.query && S.query.open) { try { orderOpen(S.query.open); } catch (e) { } }
    /* عدّاد الحملات: كل حملة بعدد عملائها وطلباتها (من admin_src_stats) */
    async function loadCamps(){
      try{
        const rows = await rpc('admin_src_stats') || [];
        const el = document.getElementById('camps'); if(!el) return;
        el.innerHTML = rows.length ? rows.map(c => `<span class="pill" style="margin-inline-end:6px">${esc(c.campaign)} · ${c.customers} عميل · ${c.orders} طلب · ${c.visits||0} زيارة</span>`).join('') : '<span class="muted" style="font-size:12px">مفيش حملات مسجلة بعد</span>';
      }catch(e){}
    }
    $('#oreload').onclick = () => { load(); loadCamps(); };
    load();
    loadCamps();
    /* أسماء العملاء تتحمّل في الخلفية، وأول ما توصل نعيد رسم الجدول بالأسماء */
    if (!CUST.ok) loadCustomers().then(() => { if (box.querySelector('table')) load(); });
  }
};

async function orderOpen(id) {
  const m = modal({ title: 'طلب ' + id, wide: true, footer: false });
  m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
  try {
    /* التلاتة مع بعض بدل أربع لفّات ورا بعض — الدرج كان بيفضل «جاري التحميل…» */
    const [orows, crows, irows] = await Promise.all([
      api('/rest/v1/orders?select=*&id=eq.' + encodeURIComponent(id)),
      rpc('admin_order_contact', { p_order: id }).then(r => (r && r.ok ? [{ phone: r.phone, address: r.address }] : [])).catch(() => []),
      api('/rest/v1/order_items?select=*&order_id=eq.' + encodeURIComponent(id) + '&order=position.asc').catch(() => [])
    ]);
    const o = (orows && orows[0]) || null;
    if (!o) throw new Error('الطلب مش موجود');
    /* لو الطلب مش حاطط اسم العميل، بنجيب اسم البروفايل بالـuser_id — من غير ما نعرض الـUUID */
    if (!o.customer_name) await fillMissingNames([o]);
    /* 1.12.231: صورة العميل جنب اسمه في تفاصيل الطلب */
    const _avk = o.user_id ? await custAvatarKey(o.user_id) : null;
    const contact = (crows && crows[0]) || null;
    let items = irows || [];
    if (!items.length) { try { items = await api('/rest/v1/order_items?select=*&order_id=eq.' + encodeURIComponent(id) + '&order=position.asc'); } catch (e) { items = []; } }
    /* نوع الطلب لكل منتج في البنود — بنجيبها مرة واحدة */
    let pmodes = {};
    try {
      const pids = Array.from(new Set(items.map(x => x.product_id).filter(Boolean)));
      if (pids.length) {
        const pr = await api('/rest/v1/products?select=id,print_mode,print_min,min_qty,per,unit,qty_unit&id=in.(' + pids.map(encodeURIComponent).join(',') + ')');
        (pr || []).forEach(x => { pmodes[x.id] = x; });
      }
    } catch (e) { pmodes = {}; }
    const c = CUST.byId[o.user_id];
    /* سعر الوحدة: الطلبات الجاية من الموقع بتحط السعر في tier_price وline_total وسايبة unit_price فاضي،
       فبنقع على tier_price وبعدها نقسم line_total على الكمية بدل ما نعرض صفر غلط. */
    const unitOf = (it) => {
      if (it.unit_price != null && it.unit_price !== '') return Number(it.unit_price);
      /* طلبات الموقع بتحط إجمالي البند في tier_price، فسعر الوحدة = الإجمالي ÷ الكمية */
      const q = Number(it.qty) || 0, lt = Number(it.line_total);
      if (q && lt != null && lt !== '' && isFinite(Number(lt))) return Number(lt) / q;
      if (it.tier_price != null && it.tier_price !== '') return Number(it.tier_price);
      return null;
    };
    const itemsSum = items.reduce((s, it) => s + (Number(it.line_total) || 0), 0);
    /* لو إجمالي الطلب فاضي أو صفر والبنود ليها قيمة، بنعرض مجموع البنود بدل الصفر */
    const subtotalShown = (o.subtotal != null && o.subtotal !== '' && !(Number(o.subtotal) === 0 && itemsSum > 0)) ? o.subtotal : (itemsSum || o.subtotal || 0);
    const grandTotal = (Number(subtotalShown) || 0) + (Number(o.print_total) || 0) + (Number(o.design_total) || 0) + (Number(o.shipping_amount) || 0);
    /* بيانات التواصل جاية من لقطة وقت الطلب (sm_order_contact)؛ لو مفيش صف بنقول ليه بدل ما نخفي البلوك في صمت. */
    /* مين يشوف بيانات التواصل: اللي عنده orders_view (نفس شرط الـRPC) أو customers_contact.
       البيانات نفسها جاية من admin_order_contact — الجدول مقفول بـRLS ومفيش قراءة مباشرة. */
    const canSeeContact = can('orders_view') || can('customers_contact');
    const contactBlock = contact
      ? `<div class="panel" style="margin-bottom:14px"><div class="bar"><b>بيانات التواصل</b></div><div style="padding:12px 14px">${esc(contact.phone || 'مفيش موبايل')} · ${esc(contact.address || 'مفيش عنوان')}</div></div>`
      : `<div class="panel" style="margin-bottom:14px"><div class="bar"><b>بيانات التواصل</b></div><div style="padding:12px 14px" class="muted">${canSeeContact ? 'مفيش بيانات تواصل مسجلة على الطلب — راجع ملف العميل' : 'محتاج صلاحية عرض الطلبات عشان تشوف الموبايل والعنوان'}</div></div>`;
    /* واتساب للعميل: نفس نص الطلب المعتمد (v1) من ordertext.js — مصدر واحد مع الموقع، مش نسخة تانية */
    const waText = (function(){
      try{
        if(window.SM_ORDER_TEXT_FROM_ORDER) return window.SM_ORDER_TEXT_FROM_ORDER(o, items, contact);
      }catch(e){}
      const L=['طلب شومصر رقم '+(o.id||'')];
      (o.order_items||items||[]).forEach(function(it,i){ L.push((i+1)+') '+(it.product_name||'')+' — '+(it.qty!=null?it.qty:'')+' '+(it.qty_unit||'')); });
      if(o.subtotal!=null) L.push('الإجمالي: '+money(o.subtotal)+' ج.م');
      return L.join('\n');
    })();
    const waPhone = can('customers_contact') ? String((o && o.customer_phone) || (contact && contact.phone) || '').replace(/\D/g, '') : '';
    const waHref = waPhone ? ('https://wa.me/' + (waPhone.indexOf('0') === 0 ? '2' + waPhone : waPhone) + '?text=' + encodeURIComponent(waText)) : '';
    const waBlock = `<div class="panel" style="margin-bottom:14px"><div class="bar"><b>واتساب العميل</b></div><div style="padding:12px 14px">
      ${waHref ? `<a class="btn primary" href="${waHref}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block">ابعت الطلب على واتساب (${esc(waPhone)})</a>`
               : `<span class="muted">مفيش رقم واتساب على الطلب ده — ${can('customers_contact') ? 'راجع ملف العميل' : 'محتاج صلاحية بيانات تواصل العملاء'}</span>`}
      <button type="button" class="btn" id="waCopy" style="margin-inline-start:8px">انسخ نص الطلب</button>
      <div class="muted" id="waCopyMsg" style="margin-top:8px;font-size:12px"></div></div></div>`;
    const FILEURL = await signOrderFiles(items);
    m.body.innerHTML = `
      <div class="grid3" style="margin-bottom:14px">
        <div class="field"><label>العميل</label><div>${(() => { const nm = custLabel(o) || (o.user_id ? 'عميل مسجل' : 'بدون اسم'); return o.user_id ? `<span style="display:inline-flex;align-items:center;gap:8px">${avCircle(_avk, nm)}<b>${esc(nm)}</b></span>` : '<b><span class="pill info">زائر</span> ' + esc(nm) + '</b>'; })()}</div></div>
        <div class="field"><label>تاريخ الطلب</label><div>${dt(o.created_at)}</div></div>
        <div class="field"><label>الحالة</label><div id="curStatus">${stPill(o.status)}</div></div>
        <div class="field"><label>المصدر</label><div id="srcLine" style="font-size:12.5px;line-height:1.8">${esc(o.src_line || ('حملة: ' + (o.src_campaign || 'مباشر')))}</div></div>
      </div>
      ${contactBlock}${waBlock}
      <div class="panel" style="margin-bottom:14px"><div class="bar"><b>البنود (${items.length})</b></div>
        ${items.length ? `<table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>طباعة</th><th>تصميم</th><th>تعديل</th></tr></thead><tbody>` +
          items.map(it => `<tr><td>${esc(it.product_name || it.product_id || '')}${it.material_name ? ' <span class="muted">/ ' + esc(it.material_name) + '</span>' : ''}${it.size ? ' <span class="muted">· ' + esc(it.size) + '</span>' : ''}${noteText(it.print_option_name) ? ' <span class="muted">· طباعة: ' + esc(noteText(it.print_option_name)) + '</span>' : ''}${itemExtras(it, FILEURL)}${it.cancelled_at ? ' <span class="pill bad">ملغي</span>' : ''}</td>
            <td class="num">${money(it.qty)} ${esc(it.qty_unit || '')}</td><td class="num">${unitOf(it) == null ? '—' : money(unitOf(it))}${(pmodes[it.product_id] && Number(pmodes[it.product_id].per) > 1) ? `<div class="muted" style="font-size:11px">لكل ${pmodes[it.product_id].per} ${esc(pmodes[it.product_id].qty_unit || '')}</div>` : ''}</td><td class="num">${money(it.line_total)}</td>
            <td class="num">${money(it.print_price)}</td><td class="num">${designCell(it)}</td>
            <td class="row-actions" style="white-space:nowrap"><input type="number" step="any" value="${it.qty}" data-qq="${esc(it.id)}" style="width:74px;padding:4px 6px;border:1px solid var(--line);border-radius:6px"><button class="btn sm" data-qs="${esc(it.id)}">حفظ</button><button class="btn sm" data-qd="${esc(it.id)}">حذف</button></td></tr>`).join('') + '</tbody></table>'
          : '<div class="empty">مفيش بنود</div>'}
        <div style="padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line)">
          <select id="addProd" style="min-width:240px"><option value="">اختار منتج تضيفه…</option></select>
          <input id="addQty" type="number" step="any" placeholder="الكمية" style="width:110px;padding:7px 9px;border:1px solid var(--line);border-radius:8px">
          <button class="btn sm primary" id="addItem">أضف للطلب</button>
        </div>
      </div>
      <div class="grid3" style="margin-bottom:14px">
        <div class="card"><div class="k">البنود</div><div class="v">${money(subtotalShown)}</div></div>
        <div class="card"><div class="k">طباعة + تصميم</div><div class="v">${money((o.print_total || 0) + (o.design_total || 0))}</div></div>
        <div class="card"><div class="k">الشحن (${esc(o.shipping_method || '—')})</div><div class="v">${money(o.shipping_amount)}</div></div>
      </div>
      <div class="card" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between"><div class="k">الإجمالي (مع الشحن)</div><div class="v">${money(grandTotal)}</div></div>
      <div class="sect"><h4>الفاتورة والشحن</h4>
        <div class="grid3">
          <div class="field"><label>طريقة الاستلام</label><select id="smMethod">
            <option value=""${!o.shipping_method ? ' selected' : ''}>لسه مش متحدد</option>
            <option value="pickup"${o.shipping_method === 'pickup' ? ' selected' : ''}>استلام من المكتب</option>
            <option value="carrier"${o.shipping_method === 'carrier' ? ' selected' : ''}>شركة شحن</option>
            <option value="transport"${o.shipping_method === 'transport' ? ' selected' : ''}>نقل</option>
          </select></div>
          <div class="field"><label>مبلغ الشحن</label><input id="smShip" type="number" step="any" value="${o.shipping_amount == null ? '' : o.shipping_amount}"></div>
          <div class="field"><label>تكلفة الطباعة</label><input id="smPrint" type="number" step="any" value="${o.print_total == null ? '' : o.print_total}"></div>
          <div class="field"><label>تكلفة التصميم</label><input id="smDesign" type="number" step="any" value="${o.design_total == null ? '' : o.design_total}"></div>
        </div>
        <button class="btn primary sm" id="smSaveInv" style="margin-top:8px">حفظ الفاتورة</button>
      </div>
      <div class="sect"><h4>العربون والمدفوع</h4>
        <div id="smPaid" class="muted" style="font-size:12.5px">جارٍ التحميل…</div>
        <div class="grid3" style="margin-top:8px">
          <div class="field"><label>مبلغ الدفعة</label><input id="depAmt" type="number" step="any" placeholder="0"></div>
          <div class="field"><label>الطريقة</label><select id="depMethod"><option value="cash">كاش</option><option value="instapay">إنستاباي</option><option value="vodafone">فودافون كاش</option><option value="bank">تحويل بنكي</option></select></div>
          <div class="field"><label>&nbsp;</label><button class="btn primary sm" id="depAdd">تسجيل دفعة</button></div>
        </div>
      </div>
      ${noteText(o.notes) ? `<div class="sect"><h4>ملاحظة العميل</h4>
        <div style="background:#fff8ec;border:1px solid #f3dcb3;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.9;white-space:pre-wrap">${esc(noteText(o.notes))}</div>
        <div class="muted" style="font-size:11px;margin-top:6px">دي كلمة العميل نفسه وقت الطلب — للقراءة بس.</div>
      </div>` : ''}
      <div class="sect"><h4>تغيير الحالة</h4>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <select id="nstatus" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px">
            ${Object.keys(STATUS).map(k => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}
          </select>
          <button class="btn primary" id="saveStatus">حفظ الحالة</button>
          <div class="sp" style="flex:1"></div>
          <button class="btn" id="closeModal">إغلاق</button>
        </div>
        <div class="field" style="margin-top:10px"><label>ملاحظات داخلية (للفريق — العميل مابيشوفهاش)</label><textarea id="onotes" placeholder="جارٍ التحميل…"></textarea></div>
        <button class="btn sm" id="saveNotes" style="margin-top:8px">حفظ الملاحظات</button>
      </div>`;
    $('#closeModal').onclick = m.close;
    /* حذف الطلب: بيتنفذ على السيرفر عبر sm_order_delete (بترفض لو الحالة ready/done أو مفيش صلاحية) */
    try {
      const delBtn = document.createElement('button');
      delBtn.className = 'btn'; delBtn.textContent = 'حذف الطلب';
      delBtn.style.cssText = 'margin-top:10px;color:#b42318;border-color:#fda29b';
      delBtn.onclick = () => confirmBox('حذف الطلب ' + id + ' نهائيًا؟ بيتمسح معاه البنود والإضافات والمدفوعات، ومفيش رجوع.', async () => {
        try {
          await rpc('sm_order_delete', { p_order: id });
          toast('اتحذف الطلب', 'ok');
          try { m.close(); } catch (e) {}
          if (typeof window.__ordersReload === 'function') window.__ordersReload(); else location.reload();
        } catch (e) { toast('الحذف فشل: ' + (e && errText(e) ? errText(e) : e), 'bad'); }
      });
      const host = m.body.querySelector('.field');
      if (host) host.parentNode.insertBefore(delBtn, host); else m.body.appendChild(delBtn);
    } catch (e) {}
    /* سجل التغييرات: الحالة والملاحظات الداخلية بتتسجل بمين عملها وامتى عبر sm_audit_order
       (دالة بتتأكد من صلاحية orders_view الأول). لو التسجيل فشل التغيير بيبقى محفوظ وبنقول للموظف. */
    const audit = async (action, detail) => {
      try { await rpc('sm_audit_order', { p_action: action, p_order: id, p_detail: detail }); }
      catch (e) { toast('اتحفظ التغيير بس السجل ماسجّلش', 'bad'); }
    };
    try { const wc = $('#waCopy'); if (wc) wc.onclick = function () { try { navigator.clipboard.writeText(waText).then(function(){ var m=$('#waCopyMsg'); if(m) m.textContent='اتنسخ ✓'; }).catch(function(){ var m=$('#waCopyMsg'); if(m) m.textContent='مش قادر أنسخ تلقائي'; }); } catch (e) {} }; } catch (e) {}
    $('#saveStatus').onclick = async () => {
      const s = $('#nstatus').value;
      /* 1.12.232: رسالة واضحة قبل ما نبعت — بدل ما الحفظ يبان كإنه نجح */
      if (!can('orders_update')) {
        toast('مش مسموح لك تغيّر حالة الطلب — الصلاحية دي للمالك أو لموظف عنده «تحديث حالة الطلبات». كلّم المالك.', 'bad');
        return;
      }
      /* الرجوع لورا في الحالة مش زي التقدّم: العميل ممكن يكون وصله إشعار «اتشحن» أو «اتسلّم»،
         فبنطلب تأكيد واضح قبل أي رجوع (أو إلغاء/فتح طلب ملغي). */
      const SEQ = ['sent', 'confirmed', 'progress', 'ready', 'shipping', 'shipped', 'done'];
      const iOld = SEQ.indexOf(String(o.status || '')), iNew = SEQ.indexOf(String(s));
      const nmSt = (k) => STATUS[k] || k || '—';
      const backwards = s !== o.status && (String(o.status) === 'canceled' || String(s) === 'canceled' || (iOld >= 0 && iNew >= 0 && iNew < iOld));
      if (backwards && !window.__stBackOk) {
        confirmBox('هترجّع حالة الطلب من «' + nmSt(o.status) + '» لـ«' + nmSt(s) + '». العميل ممكن يكون وصله إشعار بالشحن أو التسليم قبل كده، والسجل بيسجّل الرجوع. متأكد؟', async () => {
          window.__stBackOk = true;
          try { $('#saveStatus').click(); } finally { window.__stBackOk = false; }
        });
        return;
      }
      const body = { status: s };
      if (s === 'done' && !o.delivered_at) body.delivered_at = new Date().toISOString();
      try {
        const rows = await api('/rest/v1/orders?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body, prefer: 'return=representation' });
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (!row || !row.status) throw Object.assign(new Error('معندكش صلاحية تغيير حالة الطلب'), { status: 403 });
        $('#curStatus').innerHTML = stPill(row.status);
        /* حدّث صف الطلب في الجدول فورًا — من غير ما نستنى reload */
        try {
          const btn = document.querySelector('[data-o="' + String(id).replace(/"/g, '') + '"]');
          const tr = btn && btn.closest ? btn.closest('tr') : null;
          if (tr) { const tds = tr.querySelectorAll('td'); if (tds && tds[2]) tds[2].innerHTML = stPill(row.status); }
        } catch (e) {}
        toast('اتحدثت الحالة', 'ok'); await reopen();
        if (row.status !== o.status) { await audit('order_status', (STATUS[o.status] || o.status || '—') + ' ← ' + (STATUS[row.status] || row.status)); o.status = row.status; }
      } catch (e) {
        const _denied = (e && e.status === 403) || /صلاحية|permission|denied/i.test(String(e && e.message || ''));
        toast(_denied ? 'مش مسموح لك تغيّر حالة الطلب — الصلاحية دي للمالك أو لموظف عنده «تحديث حالة الطلبات». كلّم المالك.'
                      : ('فشل: ' + (e && e.message ? e.message : 'مش قادر أحدّث الحالة')), 'bad');
      }
    };
    async function reopen() {
      /* بنرجّع نفس الدرج لنفس المكان: بنحفظ السكرول (الداخلي والصفحة) وبعد الرسم بنرجّعه،
         فالمستخدم ميحسّش إن الصفحة اتعملها ريفريش */
      const sc = m.bg.querySelector('.modal'), mb2 = m.bg.querySelector('.mb');
      const yBox = sc ? sc.scrollTop : 0, yBody = mb2 ? mb2.scrollTop : 0, yWin = window.scrollY;
      m.close();
      await orderOpen(id);
      requestAnimationFrame(() => {
        const nb = document.querySelector('#modalRoot .modal-bg:last-of-type');
        if (!nb) return;
        const ns = nb.querySelector('.modal'), nbb = nb.querySelector('.mb');
        if (ns) ns.scrollTop = yBox;
        if (nbb) nbb.scrollTop = yBody;
        try { window.scrollTo(0, yWin); } catch (e) {}
      });
    }
    const refreshOrderTotals = async () => {
      try {
        const all = await api('/rest/v1/order_items?select=line_total,print_price,design_fee,cancelled_at&order_id=eq.' + encodeURIComponent(id)) || [];
        const its = all.filter(x => !x.cancelled_at);
        const sum = its.reduce((a, x) => a + (Number(x.line_total) || 0), 0);
        const pt = its.reduce((a, x) => a + (Number(x.print_price) || 0), 0);
        await api('/rest/v1/orders?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { subtotal: sum, item_count: its.length, print_total: pt }, prefer: 'return=representation' });
      } catch (e) { toast('الفاتورة مش اتحدّثت — راجع الإجمالي', 'bad'); }
    };
    m.body.querySelectorAll('[data-qs]').forEach(b => b.onclick = async () => {
      const itId = b.getAttribute('data-qs');
      const inp = m.body.querySelector('[data-qq="' + itId + '"]');
      const qty = Number(inp && inp.value);
      if (!qty || qty <= 0) { toast('اكتب كمية صح', 'bad'); return; }
      try {
        await api('/rest/v1/order_items?id=eq.' + encodeURIComponent(itId), { method: 'PATCH', body: { qty }, prefer: 'return=representation' });
        await refreshOrderTotals(); await audit('order_item_qty', itId + ' → ' + qty);
        toast('اتعدلت الكمية', 'ok'); await reopen();
      } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    });
    m.body.querySelectorAll('[data-qd]').forEach(b => b.onclick = () => {
      const itId = b.getAttribute('data-qd');
      confirmBox('ألغي البند من الطلب؟', async () => {
        try {
          await api('/rest/v1/order_items?id=eq.' + encodeURIComponent(itId), { method: 'PATCH', body: { cancelled_at: new Date().toISOString() }, prefer: 'return=representation' });
          await refreshOrderTotals(); await audit('order_item_del', itId);
          toast('اتلغى البند', 'ok'); await reopen();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      }, 'إلغاء البند');
    });
    (async () => {
      try {
        const ps = await api('/rest/v1/products?select=id,name&parent_id=is.null&order=sort.asc&limit=300') || [];
        const sel = $('#addProd');
        if (sel) sel.innerHTML = '<option value="">اختار منتج تضيفه…</option>' + ps.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name || x.id) + '</option>').join('');
      } catch (e) { }
    })();
    $('#addItem').onclick = async () => {
      const pid = $('#addProd').value; const qty = Number($('#addQty').value);
      if (!pid) { toast('اختار منتج', 'bad'); return; }
      if (!qty || qty <= 0) { toast('اكتب كمية صح', 'bad'); return; }
      try {
        await api('/rest/v1/order_items', { method: 'POST', body: { order_id: id, product_id: pid, qty }, prefer: 'return=representation' });
        await refreshOrderTotals(); await audit('order_item_add', pid + ' × ' + qty);
        toast('اتضاف البند', 'ok'); await reopen();
      } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    };
    async function loadPaid() {
      try {
        const rows = await api('/rest/v1/payments?select=amount,method,paid_at&order_id=eq.' + encodeURIComponent(id) + '&order=paid_at.asc') || [];
        const sum = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
        const total = (Number(subtotalShown) || 0) + (Number(o.print_total) || 0) + (Number(o.design_total) || 0) + (Number(o.shipping_amount) || 0);
        $('#smPaid').innerHTML = 'المدفوع: <b>' + money(sum) + '</b> · الإجمالي: <b>' + money(total) + '</b> · المتبقي: <b>' + money(Math.max(0, total - sum)) + '</b>' +
          (rows.length ? '<div style="margin-top:4px">' + rows.map(r => money(r.amount) + ' · ' + esc(r.method || '') + ' · ' + dt(r.paid_at)).join('<br>') + '</div>' : '');
      } catch (e) { $('#smPaid').textContent = 'مش قادر أقرأ المدفوعات'; }
    }
    $('#smSaveInv').onclick = async () => {
      const num = (v) => (v === '' || v == null ? null : Number(v));
      const p_method = $('#smMethod').value || null;
      const p_shipping = num($('#smShip').value);
      const p_print = num($('#smPrint').value);
      const p_design = num($('#smDesign').value);
      try {
        /* نفس مسار التطبيق: sm_order_save_invoice (تحقق orders_update + إعادة حساب + JSON الفاتورة) */
        const j = await rpc('sm_order_save_invoice', { p_order: id, p_print: p_print, p_design: p_design, p_shipping: p_shipping, p_method: p_method });
        o.shipping_method = p_method; o.shipping_amount = p_shipping; o.print_total = p_print; o.design_total = p_design;
        if (j && j.subtotal != null) o.subtotal = j.subtotal;
        toast('اتحفظت الفاتورة', 'ok'); await reopen();
        await audit('order_invoice', 'شحن: ' + (p_method || '—') + ' · ' + (p_shipping == null ? '—' : money(p_shipping)) + ' · طباعة ' + (p_print == null ? '—' : money(p_print)) + ' · تصميم ' + (p_design == null ? '—' : money(p_design)));
        await loadPaid();
      } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    };
    $('#depAdd').onclick = async () => {
      const amt = Number($('#depAmt').value);
      if (!amt) { toast('اكتب مبلغ الدفعة', 'bad'); return; }
      try {
        await api('/rest/v1/payments', { method: 'POST', body: { order_id: id, amount: amt, method: $('#depMethod').value, paid_at: new Date().toISOString() }, prefer: 'return=representation' });
        $('#depAmt').value = '';
        toast('اتسجلت الدفعة', 'ok'); await reopen();
        await audit('order_payment', money(amt) + ' · ' + $('#depMethod').value);
        await loadPaid();
      } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    };
    loadPaid();
    /* الملاحظة الداخلية بتتخزن في جدول order_notes (صف واحد لكل طلب) — مش في orders.notes
       لأن orders.notes بقى فيها كلمة العميل نفسه. */
    const myUid = (S.sess && S.sess.user && S.sess.user.id) || null;
    (async () => {
      try {
        const rows = await api('/rest/v1/order_notes?select=note&order_id=eq.' + encodeURIComponent(id));
        const el = $('#onotes');
        if (el) { el.value = (rows && rows[0] && rows[0].note) || ''; el.placeholder = 'اكتب ملاحظة للفريق (العميل مابيشوفهاش)'; }
      } catch (e) { const el = $('#onotes'); if (el) { el.value = ''; el.placeholder = 'اكتب ملاحظة للفريق (العميل مابيشوفهاش)'; } }
    })();
    $('#saveNotes').onclick = async () => {
      const note = $('#onotes').value.trim();
      try {
        /* upsert على order_id — نفس طريقة تطبيق الإدارة بالحرف (on_conflict=order_id +
           merge-duplicates) عشان ما يبقاش للطلب أكتر من صف في order_notes. */
        const rows = await api('/rest/v1/order_notes?on_conflict=order_id', {
          method: 'POST',
          body: { order_id: id, note: note, updated_by: myUid, updated_at: new Date().toISOString() },
          prefer: 'resolution=merge-duplicates,return=representation'
        });
        if (!Array.isArray(rows) || !rows.length) throw Object.assign(new Error('معندكش صلاحية تعديل الطلب'), { status: 403 });
        toast('اتحفظت الملاحظات', 'ok');
        await audit('order_notes', note ? ('ملاحظة داخلية: ' + note) : 'تمسحت الملاحظة الداخلية');
      } catch (e) { toast(e && e.status === 403 ? 'معندكش صلاحية تعديل الطلب' : ('فشل: ' + (e && errText(e) ? errText(e) : 'مش قادر أحفظ')), 'bad'); }
    };
  } catch (e) { showErr(m.body, e); }
}

/* ---------- support ---------- */
function msgBubble(x) {
  const orig = String(x.body || '');
  const tr = (x.body_tr && String(x.body_tr).trim() && String(x.body_tr).trim() !== orig.trim()) ? String(x.body_tr) : null;
  /* لغة الرسالة الأصلية: من النص نفسه، ولو مش واضح من لغة الترجمة */
  const detected = (typeof langOf === 'function') ? langOf(orig) : null;
  const fromLang = detected || (x.body_tr_lang === 'en' ? 'ar' : x.body_tr_lang === 'ar' ? 'en' : null);
  const fromLabel = fromLang === 'en' ? 'إنجليزي' : fromLang === 'ar' ? 'عربي' : 'لغة تانية';
  const shown = tr || orig;
  const needTr = x.sender === 'customer' && !tr && (x.id != null) && detected !== 'ar';
  return `<div class="bubble" id="m${x.id != null ? esc(String(x.id)) : ''}" style="margin-bottom:10px;display:flex;${x.sender === 'admin' ? 'justify-content:flex-start' : 'justify-content:flex-end'}">
    <div style="max-width:78%;background:${x.sender === 'admin' ? '#eef2f6' : '#fff4e8'};border:1px solid var(--line);border-radius:10px;padding:8px 11px">
      <div style="font-size:11.5px;color:#6b7280;margin-bottom:3px">${x.sender === 'admin' ? 'فريق شومصر' : 'العميل'} · ${dt(x.created_at)}${x.source ? ' · ' + esc(x.source) : ''}${detected === 'en' ? ' · <span class="pill">EN</span>' : detected === 'ar' ? '' : ''}</div>
      ${tr ? `<div class="trline">الرسالة مترجمة من ${fromLabel}${x.tr_source === 'machine' ? ' · <span class="pill warn" style="font-size:10.5px">ترجمة آلية</span>' : ''}</div>` : ''}
      <div class="btext" dir="auto" style="white-space:pre-wrap">${esc(shown)}</div>
      ${tr ? `<details class="borig"><summary>النص الأصلي (${fromLabel})</summary><div dir="auto">${esc(orig)}</div></details>` : ''}
      ${x.attachment ? `<div style="margin-top:6px"><a href="#" class="attopen" data-att="${esc(String(x.attachment))}" style="color:#2563eb">${esc(x.attachment_name || 'مرفق')} — افتح</a></div>` : ''}
      ${needTr ? `<div style="margin-top:5px"><a href="#" class="trask" data-mid="${esc(String(x.id))}" style="font-size:11.5px;color:#2563eb;text-decoration:none">ترجم للعربي</a></div>` : ''}
    </div></div>`;
}

VIEWS.support = {
  title: 'الدعم',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>صندوق الدعم</b><span id="rtPill" class="pill">بيتصل…</span><div class="sp"></div>
      <label class="chk"><input type="checkbox" id="sOpenOnly" checked> المفتوح بس</label>
      <button class="btn sm" id="sReload">تحديث</button></div><div id="slist"></div></div>`;
    const box = el.querySelector('#slist');
    if (!box) return;
    let threads = [];
    function paintRt(state) {
      const p = el.querySelector('#rtPill'); if (!p) return;
      if (state === 'live') { p.className = 'pill ok'; p.textContent = 'مباشر'; }
      else if (state === 'error') { p.className = 'pill bad'; p.textContent = 'الريل تايم واقف — تحديث تلقائي'; }
      else if (state === 'down') { p.className = 'pill warn'; p.textContent = 'بيحاول يتصل…'; }
      else { p.className = 'pill'; p.textContent = 'بيتصل…'; }
    }
    paintRt(RT.joined ? 'live' : 'connecting');
    window.__rtStatus = paintRt;
    let reloadT = null;
    window.__supportLive = () => { if (S.page !== 'support') return; clearTimeout(reloadT); reloadT = setTimeout(load, 500); };
    /* شبكة أمان بس: تحديث كل دقيقة لو الريل تايم مش شغال */
    window.__pageTimer = setInterval(() => { if (!RT.joined && !document.querySelector('.modal-bg')) load(); }, 60000);

    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        try { threads = await rpc('admin_support_threads'); }
        catch (e) {
          threads = await api('/rest/v1/sm_support_sessions?select=*&order=opened_at.desc&limit=200');
          threads = (threads || []).map(t => Object.assign({ user_id: t.user_id }, t));
        }
        threads = threads || [];
        SUPPORT_UNREAD = threads.reduce((a, t) => a + (Number(t.unread != null ? t.unread : (t.unread_admin || 0)) || 0), 0);
        renderNav();
        document.title = SUPPORT_UNREAD ? '(' + SUPPORT_UNREAD + ') ' + BASE_TITLE : BASE_TITLE;
        const only = $('#sOpenOnly').checked;
    /* إشعار دعم بيفتح المحادثة الصح بالـsession_id */
    if (S.query && S.query.session && !window.__openedSession) {
      window.__openedSession = true;
      try {
        const rows = await api('/rest/v1/sm_support_sessions?select=id,user_id,customer_name&id=eq.' + encodeURIComponent(S.query.session));
        const s = (rows || [])[0];
        if (s) supportOpen(s.user_id, s.id, s.customer_name || undefined);
      } catch (e) { }
    }
        const rows = threads.filter(t => !only || !t.closed_at);
        /* نوع التذكرة (طلب/شكوى) ممكن ميجيش في admin_support_threads — بنجيبه من الجلسات */
        const _kinds = {};
        const _ids = rows.map(t => t.id).filter(Boolean);
        if (_ids.length) {
          try {
            const _ks = await api('/rest/v1/sm_support_sessions?select=id,kind&id=in.(' + _ids.map(encodeURIComponent).join(',') + ')');
            (_ks || []).forEach(k => { _kinds[k.id] = k.kind; });
          } catch (e) { }
        }
        const kindLabel = (k) => k === 'complaint' ? 'شكوى' : (k === 'request' ? 'طلب' : (k || ''));
        const _avs = {};
        await Promise.all(rows.map(async t => { if (t.user_id) { _avs[t.user_id] = await custAvatarKey(t.user_id); } }));
        box.innerHTML = rows.length ? `<table><thead><tr><th>العميل</th><th>النوع</th><th>الحالة</th><th>آخر رسالة</th><th>آخر وقت</th><th>غير مقروء</th><th>فتح</th></tr></thead><tbody>` +
          rows.map(t => {
            const unread = t.unread != null ? t.unread : (t.unread_admin != null ? t.unread_admin : 0);
            const who = t.name || t.customer_name || custName(t.user_id) || (t.user_id ? 'عميل مسجل' : 'زائر');
            const sub = [t.no ? ('#' + t.no) : '', t.username, t.phone].filter(Boolean).join(' · ');
            const last = t.last_body || t.last_message || '';
            return `<tr><td><span style="display:inline-flex;align-items:center;gap:8px">${avCircle(_avs[t.user_id], who)}<b>${esc(who)}</b></span><div class="muted mono">${esc(sub)}</div></td>
              <td>${esc(kindLabel(t.kind || _kinds[t.id] || ''))}</td>
              <td>${t.closed_at ? '<span class="pill">مقفول</span>' : '<span class="pill ok">مفتوح</span>'}${t.solved ? ' <span class="pill info">محلول</span>' : ''}</td>
              <td style="max-width:320px"><div class="muted" style="font-size:12px">${esc(t.last_sender === 'admin' ? 'فريق شومصر' : (t.last_sender === 'customer' ? 'العميل' : ''))}${langOf(last) === 'en' ? ' · <span class="pill">EN</span>' : ''}</div>${esc(String(last).slice(0, 90))}</td>
              <td class="nowrap">${dt(t.last_at || t.last_message_at || t.opened_at)}</td>
              <td class="num">${unread ? '<span class="pill bad">' + unread + '</span>' : ''}</td>
              <td class="row-actions"><button class="btn sm" data-t="${esc(t.user_id)}" data-n="${esc(who)}" data-s="${esc(t.id || '')}">فتح</button></td></tr>`;
          }).join('') + '</tbody></table>'
          : '<div class="empty">مفيش محادثات دعم</div>';
        box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => supportOpen(b.getAttribute('data-t'), b.getAttribute('data-s'), b.getAttribute('data-n')));
      } catch (e) { showErr(box, e); }
    }
    window.__supportReload = load;
    const sOpen = el.querySelector('#sOpenOnly'), sRe = el.querySelector('#sReload');
    if (sOpen) sOpen.onchange = load;
    if (sRe) sRe.onclick = load;
    load();
  }
};

/* كلّم العميل من الطلب: بيكتب الموظف الرسالة وبيبعتها بـsm_support_start_team
   (SECURITY DEFINER · بتتحقق من sm_can('support_initiate') · بتعمل الجلسة kind='team'
   وstarted_by=auth.uid() وأول رسالة sender='admin' في نفس الاستدعاء — والتريجر بيبعت
   إشعار «رسالة من فريق شومصر» للعميل في التطبيق). مفيش INSERT مباشر على الجدول. */
function messageCustomer(userId, whoName) {
  if (!userId) { toast('الطلب ده زائر — مفيش حساب يتبعتله رسالة في التطبيق', 'bad'); return; }
  const m = modal({ title: 'رسالة دعم للعميل' + (whoName ? ' — ' + whoName : '') });
  m.body.innerHTML = `<div class="field"><label>الرسالة</label>
      <textarea id="mcBody" rows="5" maxlength="2000" placeholder="اكتب الرسالة اللي هتوصل للعميل في التطبيق كإشعار…"></textarea></div>
    <div class="muted" style="font-size:11.5px;margin-top:6px">بتوصل كإشعار «رسالة من فريق شومصر» جوه التطبيق.</div>`;
  m.foot.innerHTML = '<div class="sp"></div><button class="btn" id="mcCancel">إلغاء</button><button class="btn primary" id="mcSend">إرسال</button>';
  const ta = m.body.querySelector('#mcBody');
  m.foot.querySelector('#mcCancel').onclick = m.close;
  ta.focus();
  m.foot.querySelector('#mcSend').onclick = async () => {
    const body = ta.value.trim();
    if (!body) { toast('اكتب الرسالة الأول'); return; }
    const btn = m.foot.querySelector('#mcSend');
    btn.disabled = true;
    try {
      await rpc('sm_support_start_team', { p_user: userId, p_body: body });
      m.close();
      toast('اتبعتت للعميل', 'ok');
      if (S.page === 'support' && typeof window.__supportReload === 'function') window.__supportReload();
    } catch (e) {
      toast('الإرسال فشل: ' + (e.message || e), 'bad');
    } finally { btn.disabled = false; }
  };
}
async function supportOpen(userId, sessionId, whoName) {
  if (window.__dock && window.__dock.close) { try { window.__dock.close(); } catch (e) { } }
  const m = dock({ title: 'محادثة دعم' });
  window.__dock = m;
  m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
  if (!sessionId) {
    try {
      const rows = await api('/rest/v1/sm_support_sessions?select=id,opened_at,closed_at&user_id=eq.' + encodeURIComponent(userId) + '&order=opened_at.desc&limit=5');
      const open = (rows || []).find(r => !r.closed_at) || (rows || [])[0];
      if (open) sessionId = open.id;
    } catch (e) { }
  }
  let custLang = null;
  let targetLang = null;
  /* reply_lang: العمود اللي صاحب الداتابيز بيقراه للترجمة. لو مش موجود بنبعتهوش والترجمة بتمشي على لغة العميل لوحدها. */
  let HAS_REPLY_LANG = null;
  try { await api('/rest/v1/support_messages?select=reply_lang&limit=1'); HAS_REPLY_LANG = true; }
  catch (e) { HAS_REPLY_LANG = false; }

  function langHint() {
    const el = m.body.querySelector('#langHint'); if (!el) return;
    el.style.display = '';
    if (custLang === 'en') { el.className = 'pill warn'; el.textContent = 'العميل بيكتب إنجليزي'; }
    else if (custLang === 'ar') { el.className = 'pill ok'; el.textContent = 'العميل بيكتب عربي'; }
    else { el.className = 'pill'; el.style.display = 'none'; }
  }
  function typingHint() {
    const t = m.foot.querySelector('#replyBody'), w = m.foot.querySelector('#langWarn');
    if (!t || !w) return;
    const l = langOf(t.value);
    w.textContent = (targetLang && l && l !== targetLang)
      ? 'انت كاتب بـ' + LANG_LABEL[l] + ' واللغة المختارة للعميل ' + LANG_LABEL[targetLang] + ' — السيرفر هيترجم.'
      : '';
  }
  function paintLang() {
    const b = m.foot.querySelector('#langBtn'); if (!b) return;
    b.innerHTML = 'لغة العميل: <b>' + (targetLang === 'en' ? 'English' : 'عربي') + '</b>';
    b.title = HAS_REPLY_LANG ? 'الرد بيتبعت للعميل باللغة دي — لو كتبت بلغة تانية السيرفر بيترجمه' : 'reply_lang مش متاح — الترجمة بتمشي على لغة آخر رسالة من العميل';
  }

  /* المحادثة بتفتح على آخر رسالة وتفضل ملتصقة بالأسفل */
  function scrollBottom() {
    try {
      m.body.scrollTop = m.body.scrollHeight;
      const mb = m.body.querySelector('#msgBox');
      if (mb) mb.scrollTop = mb.scrollHeight;
    } catch (e) { }
  }

  let prevSessions = [];
  let prevOpen = false;
  const seen = new Set();
  let lastId = 0;
  function noteIds(rows) {
    (rows || []).forEach(r => { if (r && r.id != null) { seen.add(String(r.id)); if (Number(r.id) > lastId) lastId = Number(r.id); } });
  }
  /* الشكاوي القديمة للعميل: قايمة مقفولة فوق المحادثة، بتتفتح لما الموظف يحتاجها بس */
  async function loadPrev() {
    try {
      const rows = await api('/rest/v1/sm_support_sessions?select=id,opened_at,closed_at,solved&user_id=eq.' + encodeURIComponent(userId) + '&order=opened_at.desc&limit=20');
      prevSessions = (rows || []).filter(r => r.id && r.id !== sessionId);
    } catch (e) { prevSessions = []; }
  }
  function prevHtml() {
    if (!prevSessions.length) return '';
    const cards = prevSessions.map(s => `<div style="display:flex;align-items:center;gap:8px;padding:7px 9px;border:1px solid var(--line);border-radius:8px;margin-top:6px">
        <span style="font-size:12px">${dt(s.opened_at)}</span>
        <span class="pill ${s.closed_at ? '' : 'ok'}" style="font-size:11px">${s.closed_at ? 'مقفول' : 'مفتوح'}${s.solved ? ' · محلول' : ''}</span>
        <div style="flex:1"></div>
        <button class="btn sm" data-prev="${esc(String(s.id))}">افتح</button></div>`).join('');
    return `<div style="margin-bottom:10px">
        <button id="prevToggle" class="btn sm" style="width:100%;display:flex;justify-content:space-between;align-items:center">
          <span>طلبات الدعم (${prevSessions.length})</span><span id="prevCaret">${prevOpen ? '▴' : '▾'}</span></button>
        <div id="prevList" style="display:${prevOpen ? 'block' : 'none'}">${cards}</div>
      </div>`;
  }
  function bindPrev() {
    const t = m.body.querySelector('#prevToggle');
    if (t) t.onclick = () => {
      prevOpen = !prevOpen;
      const list = m.body.querySelector('#prevList');
      if (list) list.style.display = prevOpen ? 'block' : 'none';
      const c = m.body.querySelector('#prevCaret'); if (c) c.textContent = prevOpen ? '▴' : '▾';
    };
    m.body.querySelectorAll('[data-prev]').forEach(b => b.onclick = async () => {
      sessionId = b.getAttribute('data-prev');
      prevOpen = false;
      await loadPrev();
      await draw();
    });
  }

  async function draw() {
    const f = ['select=*', 'user_id=eq.' + encodeURIComponent(userId), 'order=created_at.asc', 'limit=300'];
    if (sessionId) f.push('session_id=eq.' + encodeURIComponent(sessionId));
    let msgs = [];
    try { msgs = await api('/rest/v1/support_messages?' + f.join('&')); } catch (e) { msgs = []; }
    seen.clear(); lastId = 0; noteIds(msgs);
    /* تقييم العميل جوه المحادثة نفسها بعد القفل — مش في شاشة التقييمات بس */
    let ratingCard = '';
    if (sessionId) {
      try {
        const rs = await api('/rest/v1/sm_support_sessions?select=id,closed_at,rating_stars,rated_at,solved,rating_note&id=eq.' + encodeURIComponent(sessionId));
        const srow = (rs || [])[0];
        if (srow && srow.rated_at) {
          const n = Number(srow.rating_stars) || 0;
          const stars = '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
          ratingCard = `<div style="margin:12px 0 4px;border:1px solid var(--line);border-radius:10px;padding:9px 11px;background:#fffdf5">
            <div style="font-size:12px;color:#6b7280;margin-bottom:3px">تقييم العميل بعد إنهاء المحادثة</div>
            <div style="font-size:15px;letter-spacing:1px">${stars} <b style="font-size:13px">${n}/5</b>${srow.solved ? ' <span class="pill ok" style="font-size:10.5px">اتحلت</span>' : ''}</div>
            ${srow.rating_note ? `<div class="muted" style="font-size:12px;margin-top:4px">«${esc(String(srow.rating_note))}»</div>` : ''}</div>`;
        }
      } catch (e) { }
    }
    const lastCust = msgs.slice().reverse().find(x => x.sender !== 'admin');
    custLang = lastCust ? langOf(lastCust.body) : null;
    if (!targetLang) targetLang = custLang || 'ar';
    m.el.querySelector('.dock-head b').textContent = whoName || custName(userId);
    m.body.innerHTML = `${prevHtml()}
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span id="langHint" class="pill" style="display:none"></span><div style="flex:1"></div></div>
      <div id="msgBox">${msgs.length ? msgs.map(msgBubble).join('') : '<div class="empty">مفيش رسائل</div>'}${ratingCard}</div>`;
    bindPrev();
    m.foot.innerHTML = `<div class="field"><textarea id="replyBody" placeholder="اكتب الرد…" style="min-height:64px"></textarea>
        <small id="langWarn" style="color:#b54708"></small></div>
      <div style="display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap">
        <button class="btn primary" id="sendReply">إرسال</button>
        <button class="btn" id="langBtn" style="min-width:74px"></button>
        <button class="btn" id="sAllow" style="min-width:190px;justify-content:center" title="الإذن للمحادثة دي بس، وبيموت مع قفلها">رفع الصور في المحادثة دي: <b id="sAllowState" style="display:inline-block;width:56px;min-width:56px;text-align:center;overflow:hidden">…</b></button>
        <button class="btn" id="sAttach" style="visibility:hidden" title="إرفاق ملف للعميل">📎 مرفق</button>
        <input type="file" id="sAttachFile" style="display:none">
        <button class="btn" id="sClose" style="color:#b42318;border-color:#fda29b">إنهاء المحادثة</button>
        <div style="flex:1"></div>
        <span class="muted" style="font-size:11.5px">Ctrl+Enter</span></div>`;
    langHint(); paintLang();
    scrollBottom(); setTimeout(scrollBottom, 120); setTimeout(scrollBottom, 450);
    const mb = m.body.querySelector('#msgBox');
    scrollBottom();
    const ta = m.foot.querySelector('#replyBody');
    ta.oninput = typingHint;
    ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) m.foot.querySelector('#sendReply').click(); };
    m.foot.querySelector('#langBtn').onclick = () => { targetLang = targetLang === 'en' ? 'ar' : 'en'; paintLang(); typingHint(); };
    m.foot.querySelector('#sendReply').onclick = async () => {
      const body = ta.value.trim();
      if (!body) { toast('اكتب الرد الأول'); return; }
      try {
        const payload = { user_id: userId, sender: 'admin', body: body, session_id: sessionId || null, staff_id: S.sess.user.id, read_by_admin: true, read_by_customer: false, source: 'site' };
        if (HAS_REPLY_LANG) payload.reply_lang = targetLang || 'ar';
        /* بنستقبل الصف اللي اتكتب ونضيفه في نفس اللحظة، من غير ما نعيد رسم المحادثة كلها */
        const made = await api('/rest/v1/support_messages', { method: 'POST', prefer: 'return=representation', body: payload });
        const rec = Array.isArray(made) ? made[0] : made;
        ta.value = ''; typingHint();
        if (rec && rec.id != null) { window.__threadLive(rec); } else { await draw(); }
        toast('اتبعت', 'ok');
        if (S.page === 'support' && typeof window.__supportReload === 'function') window.__supportReload();
      } catch (e) { toast('الإرسال فشل: ' + errText(e), 'bad'); }
    };
    /* سويتش «اسمح برفع الصور» لكل محادثة */
    (async function(){
      var btn=m.el.querySelector('#sAllow'), st=m.el.querySelector('#sAllowState');
      if(!btn||!st||!sessionId) return;
      var cur=false;
      async function paint(){
        try{
          var rows=await api('/rest/v1/sm_support_sessions?select=allow_attachments&id=eq.'+encodeURIComponent(sessionId));
          cur=!!(rows&&rows[0]&&rows[0].allow_attachments);
        }catch(e){}
        st.textContent=cur?'مفعّل':'مقفول';
        st.style.display='inline-block'; st.style.minWidth='46px'; st.style.textAlign='center';
        st.style.color=cur?'#067647':'#b42318';
        btn.style.borderColor=cur?'#75e0a7':'';
      }
      btn.onclick=async function(){
        var want=!cur;
        btn.disabled=true;
        try{
          /* الإذن بيتمسك بمحادثة واحدة عن طريق الدالة، عشان المحادثة المقفولة تترفض
             ويتسجل مين فتح الإذن في admin_audit */
          await rpc('admin_set_session_attach',{p_session:sessionId,p_on:want});
          cur=want; await paint(); if (typeof window.__paintAttach === 'function') window.__paintAttach(); toast(want?'العميل هيشوف زرار الرفع في المحادثة دي':'اتقفل رفع الصور في المحادثة دي','ok');
        }catch(e){ await paint(); toast('مش قادر أغيّر الإذن: '+errText(e),'bad'); }
        btn.disabled=false;
      };
      paint();
    })();
    /* زرار المرفق: بيظهر بس لما الجلسة نفسها مسموح لها بالمرفقات (مش فلاج على الحساب) */
    (function(){
      var ab = m.foot.querySelector('#sAttach'), ai = m.foot.querySelector('#sAttachFile');
      if (!ab || !ai || !sessionId) return;
      async function paintAttach(){
        var ok=false;
        try { var rows = await api('/rest/v1/sm_support_sessions?select=allow_attachments&id=eq.' + encodeURIComponent(sessionId)); ok = !!(rows && rows[0] && rows[0].allow_attachments); } catch(e) {}
        /* visibility مش display: مكان الزرار محجوز دايمًا فالصف مش بيتلف تاني والزرار مبيتنطش */
        ab.style.visibility = ok ? 'visible' : 'hidden';
      }
      paintAttach();
      window.__paintAttach = paintAttach;
      ab.onclick = function(){ ai.click(); };
      ai.onchange = async function(){
        var f = ai.files && ai.files[0]; if (!f) return;
        var name = f.name || 'file';
        /* المفتاح لازم يبقى ASCII: العربي والمسافات في اسم الملف بيرفضهم التخزين («Invalid key»).
           الاسم الأصلي بيتحفظ زي ما هو في attachment_name للعرض. */
        var extm = (name.match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0].toLowerCase();
        var path = String(sessionId) + '/' + Date.now().toString(36) + '-' + storageKey('f', extm, name.replace(/\.[A-Za-z0-9]{1,6}$/, ''));
        ab.disabled = true;
        try {
          var up = await fetch(SB + '/storage/v1/object/support-files/' + path.split('/').map(encodeURIComponent).join('/'), {
            method: 'POST',
            headers: { apikey: KEY, Authorization: 'Bearer ' + S.sess.access_token, 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'true' },
            body: f
          });
          if (!up.ok) throw new Error(upErrMsg(up.status, await up.text()));
          var payload = { user_id: userId, sender: 'admin', body: '📎 ' + name, session_id: sessionId, staff_id: S.sess.user.id, read_by_admin: true, read_by_customer: false, source: 'site', attachment: path, attachment_name: name };
          if (HAS_REPLY_LANG) payload.reply_lang = targetLang || 'ar';
          var made = await api('/rest/v1/support_messages', { method: 'POST', prefer: 'return=representation', body: payload });
          var rec = Array.isArray(made) ? made[0] : made;
          if (rec && rec.id != null && typeof window.__threadLive === 'function') window.__threadLive(rec);
          toast('اترفع واتبعت', 'ok');
        } catch (e) { toast('الرفع فشل: ' + errText(e), 'bad'); }
        finally { ab.disabled = false; ai.value = ''; }
      };
    })();
    /* المرفقات: البكت خاص، بنطلّع رابط موقّع مؤقت وقت الفتح */
    m.body.addEventListener('click', async function(ev){
      var a=ev.target&&ev.target.closest?ev.target.closest('.attopen'):null;
      if(!a) return;
      ev.preventDefault();
      var path=a.getAttribute('data-att')||'';
      if(/^https?:/i.test(path)){ window.open(path,'_blank','noopener'); return; }
      try{
        var r=await api('/storage/v1/object/sign/support-files/'+path.split('/').map(encodeURIComponent).join('/'),{method:'POST',body:{expiresIn:3600}});
        var tok=(r&&(r.signedURL||r.signedUrl))||'';
        var u=tok? (SB+'/storage/v1/object/sign/support-files/'+path.split('/').map(encodeURIComponent).join('/')+'?token='+encodeURIComponent(tok.split('token=')[1]||tok)) : '';
        if(u) window.open(u,'_blank','noopener'); else toast('مش قادر أفتح المرفق','bad');
      }catch(e){ toast('فشل فتح المرفق: '+errText(e),'bad'); }
    });
    m.el.querySelector('#sClose').onclick = () => confirmBox('إنهاء المحادثة؟ العميل هيشوف «تم إنهاء المحادثة» ويقيّم.', async () => {
      try { await rpc('sm_support_close', { p_user: userId }); toast('اتقفلت', 'ok'); window.__threadLive = null; m.close(); refreshSupportBadge(); if (S.page === 'support' && typeof window.__supportReload === 'function') window.__supportReload(); }
      catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    }, 'إنهاء');
    try { await rpc('support_mark_read', { p_user: userId }); refreshSupportBadge(); } catch (e) { }
  }

  /* ترجمة رسالة للعربي: السيرفر بيترجم القصير منها بس لما نطلبها بالقوة (force) */
  async function translateMsg(mid) {
    if (mid == null) return;
    try {
      const tok = S.sess && S.sess.access_token;
      await fetch(SB + '/functions/v1/sm-support-tr', {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message_id: String(mid), force: true })
      });
      const rows = await api('/rest/v1/support_messages?select=*&id=eq.' + encodeURIComponent(mid));
      if (rows && rows[0]) window.__threadUpdate(rows[0]);
    } catch (e) { }
  }
  m.body.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('.trask');
    if (a) { e.preventDefault(); translateMsg(a.getAttribute('data-mid')); }
  });
  /* الترجمة بتتكتب بعد الإنشاء بـUPDATE، فبنستبدل الفقاعة لما توصل */
  window.__threadUpdate = (rec) => {
    if (!rec || rec.id == null) return;
    if (rec.user_id && rec.user_id !== userId) return;
    const el = m.body.querySelector('#m' + rec.id);
    if (el) el.outerHTML = msgBubble(rec);
  };

  /* رسالة جديدة والمحادثة مفتوحة: تتضاف على طول من غير ما تمسح اللي الموظف بيكتبه */
  window.__threadLive = (rec) => {
    if (!rec) return;
    if (sessionId && rec.session_id && rec.session_id !== sessionId) return;
    if (rec.user_id && rec.user_id !== userId) return;
    if (rec.id != null && seen.has(String(rec.id))) return;
    if (rec.id != null) { seen.add(String(rec.id)); if (Number(rec.id) > lastId) lastId = Number(rec.id); }
    const mb = m.body.querySelector('#msgBox'); if (!mb) return;
    if (mb.querySelector('.empty')) mb.innerHTML = '';
    mb.insertAdjacentHTML('beforeend', msgBubble(rec));
    scrollBottom();
    if (rec.sender !== 'admin') { const l = langOf(rec.body); if (l) { custLang = l; langHint(); typingHint(); } }
    if (rec.sender === 'customer') {
      try { rpc('support_mark_read', { p_user: userId }); } catch (e) { }
      /* لو الرسالة وصلت من غير ترجمة (رسالة قصيرة) بنطلب الترجمة العربية على طول */
      if (!rec.body_tr) setTimeout(() => {
        const el = m.body.querySelector('#m' + rec.id);
        if (el && !el.querySelector('.trline') && !el.querySelector('.borig')) translateMsg(rec.id);
      }, 2500);
    }
  };
  /* شبكة أمان: لو الريل تايم وقع أو رسالة ضاعت، بنسأل عن أي رسالة أحدث من آخر واحدة شوفناها */
  async function catchUp() {
    const f = ['select=*', 'user_id=eq.' + encodeURIComponent(userId), 'id=gt.' + lastId, 'order=id.asc', 'limit=100'];
    if (sessionId) f.push('session_id=eq.' + encodeURIComponent(sessionId));
    try {
      const rows = await api('/rest/v1/support_messages?' + f.join('&'));
      (rows || []).forEach(r => window.__threadLive(r));
    } catch (e) { }
  }
  await loadPrev();
  const pollT = setInterval(catchUp, 15000);
  m.el.addEventListener('remove', () => { clearInterval(pollT); window.__threadLive = null; window.__threadUpdate = null; });
  await draw();
}

/* ---------- reports ---------- */
const STAT_LABELS = [
  ['orders_total', 'إجمالي الطلبات'], ['orders_today', 'طلبات النهاردة'], ['orders_month', 'طلبات الشهر'],
  ['orders_new', 'طلبات جديدة'], ['orders_progress', 'تحت التنفيذ'], ['orders_ready', 'جاهزة'],
  ['orders_done', 'تم التسليم'], ['orders_canceled', 'ملغية'], ['quotes_pending', 'بانتظار تسعير'],
  ['gmv_month', 'قيمة الشهر (ج.م)'], ['paid_month', 'مدفوع الشهر (ج.م)'],
  ['products', 'منتجات ظاهرة'], ['categories', 'أقسام'], ['customers', 'عملاء'],
  ['support_unread', 'رسائل دعم غير مقروءة']
];
VIEWS.reports = {
  title: 'التقارير',
  async render(el) {
    el.innerHTML = '<div class="empty">جاري التحميل…</div>';
    try {
      const res = await Promise.all([
        api('/rest/v1/orders?select=status,subtotal,shipping_amount&is_test=not.is.true&limit=1000').catch(() => []),
        api('/rest/v1/order_items?select=product_name,qty,line_total&limit=1000').catch(() => []),
        rpc('admin_customer_sources').catch(() => []),
        api('/rest/v1/products?select=id', { count: true }).catch(() => ({ total: null })),
        rpc('sm_admin_stats').catch(() => null)
      ]);
      const stats = res[4] || null;
      const orders = res[0] || [], items = res[1] || [], sources = res[2] || [], prodCount = res[3] && res[3].total;
      const statuses = Object.keys(STATUS);
      const counts = {}; statuses.forEach(s => counts[s] = 0);
      let revenue = 0;
      orders.forEach(o => { if (counts[o.status] != null) counts[o.status]++; if (o.status === 'done') revenue += (Number(o.subtotal) || 0) + (Number(o.shipping_amount) || 0); });
      const agg = {};
      items.forEach(r => { const k = r.product_name || '—'; agg[k] = agg[k] || { qty: 0, val: 0 }; agg[k].qty += Number(r.qty) || 0; agg[k].val += Number(r.line_total) || 0; });
      const top = Object.keys(agg).map(k => ({ k, qty: agg[k].qty, val: agg[k].val })).sort((a, b) => b.val - a.val).slice(0, 10);
      el.innerHTML = `<div class="cards">
        <div class="card"><div class="k">إجمالي الطلبات</div><div class="v">${money(orders.length)}</div><div class="n">${orders.length === 0 ? 'القاعدة فاضية — مش عطل' : ''}</div></div>
        <div class="card"><div class="k">طلبات مكتملة (تم التسليم)</div><div class="v">${money(counts.done)}</div></div>
        <div class="card"><div class="k">قيمة المسلّم (بنود + شحن)</div><div class="v">${money(revenue)} ج.م</div><div class="n">${orders.length >= 1000 ? 'أول 1000 طلب' : ''}</div></div>
        <div class="card"><div class="k">المنتجات في الكتالوج</div><div class="v">${prodCount == null ? '—' : money(prodCount)}</div></div>
      </div>
      <div class="panel" style="margin-bottom:18px"><div class="bar"><b>توزيع الحالات</b></div>
        <table><thead><tr><th>الحالة</th><th>عدد</th></tr></thead><tbody>${statuses.map(s => `<tr><td>${stPill(s)}</td><td class="num">${money(counts[s])}</td></tr>`).join('')}</tbody></table></div>
      <div class="panel" style="margin-bottom:18px"><div class="bar"><b>أعلى المنتجات (بإجمالي البنود)</b></div>
        ${top.length ? `<table><thead><tr><th>المنتج</th><th>كمية</th><th>قيمة</th></tr></thead><tbody>${top.map(t => `<tr><td>${esc(t.k)}</td><td class="num">${money(t.qty)}</td><td class="num">${money(t.val)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش بنود كفاية</div>'}</div>
      ${stats ? `<div class="panel" style="margin-bottom:18px"><div class="bar"><b>إحصائيات من الداتابيز</b><div class="sp"></div><span class="muted" style="font-size:12px">sm_admin_stats</span></div>
        <table><tbody>${STAT_LABELS.filter(x => stats[x[0]] !== undefined).concat(Object.keys(stats).filter(k => !STAT_LABELS.some(x => x[0] === k)).map(k => [k, k])).map(x => {
          const v = stats[x[0]];
          return `<tr><td>${esc(x[1])}</td><td class="num">${typeof v === 'object' ? esc(JSON.stringify(v)) : esc(String(v))}</td></tr>`;
        }).join('')}</tbody></table></div>` : ''}
      <div class="panel"><div class="bar"><b>مصادر العملاء</b></div>
        ${sources && sources.length ? `<table><thead><tr><th>المصدر</th><th>عدد</th></tr></thead><tbody>${sources.map(s => `<tr><td>${esc(s.source || s.name || '')}</td><td class="num">${money(s.count || s.n || 0)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">مفيش بيانات مصادر</div>'}</div>`;
    } catch (e) { showErr(el, e); }
  }
};
