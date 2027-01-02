/* ShowMasr admin panel — «الإدارة»: نفس ركن الإدارة في لوحة التطبيق
   نفس الأقسام، نفس الترتيب، نفس الأيقونات ونفس ألوان الأيقونات. */
/* ترتيب «الإدارة» مطابق للمرجع القديم (admin/index.html → شاشة more) بالحرف:
   نفس العناصر، نفس الترتيب، نفس ألوان الأيقونات. أي عنصر عندنا ومش في المرجع بيتحط في الآخر. */
const MORE_ITEMS = [
  { id: 'errors',    t: 'أخطاء العملاء',        s: 'أعطال التطبيق والموقع',                        perm: 'errors_view',   color: 'pink' },
  { id: 'customers', t: 'العملاء',              s: 'بيانات العملاء، الحظر، الطلبات المعلقة',       perm: 'customers_view', color: 'blue' },
  { id: 'leads',     t: 'طلبات من الموقع',    s: 'طلبات أزرار واتساب قبل ما العميل يكمّل',      perm: 'orders_view',   color: 'warm' },
  { id: 'adreq',     t: 'طلبات الإعلانات',      s: 'بنر · رول أب · طباعة إعلانية · حملة',           perm: 'orders_view',   color: 'warm' },
  { id: 'custom',    t: 'طلبات مقاس مخصوص',     s: 'طلبات الفورمه — المقاس والتصميم والملفات',     perm: 'orders_view',   color: 'warm' },
  { id: 'support',   t: 'طلبات الدعم',          s: 'رسائل العملاء والرد عليها',                    perm: 'support_reply', color: 'pink', badge: 'support' },
  { id: 'ratings',   t: 'التقييمات',            s: 'تقييم العملاء لخدمة الدعم',                    perm: 'support_reply', color: 'gold' },
  { id: 'prevs',     t: 'تقييمات المنتجات',     s: 'حذف أو إخفاء أو إضافة تقييم',                  perm: 'products_edit', color: 'navy' },
  { id: 'legal',     t: 'السياسة والأحكام',     s: 'تعديل نص السياسة والشروط (للمالك)',            perm: 'settings_edit', color: 'navy' },
  { id: 'audit',     t: 'سجل العمليات',         s: 'مين عمل إيه ومتى (للمالك)',                    perm: null, color: 'warm', ownerOnly: true },
  { id: 'sources',   t: 'من أين جاء العملاء',   s: 'دعوة، صديق، فيسبوك، جوجل وعدد كل واحد',       perm: 'customers_view', color: 'gold' },
  { id: 'settings',  t: 'إعدادات المتجر',       s: 'الرقم، العنوان، حالة المتجر',                  perm: 'settings_edit', color: 'grey' },
  { id: 'staff',     t: 'الموظفون والصلاحيات',  s: 'أدوار وصلاحيات محدودة',                        perm: 'staff_manage',  color: 'green' }
];

/* زيادة عندنا ومش في المرجع — بعد عناصر المرجع، مش بدلها */
const WEB_ITEMS = [
  { id: 'sitegate',   t: 'مين يفتح الموقع',      s: 'السماح لعملاء معيّنين وقت الصيانة',            perm: 'customers_view', color: 'navy' },
  { id: 'posts',      t: 'المقالات',             s: 'المدونة — كتابة ونشر وإعادة بناء الموقع',      perm: 'posts_manage',   color: 'warm' },
  { id: 'reports',    t: 'التقارير',             s: 'أرقام المتجر والطلبات',                        perm: 'stats_view',     color: 'blue' },
  { id: 'platforms',  t: 'المنصات',              s: 'منصات التواصل الظاهرة',                        perm: 'products_edit',  color: 'grey' },
  { id: 'pwrequests', t: 'استعادة كلمة السر',    s: 'عملاء طلبوا استعادة من الموقع',                perm: 'customers_reset_pw', color: 'gold' },
  { id: 'ads',        t: 'الإعلانات',            s: 'بانرات الموقع والتطبيق',                       perm: 'products_edit',  color: 'pink' },
  { id: 'adtypes',    t: 'أنواع الإعلانات',      s: 'الأنواع اللي بتظهر في فورم «اطلب إعلان»',      perm: 'products_edit',  color: 'pink' },
  { id: 'logout',     t: 'تسجيل خروج',           s: '',                                             perm: null, color: 'red' }
];

