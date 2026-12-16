/* ShowMasr admin panel — «الإدارة»: نفس ركن الإدارة اللي في لوحة التطبيق */
const MORE_ITEMS = [
  { id: 'customers', t: 'العملاء', s: 'بيانات العملاء، الحظر، الطلبات المعلقة', perm: 'customers_view' },
  { id: 'support', t: 'طلبات الدعم', s: 'رسائل العملاء والرد عليها', perm: 'support_reply', badge: 'support' },
  { id: 'ratings', t: 'التقييمات', s: 'تقييم العملاء لخدمة الدعم', perm: 'support_reply' },
  { id: 'prevs', t: 'تقييمات المنتجات', s: 'تقييمات المنتجات اللي بتظهر للعميل', perm: 'products_edit' },
  { id: 'audit', t: 'سجل العمليات', s: 'اللي اتعمل على العملاء والبيانات', perm: null },
  { id: 'staff', t: 'الموظفين والصلاحيات', s: 'إضافة موظف وتحديد صلاحياته', perm: 'staff_manage' },
  { id: 'reports', t: 'التقارير', s: 'أرقام المتجر والطلبات', perm: 'orders_view' },
  { id: 'ads', t: 'الإعلانات', s: 'بانرات الموقع والتطبيق', perm: 'products_edit' },
  { id: 'platforms', t: 'المنصات', s: 'منصات التواصل الظاهرة', perm: 'products_edit' }
];

VIEWS.more = {
  title: 'الإدارة',
  async render(el) {
    const items = MORE_ITEMS.filter(i => (!i.perm || can(i.perm)) && (i.id !== 'audit' || S.role === 'owner'));
    el.innerHTML = `<div class="panel"><div class="bar"><b>الإدارة</b><div class="sp"></div>
        <span class="muted" style="font-size:12px">نفس أقسام لوحة التطبيق</span></div>
      <div class="mgrid">${items.map(i => `<a class="mrow" href="#/${i.id}">
        <span class="mic">${icoFor(i.id)}</span>
        <span class="mmain"><span class="mt">${esc(i.t)}${i.badge === 'support' && SUPPORT_UNREAD ? ` <span class="pill bad">${SUPPORT_UNREAD}</span>` : ''}</span>
        <span class="ms">${esc(i.s)}</span></span>
        <span class="mch">›</span></a>`).join('')}</div></div>`;
  }
};

function icoFor(id) {
  const s = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const map = {
    customers: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 20c1.2-3.6 3.9-5.4 7.2-5.4s6 1.8 7.2 5.4"/></svg>`,
    support: `<svg viewBox="0 0 24 24" ${s}><path d="M20 12.5c0 3.6-3.6 6.5-8 6.5-1 0-2-.2-2.9-.5L4.5 20l1.2-3.2C4.6 15.6 4 14.1 4 12.5 4 8.9 7.6 6 12 6s8 2.9 8 6.5z"/></svg>`,
    ratings: `<svg viewBox="0 0 24 24" ${s}><path d="M12 3.8l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>`,
    prevs: `<svg viewBox="0 0 24 24" ${s}><path d="M20 12.6 12.6 20 4.2 11.6V4.2h7.4z"/><circle cx="8.4" cy="8.4" r="1.3"/></svg>`,
    audit: `<svg viewBox="0 0 24 24" ${s}><path d="M6 3.5h9l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M9 12h6M9 16h4"/></svg>`,
    staff: `<svg viewBox="0 0 24 24" ${s}><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.9-3 3-4.6 5.5-4.6s4.6 1.6 5.5 4.6"/><path d="M17 8v6M14 11h6"/></svg>`,
    reports: `<svg viewBox="0 0 24 24" ${s}><path d="M4 19V5M4 19h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/></svg>`,
    ads: `<svg viewBox="0 0 24 24" ${s}><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M8 11h5M8 14.5h8"/></svg>`,
    platforms: `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 2.5 14.1 0 17M12 3.5c-2.5 2.4-2.5 14.1 0 17"/></svg>`
  };
  return map[id] || '';
}

/* ---------- helper: stars ---------- */
const starsOf = (n) => '★★★★★'.slice(0, Math.max(0, Math.min(5, Number(n) || 0))) + '☆☆☆☆☆'.slice(0, 5 - Math.max(0, Math.min(5, Number(n) || 0)));