VIEWS.more = {
  title: 'الإدارة',
  async render(el) {
    const ok = (i) => (!i.perm || can(i.perm)) && (!i.ownerOnly || S.role === 'owner')
      /* «طلبات من الموقع» بتختفي من القايمة لو مفيش طلبات لسه */
      && !(i.id === 'leads' && window.__HAS_LEADS === false);
    const items = MORE_ITEMS.filter(ok);
    const extra = WEB_ITEMS.filter(ok);
    const row = (i) => (i.id === 'logout')
      ? `<a class="mrow" href="#" onclick="try{doLogout()}catch(e){};return false;">
        <span class="mic" style="background:#FDECEC;color:#C0390F"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4.5h3.4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H15"/><path d="M10 8.5 6.5 12 10 15.5"/><path d="M6.5 12H15"/></svg></span>
        <span class="mmain"><span class="mt">${esc(i.t)}</span></span><span class="mch">›</span></a>`
      : `<a class="mrow" href="#/${i.id}">
        <span class="mic" data-c="${esc(i.color || 'blue')}">${icoFor(i.id)}</span>
        <span class="mmain"><span class="mt">${esc(i.t)}${i.badge === 'support' && SUPPORT_UNREAD ? ` <span class="pill bad">${SUPPORT_UNREAD}</span>` : ''}</span>
        <span class="ms">${esc(i.s)}</span></span>
        <span class="mch">›</span></a>`;
    el.innerHTML = `<div class="panel"><div class="bar"><b>الإدارة</b><div class="sp"></div>
        <span class="muted" style="font-size:12px">نفس ترتيب وألوان شاشة «الإدارة» في المرجع</span></div>
      <div class="mgrid">${items.map(row).join('')}</div>
      ${extra.length ? `<div class="sec-div"><span>أدوات الويب</span></div><div class="mgrid">${extra.map(row).join('')}</div>` : ''}
    </div>`;
  }
};

/* نفس أيقونات لوحة التطبيق بالحرف */
function icoFor(id) {
  const s = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  const map = {
    customers: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 20c1.2-3.6 3.9-5.4 7.2-5.4s6 1.8 7.2 5.4"/></svg>`,
    support: `<svg viewBox="0 0 24 24" ${s}><path d="M20 12.5c0 3.6-3.6 6.5-8 6.5-1 0-2-.2-2.9-.5L4.5 20l1.2-3.2C4.6 15.6 4 14.1 4 12.5 4 8.9 7.6 6 12 6s8 2.9 8 6.5z"/></svg>`,
    ratings: `<svg viewBox="0 0 24 24" ${s}><path d="M12 3.8l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>`,
    prevs: `<svg viewBox="0 0 24 24" ${s}><path d="M20 12.6 12.6 20 4.2 11.6V4.2h7.4z"/><circle cx="8.4" cy="8.4" r="1.3"/></svg>`,
    audit: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="8.2"/><path d="M12 7.4V12l3.2 2"/></svg>`,
    sources: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v16.4M3.8 12h16.4"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="3.2"/><path d="M19.4 12c0-.4 0-.7-.1-1.1l2-1.5-2-3.4-2.3 1c-.6-.5-1.2-.9-1.9-1.1L14.7 3h-3.9l-.4 2.4c-.7.2-1.3.6-1.9 1.1l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2.2l-2 1.5 2 3.4 2.3-1c.6.5 1.2.9 1.9 1.1l.4 2.4h3.9l.4-2.4c.7-.2 1.3-.6 1.9-1.1l2.3 1 2-3.4-2-1.5c.1-.4.1-.7.1-1.1z"/></svg>`,
    staff: `<svg viewBox="0 0 24 24" ${s}><path d="M12 3.4 5 6.2v5.3c0 4.3 3 7.7 7 8.9 4-1.2 7-4.6 7-8.9V6.2z"/><circle cx="12" cy="10.6" r="2.1"/><path d="M8.6 16.6c.7-1.6 1.9-2.4 3.4-2.4s2.7.8 3.4 2.4"/></svg>`,
    posts: `<svg viewBox="0 0 24 24" ${s}><path d="M5 3.6h9.5L19 8.1V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.6a1 1 0 0 1 1-1z"/><path d="M14 3.8V8h4.2"/><path d="M8 12.4h7M8 16h5"/></svg>`,
    reports: `<svg viewBox="0 0 24 24" ${s}><path d="M4 19V5M4 19h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/></svg>`,
    ads: `<svg viewBox="0 0 24 24" ${s}><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M8 11h5M8 14.5h8"/></svg>`,
    adtypes: `<svg viewBox="0 0 24 24" ${s}><path d="M4.5 7h15M4.5 12h15M4.5 17h9"/><circle cx="18.6" cy="17" r="1.6"/></svg>`,
    platforms: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 2.5 14.1 0 17M12 3.5c-2.5 2.4-2.5 14.1 0 17"/></svg>`,
    adreq: `<svg viewBox="0 0 24 24" ${s}><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 9h6M7 13h10M7 16.5h7"/><path d="M15.5 8.2h2.5"/></svg>`,
    custom: `<svg viewBox="0 0 24 24" ${s}><path d="M4 19.5 8.5 15l3 3 4-4.5 4 3.5"/><path d="M4 4.5h16v15H4z"/><path d="M14.5 9.5l1.5 1.5 3-3"/></svg>`,
    legal: `<svg viewBox="0 0 24 24" ${s}><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.8V8h4.4"/><path d="M9 12.5h7M9 16h5"/></svg>`,
    sitegate: `<svg viewBox="0 0 24 24" ${s}><path d="M5 20.2V4.4a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v15.8"/><path d="M3.6 20.2h16.8"/><circle cx="12.6" cy="12" r="1.1"/><path d="M18 11.4a3.4 3.4 0 0 1 0 4.8"/></svg>`
  };
  return map[id] || '';
}

/* ---------- helper: stars ---------- */
const starsOf = (n) => '★★★★★'.slice(0, Math.max(0, Math.min(5, Number(n) || 0))) + '☆☆☆☆☆'.slice(0, 5 - Math.max(0, Math.min(5, Number(n) || 0)));
function starPicker(cur) {
  return `<div class="starpick" id="starPick">${[1, 2, 3, 4, 5].map(i => `<span data-v="${i}" class="${i <= cur ? 'on' : ''}">★</span>`).join('')}</div>`;
}
function bindStarPicker(root, initial) {
  let v = Number(initial) || 5;
  const box = root.querySelector('#starPick');
  const paint = () => box.querySelectorAll('span').forEach(s => s.classList.toggle('on', Number(s.dataset.v) <= v));
  box.querySelectorAll('span').forEach(s => s.onclick = () => { v = Number(s.dataset.v); paint(); });
  paint();
  return () => v;
}

/* ---------- التقييمات (خدمة الدعم) ---------- */
VIEWS.ratings = {
  title: 'التقييمات',
  async render(el) {
    const mayEdit = can('support_ratings_edit');
    el.innerHTML = `<div class="panel"><div class="bar"><b>تقييمات خدمة الدعم</b><div class="sp"></div>
        ${mayEdit ? '<span class="muted" style="font-size:11.5px">تقدر تعدّل أو تحذف أي تقييم</span>' : ''}
        <button class="btn sm" id="rRe">تحديث</button></div><div id="rBody"><div class="empty">جاري التحميل…</div></div></div>`;
    const box = $('#rBody');
    let ROWS = [];
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const all = await rpc('sm_support_ratings', { p_limit: 200 }) || [];
        ROWS = all.filter(r => r.rated_at);
        if (!ROWS.length) { box.innerHTML = '<div class="empty">لسه مفيش تقييمات للدعم</div>'; return; }
        const n = ROWS.length, sum = ROWS.reduce((a, r) => a + (Number(r.stars) || 0), 0), solved = ROWS.filter(r => r.solved).length;
        box.innerHTML = `<div class="cards" style="margin-bottom:12px">
            <div class="card"><div class="k">متوسط التقييم</div><div class="v">${(sum / n).toFixed(1)}</div></div>
            <div class="card"><div class="k">محادثة مقيّمة</div><div class="v">${n}</div></div>
            <div class="card"><div class="k">اتحلت</div><div class="v">${Math.round(solved * 100 / n)}%</div></div>
          </div>
          <table><thead><tr><th>العميل</th><th>الرد</th><th>النجوم</th><th>اتحلت؟</th><th>الموظف</th><th>التاريخ</th>${mayEdit ? '<th></th>' : ''}</tr></thead><tbody>` +
          ROWS.map(r => `<tr><td><b>${esc(r.customer_name || r.name || '—')}</b></td>
            <td style="max-width:280px">${esc(r.note || '—')}</td>
            <td class="nowrap" style="color:#E8A33D">${starsOf(r.stars)}</td>
            <td>${r.solved ? '<span class="pill ok">اتحلت</span>' : '<span class="pill bad">متحلتش</span>'}</td>
            <td>${esc(r.staff_name || '—')}</td>
            <td class="nowrap">${dt(r.closed_at || r.rated_at)}</td>
            ${mayEdit ? `<td class="row-actions"><button class="btn sm" data-edit="${esc(r.id)}">تعديل</button><button class="btn sm" data-del="${esc(r.id)}">حذف</button></td>` : ''}</tr>`).join('') + '</tbody></table>';
        box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editRating(ROWS.find(r => r.id === b.getAttribute('data-edit'))));
        box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmBox('تحذف التقييم ده؟ الخطوة بتتحفظ في سجل العمليات.', async () => {
          try { await rpc('sm_support_rating_delete', { p_session: b.getAttribute('data-del') }); toast('اتحذف', 'ok'); load(); }
          catch (e) { toast('فشل: ' + errText(e), 'bad'); }
        }, 'حذف التقييم'));
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    function editRating(r) {
      if (!r) return;
      const m = modal({ title: 'تعديل التقييم' });
      m.body.innerHTML = `<div class="field"><label>النجوم</label>${starPicker(Number(r.stars) || 0)}</div>
        <div class="field" style="margin-top:10px"><label>اتحلت المشكلة؟</label>
          <div class="seg" id="solvedSeg"><button data-v="1" class="${r.solved ? 'on' : ''}">اتحلت</button><button data-v="0" class="${!r.solved ? 'on' : ''}">متحلتش</button></div></div>
        <div class="field" style="margin-top:10px"><label>ملاحظة</label><textarea id="rNote" maxlength="500">${esc(r.note || '')}</textarea></div>`;
      const getStars = bindStarPicker(m.body, Number(r.stars) || 0);
      let solved = r.solved ? 1 : 0;
      m.body.querySelector('#solvedSeg').onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        solved = Number(b.dataset.v);
        m.body.querySelectorAll('#solvedSeg button').forEach(x => x.classList.toggle('on', x === b));
      };
      const save = document.createElement('button');
      save.className = 'btn primary'; save.textContent = 'حفظ التعديل';
      save.onclick = async () => {
        const stars = getStars();
        if (!stars) { toast('اختار عدد النجوم'); return; }
        try {
          await rpc('sm_support_rating_update', { p_session: r.id, p_stars: stars, p_solved: !!solved, p_note: m.body.querySelector('#rNote').value || '' });
          m.close(); toast('اتحفظ التعديل', 'ok'); load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      };
      m.foot.prepend(save);
    }
    $('#rRe').onclick = load;
    await load();
  }
};