/* ---------- التقييمات (خدمة الدعم) ---------- */
VIEWS.ratings = {
  title: 'التقييمات',
  async render(el) {
    el.innerHTML = '<div class="panel"><div class="bar"><b>تقييمات خدمة الدعم</b><div class="sp"></div><button class="btn sm" id="rRe">تحديث</button></div><div id="rBody"><div class="empty">جاري التحميل…</div></div></div>';
    const box = $('#rBody');
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const all = await rpc('sm_support_ratings', { p_limit: 200 }) || [];
        const rows = all.filter(r => r.rated_at);
        if (!rows.length) { box.innerHTML = '<div class="empty">لسه مفيش تقييمات للدعم</div>'; return; }
        const avg = rows.reduce((a, r) => a + (Number(r.stars) || 0), 0) / rows.length;
        box.innerHTML = `<div class="cards" style="margin-bottom:12px">
            <div class="card"><div class="k">متوسط التقييم</div><div class="v">${avg.toFixed(1)}</div></div>
            <div class="card"><div class="k">محادثات مقيّمة</div><div class="v">${rows.length}</div></div>
          </div>
          <table><thead><tr><th>العميل</th><th>النجوم</th><th>الرد</th><th>الموظف</th><th>التاريخ</th></tr></thead><tbody>` +
          rows.map(r => `<tr><td>${esc(r.name || r.customer_name || r.user_name || '—')}</td>
            <td class="nowrap" style="color:#E8A33D">${starsOf(r.stars)}</td>
            <td>${esc(r.comment || r.note || '—')}</td>
            <td>${esc(r.staff_name || r.responder || '—')}</td>
            <td class="nowrap">${dt(r.rated_at)}</td></tr>`).join('') + '</tbody></table>';
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    $('#rRe').onclick = load;
    await load();
  }
};

/* ---------- تقييمات المنتجات ---------- */
VIEWS.prevs = {
  title: 'تقييمات المنتجات',
  async render(el) {
    el.innerHTML = '<div class="panel"><div class="bar"><b>تقييمات المنتجات</b><div class="sp"></div><button class="btn sm" id="vRe">تحديث</button></div><div id="vBody"><div class="empty">جاري التحميل…</div></div></div>';
    const box = $('#vBody');
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const rows = await rpc('sm_admin_reviews', {}) || [];
        box.innerHTML = rows.length ? `<table><thead><tr><th>المنتج</th><th>العميل</th><th>النجوم</th><th>النص</th><th>التاريخ</th></tr></thead><tbody>` +
          rows.map(r => `<tr><td>${esc(r.product_name || r.product || r.name || '—')}</td>
            <td>${esc(r.customer_name || r.user_name || '—')}</td>
            <td class="nowrap" style="color:#E8A33D">${starsOf(r.stars)}</td>
            <td>${esc(r.body || r.text || r.comment || '—')}</td>
            <td class="nowrap">${dt(r.created_at || r.at)}</td></tr>`).join('') + '</tbody></table>'
          : '<div class="empty">لسه مفيش تقييمات للمنتجات</div>';
      } catch (e) { box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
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
    const box = $('#aBody');
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        const rows = await rpc('admin_audit_log', {}) || [];
        box.innerHTML = rows.length ? `<table><thead><tr><th>العملية</th><th>العميل</th><th>الموظف</th><th>التاريخ</th></tr></thead><tbody>` +
          rows.map(a => `<tr><td>${esc(AUDIT_LABELS[a.action] || a.action || '—')}</td>
            <td>${esc(a.customer_name || a.user_name || a.target || '—')}</td>
            <td>${esc(a.actor_name || a.by || '—')}</td>
            <td class="nowrap">${dt(a.created_at)}</td></tr>`).join('') + '</tbody></table>'
          : '<div class="empty">السجل فاضي</div>';
      } catch (e) {
        const m = String(e.message || e);
        box.innerHTML = /owner only/i.test(m)
          ? '<div class="empty">سجل العمليات للمالك بس</div>'
          : `<div class="err-box"><b>مشكلة:</b> ${esc(m)}</div>`;
      }
    }
    $('#aRe').onclick = load;
    await load();
  }
};