/* ---------- تقييمات المنتجات ---------- */
VIEWS.prevs = {
  title: 'تقييمات المنتجات',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>تقييمات المنتجات</b><div class="sp"></div>
        <button class="btn primary" id="vAdd">+ إضافة تقييم</button>
        <button class="btn sm" id="vRe">تحديث</button></div><div id="vBody"><div class="empty">جاري التحميل…</div></div></div>`;
    const box = $('#vBody');
    let ROWS = [];
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        ROWS = await rpc('sm_admin_reviews', {}) || [];
        if (!ROWS.length) { box.innerHTML = '<div class="empty">لسه مفيش تقييمات للمنتجات</div>'; return; }
        box.innerHTML = `<table><thead><tr><th>المنتج</th><th>العميل</th><th>النجوم</th><th>النص</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>` +
          ROWS.map(r => `<tr style="${r.hidden ? 'opacity:.55' : ''}"><td>${esc(r.product_name || '—')}</td>
            <td>${esc(r.name || r.customer_name || 'عميل')}</td>
            <td class="nowrap" style="color:#E8A33D">${starsOf(r.stars)}</td>
            <td style="max-width:320px">${esc(r.body || '—')}</td>
            <td class="nowrap">${dt(r.created_at)}</td>
            <td>${r.hidden ? '<span class="pill">مخفي</span>' : '<span class="pill ok">ظاهر</span>'}${r.seeded ? ' <span class="pill info">من الإدارة</span>' : ''}</td>
            <td class="row-actions"><button class="btn sm" data-act="${r.hidden ? 'show' : 'hide'}" data-id="${esc(r.id)}">${r.hidden ? 'إظهار' : 'إخفاء'}</button>
              <button class="btn sm" data-act="delete" data-id="${esc(r.id)}">حذف</button></td></tr>`).join('') + '</tbody></table>';
        box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
          const act = b.getAttribute('data-act'), id = b.getAttribute('data-id');
          const go = async () => {
            try {
              ROWS = await rpc('sm_admin_review_set', { p_id: Number(id), p_action: act }) || [];
              toast(act === 'delete' ? 'اتحذف' : act === 'hide' ? 'اتخفى' : 'ظهر', 'ok'); load();
            } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
          };
          if (act === 'delete') confirmBox('تحذف التقييم ده نهائي؟', go, 'حذف'); else go();
        });
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    $('#vAdd').onclick = async () => {
      let prods = [];
      try { prods = await api('/rest/v1/products?select=id,name&order=name.asc&limit=1000'); } catch (e) { }
      const m = modal({ title: 'إضافة تقييم' });
      m.body.innerHTML = `<div class="field"><label>المنتج</label><select id="pvProd"><option value="">اختار المنتج</option>${(prods || []).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field" style="margin-top:10px"><label>الاسم</label><input id="pvName" maxlength="40" placeholder="مثال: سارة محمد"></div>
        <div class="field" style="margin-top:10px"><label>النجوم</label>${starPicker(5)}</div>
        <div class="field" style="margin-top:10px"><label>نص التقييم (اختياري)</label><textarea id="pvBody" maxlength="500"></textarea></div>`;
      const getStars = bindStarPicker(m.body, 5);
      const save = document.createElement('button');
      save.className = 'btn primary'; save.textContent = 'حفظ';
      save.onclick = async () => {
        const pid = m.body.querySelector('#pvProd').value, name = m.body.querySelector('#pvName').value.trim();
        if (!pid) { toast('اختار المنتج'); return; }
        if (!name) { toast('اكتب الاسم'); return; }
        try {
          ROWS = await rpc('sm_admin_review_add', { p_product: pid, p_name: name, p_stars: getStars(), p_body: m.body.querySelector('#pvBody').value || '' }) || [];
          m.close(); toast('اتضاف التقييم', 'ok'); load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      };
      m.foot.prepend(save);
    };
    $('#vRe').onclick = load;
    await load();
  }
};

/* ---------- سجل العمليات ---------- */
const AUDIT_LABELS = {
  reset_code_issued: 'إصدار كود استرجاع كلمة السر',
  reset_code_redeemed: 'العميل غيّر كلمة السر بالكود',
  ban: 'حظر عميل', unban: 'فك حظر', customer_edit: 'تعديل بيانات عميل',
  phone_approved: 'موافقة على تغيير رقم', phone_rejected: 'رفض تغيير رقم'
};
VIEWS.audit = {
  title: 'سجل العمليات',
  async render(el) {
    el.innerHTML = '<div class="panel"><div class="bar"><b>سجل العمليات</b><div class="sp"></div><button class="btn sm" id="aRe">تحديث</button></div><div id="aBody"><div class="empty">جاري التحميل…</div></div></div>';
    const box = el.querySelector('#aBody');
    if (!box) return;
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const rows = await rpc('admin_audit_log', {}) || [];
        box.innerHTML = rows.length ? `<table><thead><tr><th>العملية</th><th>العميل</th><th>الموظف</th><th>التاريخ</th></tr></thead><tbody>` +
          rows.map(a => `<tr><td>${esc(AUDIT_LABELS[a.action] || a.action || '—')}</td>
            <td>${esc(a.target_name || a.customer_name || '—')}</td>
            <td>${esc(a.actor_email || a.actor_name || '—')}</td>
            <td class="nowrap">${dt(a.created_at)}</td></tr>`).join('') + '</tbody></table>'
          : '<div class="empty">السجل فاضي</div>';
      } catch (e) {
        const m = String(e.message || e);
        box.innerHTML = /owner only/i.test(m)
          ? '<div class="empty">سجل العمليات للمالك بس</div>'
          : `<div class="err-box"><b>مشكلة:</b> ${esc(m)}</div>`;
      }
    }
    const aRe = el.querySelector('#aRe');
    if (aRe) aRe.onclick = load;
    await load();
  }
};

/* ---------- من أين جاء العملاء ---------- */
VIEWS.sources = {
  title: 'من أين جاء العملاء',
  async render(el) {
    el.innerHTML = '<div class="panel"><div class="bar"><b>من أين جاء العملاء</b><div class="sp"></div><button class="btn sm" id="srcRe">تحديث</button></div><div id="srcBody"><div class="empty">جاري التحميل…</div></div></div>';
    const box = $('#srcBody');
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const r = await rpc('admin_customer_sources') || {};
        const counts = r.counts || [], rows = r.rows || [], inv = r.invites || [];
        const total = counts.reduce((a, c) => a + (Number(c.n) || 0), 0);
        box.innerHTML = `<div class="cards" style="margin-bottom:12px">
            <div class="card"><div class="k">عملاء ليهم مصدر</div><div class="v">${total}</div></div>
            <div class="card"><div class="k">مصادر</div><div class="v">${counts.length}</div></div>
            <div class="card"><div class="k">أكتر واحد جاب عملاء</div><div class="v">${inv.length ? esc(inv[0].name) + ' · ' + inv[0].n : '—'}</div></div>
          </div>
          <table><thead><tr><th>المصدر</th><th>عدد العملاء</th><th>النسبة</th></tr></thead><tbody>` +
          (counts.map(c => {
            const pct = total ? Math.round(Number(c.n) * 100 / total) : 0;
            return `<tr><td><b>${esc(c.source)}</b></td><td class="num">${c.n}</td>
              <td><div class="bar-mini"><i style="width:${pct}%"></i><span>${pct}%</span></div></td></tr>`;
          }).join('') || '<tr><td colspan="3" class="muted">مفيش بيانات لسه</td></tr>') + '</tbody></table>' +
          (inv.length ? `<h4 style="margin:16px 0 8px">أكتر ناس جابت عملاء</h4>
            <table><thead><tr><th>الاسم</th><th>عدد العملاء</th></tr></thead><tbody>` +
            inv.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.n}</td></tr>`).join('') + '</tbody></table>' : '') +
          `<h4 style="margin:16px 0 8px">كل عميل جاي منين</h4>
          <table><thead><tr><th>العميل</th><th>الموبايل</th><th>المصدر</th><th>التسجيل</th></tr></thead><tbody>` +
          (rows.map(r2 => `<tr><td><b>${esc(r2.name || 'عميل')}</b></td><td class="mono">${esc(r2.phone || '—')}</td>
            <td>${esc(r2.source || 'غير محدد')}${r2.invited_by_name ? ' · دعوة من ' + esc(r2.invited_by_name) : ''}</td>
            <td class="nowrap">${dt(r2.created_at)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">مفيش عملاء لسه</td></tr>') + '</tbody></table>';
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    $('#srcRe').onclick = load;
    await load();
  }
};

/* ---------- إعدادات المتجر ---------- */

/* ---------- مين يفتح الموقع (قائمة السماح وقت الصيانة) ---------- */
VIEWS.sitegate = {
  title: 'مين يفتح الموقع',
  async render(el) {
    const mayEdit = can('site_manage');
    el.innerHTML = `<div class="panel">
      <div class="bar"><b>مين يفتح الموقع</b><div class="sp"></div><button class="btn sm" id="sgRe">تحديث</button></div>
      <div class="muted" style="font-size:12px;line-height:1.9;margin-bottom:10px">دي القائمة اللي الموقع والتطبيق بيقرواها وقت الصيانة: المسموح لهم بس هما اللي يفتحوا المتجر. الضيف بيتحفظ في نفس قائمة السماح القديمة، فمفيش أي حاجة تانية محتاجة تتظبط.</div>
      ${mayEdit ? '' : '<div class="err-box" style="margin-bottom:10px"><b>قراءة بس:</b> عشان تضيف أو تشيل حد محتاج صلاحية site_manage.</div>'}
      <div class="field"><label>دوّر بالاسم أو اليوزر أو رقم الموبايل</label>
        <input id="sgQ" placeholder="0111 أو 1116 أو 201116610005 أو zizi أو جزء من الاسم" autocomplete="off">
        <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">جزء من الرقم كفاية، والصفر اللي في الأول وكود البلد مش مهمين.</small></div>
      <div id="sgResults"></div>
      <div class="sec-div"><span>المسموح لهم حاليًا</span></div>
      <div id="sgList"><div class="empty">جاري التحميل…</div></div>
    </div>`;

    const listBox = $('#sgList');
    const resBox = $('#sgResults');
    let q = '';

    function groupRows(rows) {
      const g = new Map();
      (rows || []).forEach(r => {
        const k = r.user_id || ('ident:' + r.ident);
        if (!g.has(k)) g.set(k, { user_id: r.user_id, name: r.name, username: r.username, phone: r.phone, email: r.email, banned: r.banned, idents: [] });
        g.get(k).idents.push(r.ident);
      });
      return Array.from(g.values());
    }

    async function load() {
      listBox.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const rows = await rpc('admin_site_allow_list', {});
        const groups = groupRows(rows);
        if (!groups.length) {
          listBox.innerHTML = '<div class="empty">مفيش حد مسموح له دلوقتي — لو المتجر مقفول، محدش هيقدر يفتحه.</div>';
          return;
        }
        listBox.innerHTML = '<table><thead><tr><th>العميل</th><th>الرقم / اليوزر</th><th></th></tr></thead><tbody>' +
          groups.map(g => {
            const nm = g.name || 'مش متطابق مع عميل';
            const sub = [g.phone, g.username ? '@' + g.username : null].filter(Boolean).join(' · ');
            return `<tr>
              <td>${esc(nm)}${g.banned ? ' <span class="pill bad">محظور</span>' : ''}${g.user_id ? '' : ' <span class="pill warn">مش لاقي العميل</span>'}</td>
              <td class="mono" style="direction:ltr;font-size:12px">${g.idents.map(i => esc(i)).join('<br>')}${sub ? `<div class="muted" style="direction:rtl">${esc(sub)}</div>` : ''}</td>
              <td class="row-actions">${mayEdit ? `<button class="btn sm" data-rm="${esc(JSON.stringify(g.idents))}" data-nm="${esc(nm)}">إزالة</button>` : ''}</td></tr>`;
          }).join('') + '</tbody></table>';
        listBox.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
          const idents = JSON.parse(b.getAttribute('data-rm'));
          const nm = b.getAttribute('data-nm') || idents[0] || '';
          confirmBox('تشيل «' + nm + '» من المسموح لهم؟ مش هيقدر يفتح الموقع وهو مقفول.', async () => {
            try {
              await rpc('admin_site_allow_remove', { p_idents: idents });
              toast('اتشال من القائمة'); load(); if (q) search(q);
            } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
          }, 'إزالة');
        });
      } catch (e) { listBox.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }

    async function search(term) {
      q = term;
      if (!term) { resBox.innerHTML = ''; return; }
      resBox.innerHTML = '<div class="empty">بندور…</div>';
      try {
        const rows = await rpc('admin_site_allow_search', { p_q: term });
        if (!rows || !rows.length) {
          resBox.innerHTML = `<div class="empty">مفيش عميل مطابق لـ«${esc(term)}» — جرّب جزء من الرقم أو اليوزر أو الاسم.</div>`;
          return;
        }
        resBox.innerHTML = `<div class="panel" style="margin-top:10px"><table><thead><tr><th>العميل</th><th>الرقم / اليوزر</th><th></th></tr></thead><tbody>` +
          rows.map(r => {
            const sub = [r.phone, r.username ? '@' + r.username : null, r.email].filter(Boolean).join(' · ');
            return `<tr><td>${esc(r.name || '—')}${r.banned ? ' <span class="pill bad">محظور</span>' : ''}</td>
              <td class="mono" style="direction:ltr;font-size:12px">${esc(sub || '—')}</td>
              <td class="row-actions">${r.allowed
                ? '<span class="pill ok">مسموح بالفعل</span>'
                : (mayEdit ? `<button class="btn sm primary" data-add="${esc(r.user_id)}">إضافة</button>` : '')}</td></tr>`;
          }).join('') + '</tbody></table></div>';
        resBox.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
          b.disabled = true;
          try {
            const r = await rpc('admin_site_allow_add', { p_user: b.getAttribute('data-add') });
            toast((r && r.already) ? 'العميل ده مسموح له بالفعل' : ((r && r.name ? r.name : 'العميل') + ' بقى مسموح له يفتح الموقع'));
            load(); search(q);
          } catch (e) { toast('فشل: ' + errText(e), 'bad'); b.disabled = false; }
        });
      } catch (e) { resBox.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }

    $('#sgQ').oninput = () => {
      clearTimeout(window.__sgT);
      const v = $('#sgQ').value.trim();
      window.__sgT = setTimeout(() => search(v), 320);
    };
    $('#sgRe').onclick = () => { load(); if (q) search(q); };
    load();
  }
};

VIEWS.settings = {
  title: 'إعدادات المتجر',
  async render(el) {
    el.innerHTML = '<div class="panel"><div class="bar"><b>إعدادات المتجر</b><div class="sp"></div><button class="btn sm" id="stRe">تحديث</button></div><div id="stBody"><div class="empty">جاري التحميل…</div></div></div>';
    const box = $('#stBody');
    const mayEdit = can('settings_edit');
    let CUR = {};
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const rows = await api('/rest/v1/settings?select=key,value&key=eq.store');
        CUR = (rows && rows[0] && rows[0].value) || {};
        const allowLines = Array.isArray(CUR.allow) ? CUR.allow.join('\n')
          : String(CUR.allow || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean).join('\n');
        const tagLines = Array.isArray(CUR.hashtags) ? CUR.hashtags.join('\n')
          : String(CUR.hashtags || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean).join('\n');
        let retLocal = '';
        if (CUR.return_at) {
          const d0 = new Date(CUR.return_at);
          if (!isNaN(d0.getTime())) {
            const p2 = n => String(n).padStart(2, '0');
            retLocal = d0.getFullYear() + '-' + p2(d0.getMonth() + 1) + '-' + p2(d0.getDate()) + 'T' + p2(d0.getHours()) + ':' + p2(d0.getMinutes());
          }
        }
        box.innerHTML = `<div class="grid2">
            <div class="field"><label>رقم واتساب الطلبات</label><input id="sWa" inputmode="tel" value="${esc(CUR.wa || '')}" ${mayEdit ? '' : 'disabled'}></div>
            <div class="field"><label>الخط الساخن</label><input id="sPhone" inputmode="tel" value="${esc(CUR.phone || '')}" ${mayEdit ? '' : 'disabled'}></div>
          </div>
          <div class="field" style="margin-top:10px"><label>العنوان</label><input id="sAddr" value="${esc(CUR.addr || '')}" ${mayEdit ? '' : 'disabled'}></div>
          <div class="field" style="margin-top:10px"><label>إيميل الإدارة (مالك)</label><input id="sMail" value="${esc(CUR.mail || '')}" disabled></div>
          <div class="openrow" style="margin-top:14px">
            <div><b>المتجر شغال</b><div class="muted" style="font-size:11.5px">لو مقفول، العملاء يشوفوا رسالة إغلاق</div></div>
            <label class="chk"><input type="checkbox" id="sOpen" ${CUR.open !== false ? 'checked' : ''} ${mayEdit ? '' : 'disabled'}> ${CUR.open !== false ? 'مفتوح' : 'مقفول'}</label>
          </div>
          <div class="sec-div"><span>صفحة الصيانة</span></div>
          <div class="field"><label>عنوان صفحة الصيانة</label><input id="sMtTitle" value="${esc(CUR.mt_title || '')}" placeholder="مثال: المتجر مغلق مؤقتًا" ${mayEdit ? '' : 'disabled'}></div>
          <div class="field" style="margin-top:10px"><label>رسالة الصيانة</label><textarea id="sMtMsg" rows="3" placeholder="النص اللي العميل هيقراه وهو بيفتح الموقع أو التطبيق" ${mayEdit ? '' : 'disabled'}>${esc(CUR.mt_msg || '')}</textarea></div>
          <div class="field" style="margin-top:10px"><label>حسابات مسموح لها وقت الصيانة</label>
            <textarea id="sAllow" rows="4" dir="ltr" placeholder="اسم@مثال.com&#10;01234567890&#10;username" ${mayEdit ? '' : 'disabled'}>${esc(allowLines)}</textarea>
            <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">إيميل أو رقم تليفون أو يوزر — سطر لكل واحد. دول بس اللي هيقدروا يفتحوا الموقع والتطبيق والمتجر مقفول.</small></div>
          <div class="sec-div"><span>الفوتر والنصوص</span></div>
          <div class="field"><label>نص الحقوق (فوتر الموقع)</label><input id="sCopy" value="${esc(CUR.copy_text || '')}" placeholder="© {year} شومصر — جميع الحقوق محفوظة" ${mayEdit ? '' : 'disabled'}>
            <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">اكتب {year} في أي مكان وهيتبدّل بالسنة لوحدها.</small></div>
          <div class="field" style="margin-top:10px"><label>هاشتاجات شريط الفوتر</label>
            <textarea id="sTags" rows="4" placeholder="مطابع في الجيزة&#10;بوكسات كرتون&#10;تغليف" ${mayEdit ? '' : 'disabled'}>${esc(tagLines)}</textarea>
            <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">كل هاشتاج في سطر — الكود بيحط علامة # والفاصل بينهم لوحده. سيبها فاضية وترجع القايمة الافتراضية.</small></div>
          <div class="field" style="margin-top:10px"><label>جملة البحث (تحت الشريط)</label><input id="sSeo" value="${esc(CUR.seo_line || '')}" placeholder="تغليف وطباعة ودعاية في الجيزة" ${mayEdit ? '' : 'disabled'}>
            <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">سطر صغير تحت الشريط لتحسين الظهور في جوجل. سيبها فاضية وترجع الافتراضية.</small></div>
          <div class="sec-div"><span>عدّاد وقت الرجوع</span></div>
          <div class="field"><label>وقت الرجوع</label><input id="sReturn" type="datetime-local" dir="ltr" value="${esc(retLocal)}" ${mayEdit ? '' : 'disabled'}>
            <small class="muted" style="display:block;margin-top:5px;font-size:11.5px">لو مليان، صفحة الصيانة تعرض عدّاد تنازلي وتفتح الموقع لوحدها لما يوصل صفر. سيبها فاضية لو مش عايز عدّاد.</small></div>
          ${mayEdit ? '<div style="margin-top:16px"><button class="btn primary" id="sSave">حفظ الإعدادات</button></div>'
            : '<div class="err-box" style="margin-top:14px;background:#fdf8ec;border-color:#f0d9a8;color:#7a5200">حسابك مش عنده صلاحية <b>settings_edit</b> — بتشوف القيم بس.</div>'}`;
        if (mayEdit) {
          const cb = box.querySelector('#sOpen');
          cb.onchange = () => { cb.parentNode.lastChild.textContent = ' ' + (cb.checked ? 'مفتوح' : 'مقفول'); };
          box.querySelector('#sSave').onclick = async () => {
            const allowList = box.querySelector('#sAllow').value.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
            const value = Object.assign({}, CUR, {
              wa: box.querySelector('#sWa').value.trim(),
              phone: box.querySelector('#sPhone').value.trim(),
              addr: box.querySelector('#sAddr').value.trim(),
              mail: CUR.mail || '',
              open: box.querySelector('#sOpen').checked,
              mt_title: box.querySelector('#sMtTitle').value.trim(),
              mt_msg: box.querySelector('#sMtMsg').value.trim(),
              allow: allowList,
              copy_text: box.querySelector('#sCopy').value.trim(),
              hashtags: box.querySelector('#sTags').value.split(/[\n,]+/).map(x => x.trim()).filter(Boolean),
              seo_line: box.querySelector('#sSeo').value.trim(),
              return_at: (function () {
                const rv = box.querySelector('#sReturn').value;
                if (!rv) return '';
                const rd = new Date(rv);
                return isNaN(rd.getTime()) ? '' : rd.toISOString();
              })()
            });
            try {
              await api('/rest/v1/settings?on_conflict=key', {
                method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
                body: { key: 'store', value, updated_at: new Date().toISOString() }
              });
              toast('الإعدادات اتحفظت', 'ok'); siteBuildFlag('settings', 'store', Object.keys(value || {})); load();
            } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
          };
        }
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    $('#stRe').onclick = load;
    await load();
  }
};
