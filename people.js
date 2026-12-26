/* ShowMasr admin panel — people: customers list + CSV export, staff & permissions */

/* نفس أسماء الصلاحيات والأدوار اللي في تطبيق الإدارة — عشان أي تعديل من هنا يبان هناك والعكس */
const PERMS = {
  orders_view: 'عرض الطلبات',
  orders_update: 'تحديث حالة الطلبات',
  products_edit: 'إضافة وتعديل المنتجات',
  prices_edit: 'تعديل الأسعار',
  customers_view: 'عرض بيانات العملاء',
  customers_contact: 'بيانات تواصل العملاء (موبايل وعنوان)',
  customers_edit: 'تعديل بيانات العملاء والموافقة على تغيير الرقم',
  customers_ban: 'حظر العملاء',
  customers_reset_pw: 'إصدار كود استرجاع كلمة السر',
  settings_edit: 'تعديل إعدادات المتجر',
  staff_manage: 'إدارة الموظفين والصلاحيات',
  support_reply: 'الرد على الدعم',
  support_ratings_edit: 'تعديل وحذف تقييمات الدعم',
  support_initiate: 'بدء محادثة مع العميل',
  orders_create: 'إنشاء طلبات جديدة',
  orders_cancel: 'إلغاء الطلبات',
  orders_delete: 'حذف الطلبات',
  posts_manage: 'كتابة وإدارة المقالات',
  site_manage: 'إدارة محتوى الموقع',
  site_dev: 'أدوات تطوير الموقع'
};
const ROLES = {
  owner: { name: 'مالك', desc: 'تحكم كامل في كل حاجة', perms: '*' },
  manager: { name: 'مدير', desc: 'تشغيل المتجر والمنتجات والعملاء', perms: ['orders_view', 'orders_update', 'products_edit', 'prices_edit', 'customers_view', 'support_reply'] },
  shipping: { name: 'شحن وتوصيل', desc: 'الطلبات الجاهزة + موبايل وعنوان العميل للتسليم', perms: ['orders_view', 'orders_update', 'customers_contact'] },
  ops: { name: 'تشغيل', desc: 'متابعة الطلبات وتحديث حالتها بس', perms: ['orders_view', 'orders_update'] },
  viewer: { name: 'مشاهدة', desc: 'يشوف الطلبات من غير أي تعديل', perms: ['orders_view'] }
};
const STAFF_ROLE_CHOICES = ['manager', 'shipping', 'ops', 'viewer'];

/* ---------- CSV ---------- */
function csvCell(v) {
  const s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function isoDate(s) {
  if (!s) return '';
  const d = new Date(s);
  if (isNaN(d)) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function downloadBlob(name, text) {
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function customersToCsv(rows) {
  const head = ['الاسم', 'الموبايل', 'الإيميل', 'تاريخ التسجيل', 'عدد الطلبات'];
  const lines = [head.map(csvCell).join(',')];
  rows.forEach(c => lines.push([
    c.name || c.username || '',
    c.phone || '',
    c.email || '',
    isoDate(c.created_at),
    Number(c.orders_count) || 0
  ].map(csvCell).join(',')));
  return lines.join('\r\n');
}

/* ---------- customers ---------- */
let CUSTS = [];

VIEWS.customers = {
  title: 'العملاء',
  async render(el) {
    const hasContact = can('customers_contact');
    el.innerHTML = `<div class="panel">
      <div class="bar">
        <b>العملاء المسجلين</b>
        <div class="sp"></div>
        <input id="cQ" placeholder="بحث بالاسم أو الموبايل أو الإيميل" style="max-width:260px">
        <button class="btn sm" id="cReload">تحديث</button>
        <button class="btn sm" id="cPhoneReq">طلبات تغيير الموبايل</button>
        <button class="btn sm primary" id="cExport">تصدير CSV</button>
      </div>
      ${hasContact ? '' : `<div class="err-box" style="margin:0 0 10px">بيانات التواصل (موبايل/إيميل) مخفية عن حسابك — محتاج صلاحية «بيانات تواصل العملاء». التصدير بموبايلات فاضية مش هيفيد.</div>`}
      <div id="cBody"><div class="empty">جاري التحميل…</div></div>
    </div>`;

    async function load() {
      const box = $('#cBody');
      /* كاش سريع: الصفحة تفتح بالبيانات المحفوظة فورًا، وبعدين تتحدّث في الخلفية */
      let painted = false;
      try {
        const cached = JSON.parse(sessionStorage.getItem('sm_pcache:customers') || 'null');
        if (cached && cached.length) { CUSTS = cached; draw(); painted = true; }
      } catch (e) { }
      if (!painted) box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        CUSTS = await rpc('admin_list_customers', {}) || [];
        try { sessionStorage.setItem('sm_pcache:customers', JSON.stringify(CUSTS)); } catch (e) { }
        draw();
      } catch (e) { if (!painted) box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    function draw() {
      const q = ($('#cQ').value || '').trim().toLowerCase();
      const rows = CUSTS.filter(c => !q || [c.name, c.username, c.phone, c.email].join(' ').toLowerCase().indexOf(q) >= 0);
      $('#cBody').innerHTML = rows.length ? `<div class="muted" style="margin:0 0 8px;font-size:12px">${rows.length} عميل${rows.length !== CUSTS.length ? ' (من ' + CUSTS.length + ')' : ''}</div>
        <table><thead><tr><th>العميل</th><th>الموبايل</th><th>الإيميل</th><th>المحافظة</th><th>طلبات</th><th>إجمالي</th><th>التسجيل</th><th>الحالة</th><th></th></tr></thead><tbody>` +
        rows.map(c => `<tr>
          <td><b>${esc(c.name || '—')}</b>${c.username ? `<div class="muted" style="font-size:11.5px">${esc(c.username)}</div>` : ''}</td>
          <td class="nowrap mono">${c.phone ? esc(c.phone) : '<span class="muted">—</span>'}</td>
          <td class="nowrap">${c.email ? esc(c.email) : '<span class="muted">—</span>'}</td>
          <td>${esc(c.governorate || '—')}</td>
          <td>${Number(c.orders_count) || 0}</td>
          <td>${money(c.orders_total)}</td>
          <td class="nowrap">${dOnly(c.created_at)}</td>
          <td>${c.banned ? '<span class="pill bad">محظور</span>' : '<span class="pill ok">نشط</span>'}</td>
          <td class="row-actions"><button class="btn sm" data-view="${esc(c.id || c.user_id)}">تفاصيل</button></td>
        </tr>`).join('') + '</tbody></table>'
        : '<div class="empty">مفيش عملاء مطابقين</div>';
      $('#cBody').querySelectorAll('[data-view]').forEach(b => b.onclick = () => customerCard(CUSTS.find(x => String(x.id || x.user_id) === b.getAttribute('data-view'))));
    }

    /* تعديل بيانات العميل: الإيميل/اليوزر/الموبايل/الاسم — عبر admin_update_customer_v2 (نفس دالة تطبيق الإدارة) */
    function editCustomer(c) {
      const uid = c.id || c.user_id;
      const m = modal({ title: 'تعديل بيانات العميل', wide: true });
      m.body.innerHTML = `
        <div class="field"><label>الاسم</label><input id="ecName" value="${esc(c.name || '')}"></div>
        <div class="field"><label>اسم المستخدم</label><input id="ecUser" dir="ltr" value="${esc(c.username || '')}" placeholder="ahmed.ali"></div>
        <div class="field"><label>الموبايل</label><input id="ecPhone" dir="ltr" inputmode="tel" value="${esc(c.phone || '')}" placeholder="01xxxxxxxxx"></div>
        <div class="field"><label>الإيميل</label><input id="ecMail" dir="ltr" type="email" value="${esc(c.email || '')}" placeholder="name@example.com"></div>
        <p class="muted" style="font-size:12px;margin:8px 0 0">التعديل بيتم على الحساب نفسه (بيغيّر بيانات الدخول) مش على العرض بس، وبيتسجل في سجل التغييرات باسمك.</p>
        <div id="ecMsg" style="margin-top:8px;font-size:13px"></div>
        <div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" id="ecSave">حفظ التعديل</button><button class="btn" id="ecCancel">إلغاء</button></div>`;
      const msgEl = m.body.querySelector('#ecMsg');
      m.body.querySelector('#ecCancel').onclick = m.close;
      const save = m.body.querySelector('#ecSave');
      save.onclick = async () => {
        msgEl.textContent = ''; msgEl.style.color = '';
        const name = (m.body.querySelector('#ecName').value || '').trim();
        const username = (m.body.querySelector('#ecUser').value || '').trim().toLowerCase();
        const phone = (m.body.querySelector('#ecPhone').value || '').trim();
        const email = (m.body.querySelector('#ecMail').value || '').trim().toLowerCase();
        save.disabled = true; const old = save.textContent; save.textContent = 'بيتحفظ…';
        try {
          await rpc('admin_update_customer_v2', { p_user: uid, p_name: name, p_username: username, p_phone: phone, p_email: email });
          toast('تم حفظ بيانات العميل ✓', 'ok');
          m.close();
          /* الصف بيتحدّث في الجدول فورًا من غير reload، والتحديث الكامل بيجري في الخلفية */
          const row = CUSTS.find(x => String(x.id || x.user_id) === String(uid));
          if (row) { row.name = name; row.username = username; row.phone = phone; row.email = email; draw(); }
          if (typeof load === 'function') { try { load(); } catch (e) { } }
        } catch (e) {
          const t = String((e && (e.raw || e.message)) || e || '') + ' | ' + String((e && e.message) || '');
          let ar = 'حصلت مشكلة — جرّب تاني';
          if (/username taken/i.test(t)) ar = 'اسم المستخدم ده محجوز — اختار غيره';
          else if (/phone taken/i.test(t)) ar = 'الرقم ده مستخدم لحساب تاني';
          else if (/email taken/i.test(t)) ar = 'الإيميل ده مستخدم لحساب تاني';
          else if (/bad username/i.test(t)) ar = 'اسم المستخدم لازم يبدأ بحرف إنجليزي، من 3 لـ20، حروف وأرقام ونقطة أو شرطة بس';
          else if (/bad phone/i.test(t)) ar = 'رقم الموبايل لازم 11 رقم ويبدأ بـ01';
          else if (/bad email/i.test(t)) ar = 'صيغة الإيميل مش صحيحة';
          else if (/name required/i.test(t)) ar = 'الاسم مطلوب';
          else if (/forbidden/i.test(t)) ar = 'مش عندك صلاحية تعديل بيانات العملاء';
          else if (/not a customer/i.test(t)) ar = 'الحساب ده مش عميل';
          else if (/identity banned/i.test(t)) ar = 'الحساب محجوب — لازم يفك الحجب الأول';
          msgEl.style.color = '#C0390F'; msgEl.textContent = ar;
        } finally { save.disabled = false; save.textContent = old; }
      };
    }
    /* كارت العميل: بياناته + طلباته — للعرض بس، مفيش أي تعديل */
    async function customerCard(c) {
      if (!c) return;
      const m = modal({ title: 'بيانات العميل', wide: true });
      const canSeeContact = can('customers_contact');
      const uid = c.id || c.user_id;
      const _avk = await custAvatarKey(uid);
      m.body.innerHTML = `<div class="cards" style="margin-bottom:10px">
          <div class="card"><div class="k">الطلبات</div><div class="v">${Number(c.orders_count) || 0}</div></div>
          <div class="card"><div class="k">إجمالي الطلبات</div><div class="v">${money(c.orders_total)}</div></div>
          <div class="card"><div class="k">الحالة</div><div class="v" style="font-size:15px">${c.banned ? 'محظور' : 'نشط'}</div></div>
        </div>
        <table><tbody>
          <tr><th style="width:150px">الاسم</th><td><span style="display:inline-flex;align-items:center;gap:8px">${avCircle(_avk, c.name)}<b>${esc(c.name || '—')}</b></span></td></tr>
          <tr><th>اسم المستخدم</th><td class="mono">${esc(c.username || '—')}</td></tr>
          <tr><th>الموبايل</th><td class="mono">${canSeeContact ? esc(c.phone || '—') : '<span class="muted">مخفي — محتاج صلاحية بيانات التواصل</span>'}</td></tr>
          <tr><th>الإيميل</th><td>${canSeeContact ? esc(c.email || '—') : '<span class="muted">مخفي</span>'}</td></tr>
          <tr><th>المحافظة</th><td>${esc(c.governorate || '—')}</td></tr>
          <tr><th>تاريخ التسجيل</th><td>${dt(c.created_at)}</td></tr>
          <tr><th>الكود</th><td class="mono">${esc(uid || '—')}</td></tr>
        </tbody></table>
        <h4 style="margin:16px 0 8px">طلباته</h4><div id="ccOrders"><div class="empty">جاري التحميل…</div></div>`;
      if (can('customers_edit') && canSeeContact) {
        const eb = document.createElement('button');
        eb.className = 'btn primary'; eb.textContent = 'تعديل البيانات';
        eb.style.marginTop = '12px';
        eb.onclick = () => editCustomer(c);
        const h4 = m.body.querySelector('h4');
        if (h4) m.body.insertBefore(eb, h4); else m.body.appendChild(eb);
      }
      if (can('customers_view') || can('support_reply')) {
        const att = document.createElement('div');
        att.style.cssText = 'margin-top:12px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;background:#fafafa';
        att.innerHTML = '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px"><input type="checkbox" id="ccAttach" style="width:16px;height:16px"><span><b>السماح بإرفاق صور في الدعم</b></span></label>' +
          '<div class="muted" style="font-size:11.5px;margin-top:4px">مقفول افتراضيًا لكل العملاء. افتحه للعميل ده بس لو محتاج يبعت صور.</div>';
        const h4a = m.body.querySelector('h4');
        if (h4a) m.body.insertBefore(att, h4a); else m.body.appendChild(att);
        const cb = att.querySelector('#ccAttach');
        api('/rest/v1/profiles?select=support_attach&id=eq.' + encodeURIComponent(uid)).then(rows => {
          cb.checked = !!(rows && rows[0] && rows[0].support_attach);
        }).catch(() => { });
        cb.onchange = async () => {
          const want = cb.checked; cb.disabled = true;
          try {
            await rpc('admin_set_support_attach', { p_user: uid, p_on: want });
            toast(want ? 'المرفقات اتفتحت للعميل ✓' : 'المرفقات اتقفلت ✓', 'ok');
          } catch (e) { cb.checked = !want; toast('مش قادر أغيّر صلاحية المرفقات', 'bad'); }
          finally { cb.disabled = false; }
        };
      }
      if (can('customers_edit')) {
        const db = document.createElement('button');
        db.className = 'btn'; db.textContent = 'حذف الحساب';
        db.style.cssText = 'margin-top:12px;margin-inline-start:8px;color:#b42318;border-color:#fda29b';
        db.onclick = () => confirmBox('حذف حساب «' + (c.name || c.username || uid) + '» نهائيًا؟ بيتشال من auth ومن بيانات الحساب، والطلبات بتفضل زي ما هي.', async () => {
          try {
            await api('/rest/v1/rpc/admin_delete_customer_strict', { method: 'POST', body: { p_user_id: uid } });
            toast('اتحذف الحساب', 'ok');
            try { if (typeof m.close === 'function') m.close(); } catch (e) {}
            load();
          } catch (e) { toast('الحذف فشل: ' + (e.message || e), 'bad'); }
        });
        const h4b = m.body.querySelector('h4');
        if (h4b) m.body.insertBefore(db, h4b); else m.body.appendChild(db);
      }
      const box = m.body.querySelector('#ccOrders');
      if (!can('orders_view')) { box.innerHTML = '<div class="empty">محتاج صلاحية عرض الطلبات</div>'; return; }
      try {
        const rows = await api('/rest/v1/orders?select=id,status,item_count,est_price,subtotal,created_at&user_id=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=20') || [];
        box.innerHTML = rows.length ? `<table><thead><tr><th>الطلب</th><th>الحالة</th><th>القطع</th><th>القيمة</th><th>التاريخ</th></tr></thead><tbody>` +
          rows.map(o => `<tr><td class="mono">${esc(o.id)}</td><td>${stPill(o.status)}</td>
            <td class="num">${o.item_count == null ? '—' : o.item_count}</td>
            <td class="num">${money(o.est_price || o.subtotal || 0)}</td>
            <td class="nowrap">${dt(o.created_at)}</td></tr>`).join('') + '</tbody></table>'
          : '<div class="empty">مفيش طلبات للعميل ده</div>';
      } catch (e) { box.innerHTML = `<div class="err-box">${esc(e.message || e)}</div>`; }
    }

    /* طلبات تغيير الموبايل: العميل بيطلب من الموقع/التطبيق، والموافقة هنا بتغيّر الرقم فعليًا */
    const phoneReqModal = async () => {
      const m = modal({ title: 'طلبات تغيير الموبايل', wide: true });
      m.body.innerHTML = '<div class="empty">جاري التحميل…</div>';
      const paint = async () => {
        try {
          const rows = await rpc('admin_list_phone_requests', {}) || [];
          if (!rows.length) { m.body.innerHTML = '<div class="empty">مفيش طلبات معلّقة</div>'; return; }
          m.body.innerHTML = `<table><thead><tr><th>العميل</th><th>الرقم الحالي</th><th>الرقم الجديد</th><th>التاريخ</th><th></th></tr></thead><tbody>` +
            rows.map(r => `<tr><td>${esc(r.name || r.username || '—')}</td>
              <td class="mono">${esc(r.old_phone || '—')}</td>
              <td class="mono"><b>${esc(r.new_phone || '')}</b></td>
              <td class="nowrap">${dt(r.created_at)}</td>
              <td class="nowrap"><button class="btn sm primary" data-ok="${esc(r.id)}">موافقة</button>
              <button class="btn sm" data-no="${esc(r.id)}" style="color:#b42318;border-color:#fda29b">رفض</button></td></tr>`).join('') + '</tbody></table>';
          m.body.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => decide(b.getAttribute('data-ok'), true));
          m.body.querySelectorAll('[data-no]').forEach(b => b.onclick = () => decide(b.getAttribute('data-no'), false));
        } catch (e) { m.body.innerHTML = `<div class="err-box">${esc(e.message || e)}</div>`; }
      };
      const decide = async (rid, approve) => {
        try {
          await rpc('admin_decide_phone_request', { p_id: rid, p_approve: approve });
          toast(approve ? 'اتغيّر رقم العميل' : 'اترفض الطلب', 'ok');
          await paint(); await load();
        } catch (e) { toast('فشل: ' + (e && e.message ? e.message : e), 'bad'); }
      };
      await paint();
    };
    $('#cPhoneReq').onclick = phoneReqModal;
    $('#cQ').oninput = draw;
    $('#cReload').onclick = load;
    $('#cExport').onclick = () => {
      const q = ($('#cQ').value || '').trim().toLowerCase();
      const rows = CUSTS.filter(c => !q || [c.name, c.username, c.phone, c.email].join(' ').toLowerCase().indexOf(q) >= 0);
      if (!rows.length) { toast('مفيش عملاء للتصدير'); return; }
      if (!can('customers_contact') && !rows.some(c => c.phone || c.email)) {
        toast('التصدير محتاج صلاحية «بيانات تواصل العملاء»', 'bad'); return;
      }
      downloadBlob('showmasr-customers-' + isoDate(new Date().toISOString()) + '.csv', customersToCsv(rows));
      toast('تم تصدير ' + rows.length + ' عميل');
    };
    await load();
  }
};

/* ---------- staff & permissions ---------- */
let STAFF = [], INVITES = [];

VIEWS.staff = {
  title: 'الموظفين والصلاحيات',
  async render(el) {
    if (!can('staff_manage')) {
      el.innerHTML = `<div class="panel"><div class="bar"><b>الموظفين والصلاحيات</b></div>
        <div class="empty" style="padding:26px 10px;line-height:1.9">القسم ده للمالك أو حساب عنده صلاحية <b>«إدارة الموظفين والصلاحيات»</b>.<br>
        حسابك مش عنده الصلاحية دي، فمش بيشوف بيانات فريق العمل ولا أكواد التفعيل.<br>
        لو محتاجها، المالك يفعّلها لك من نفس الشاشة على حسابه.</div></div>`;
      return;
    }
    el.innerHTML = `<div class="panel">
      <div class="bar"><b>الموظفين</b><div class="sp"></div>
        <button class="btn sm" id="sReload">تحديث</button>
        <button class="btn sm primary" id="sNew">+ إضافة موظف</button></div>
      <div id="sBody"><div class="empty">جاري التحميل…</div></div>
    </div>
    <div class="panel" style="margin-top:14px">
      <div class="bar"><b>أكواد تفعيل مستنية</b><div class="sp"></div><span class="muted" style="font-size:12px">الموظف بيدخل صفحة الدخول → «عندي كود تفعيل» ويعمل حسابه بالكود</span></div>
      <div id="sInvites"></div>
    </div>`;

    async function load() {
      try {
        const [st, inv] = await Promise.all([
          api('/rest/v1/profiles?select=id,name,email,phone,role,permissions,created_at&role=neq.customer&order=created_at.asc'),
          api('/rest/v1/staff_invites?select=id,label,role,permissions,created_at,email,expires_at&claimed_by=is.null&order=created_at.desc').catch(() => [])
        ]);
        STAFF = st || []; INVITES = inv || [];
        draw(); drawInvites();
      } catch (e) { $('#sBody').innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`; }
    }
    function draw() {
      $('#sBody').innerHTML = STAFF.length ? `<table><thead><tr><th>الموظف</th><th>الدور</th><th>الصلاحيات</th><th></th></tr></thead><tbody>` +
        STAFF.map(u => {
          const rn = (ROLES[u.role] || {}).name || u.role || '—';
          const perms = u.role === 'owner' ? ['كل الصلاحيات'] : (u.permissions || []);
          const chips = perms.map(p => `<span class="tag" style="margin:1px">${esc(PERMS[p] || p)}</span>`).join(' ') || '<span class="muted">مفيش</span>';
          const acts = u.role === 'owner' ? '<span class="muted" style="font-size:12px">حساب المالك</span>' :
            `<button class="btn sm" data-perm="${u.id}">تعديل الصلاحيات</button>
             <button class="btn sm" data-revoke="${u.id}" style="color:#b42318">إلغاء</button>`;
          return `<tr>
            <td><b>${esc(u.name || '—')}</b><div class="muted" style="font-size:11.5px">${esc(u.email || '')}${u.phone ? ' · ' + esc(u.phone) : ''}</div></td>
            <td><span class="pill ${u.role === 'owner' ? 'ok' : ''}">${esc(rn)}</span></td>
            <td style="max-width:420px">${chips}</td>
            <td class="row-actions nowrap">${acts}</td>
          </tr>`;
        }).join('') + '</tbody></table>'
        : '<div class="empty">مفيش موظفين</div>';

      $('#sBody').querySelectorAll('[data-perm]').forEach(b => b.onclick = () => permModal(STAFF.find(x => x.id === b.dataset.perm), load));
      $('#sBody').querySelectorAll('[data-revoke]').forEach(b => b.onclick = () => {
        const u = STAFF.find(x => x.id === b.dataset.revoke);
        confirmBox('الموظف «' + (u.name || u.email) + '» هيرجع عميل عادي ومش هيقدر يدخل لوحة التحكم تاني. الصلاحيات هتتشال كلها.', async () => {
          try {
            await api('/rest/v1/profiles?id=eq.' + encodeURIComponent(u.id), { method: 'PATCH', body: { role: 'customer', permissions: [] }, prefer: 'return=minimal' });
            toast('اتلغى الموظف'); load();
          } catch (e) { toast('مقدرتش أنفذ: ' + (e.message || e), 'bad'); }
        }, 'إلغاء الموظف');
      });
    }
    function drawInvites() {
      $('#sInvites').innerHTML = INVITES.length ? `<table><thead><tr><th>الاسم</th><th>الإيميل</th><th>الدور</th><th>ينتهي</th><th>اتعمل</th><th></th></tr></thead><tbody>` +
        INVITES.map(i => `<tr><td>${esc(i.label || '—')}</td><td class="mono">${esc(i.email || '—')}</td><td>${esc((ROLES[i.role] || {}).name || i.role || '')}</td><td class="nowrap">${i.expires_at ? dOnly(i.expires_at) : '—'}</td><td class="nowrap">${dt(i.created_at)}</td>
          <td class="row-actions"><button class="btn sm" data-delinv="${i.id}">مسح</button></td></tr>`).join('') + '</tbody></table>'
        : '<div class="empty">مفيش أكواد مستنية</div>';
      $('#sInvites').querySelectorAll('[data-delinv]').forEach(b => b.onclick = async () => {
        try { await api('/rest/v1/staff_invites?id=eq.' + encodeURIComponent(b.dataset.delinv), { method: 'DELETE', prefer: 'return=minimal' }); toast('اتمسح الكود'); load(); }
        catch (e) { toast('مقدرتش أمسح: ' + (e.message || e), 'bad'); }
      });
    }
    $('#sReload').onclick = load;
    $('#sNew').onclick = () => newStaffModal(load);
    await load();
  }
};

function permsEditor(selected) {
  const extra = (selected || []).filter(p => !PERMS[p]);
  const keys = Object.keys(PERMS).concat(extra);
  return '<div class="grid2" style="gap:6px 18px">' + keys.map(p =>
    `<label class="chk"><input type="checkbox" value="${p}" ${selected.indexOf(p) >= 0 ? 'checked' : ''}> ${esc(PERMS[p] || ('صلاحية إضافية: ' + p))}</label>`).join('') + '</div>';
}

function permModal(user, after) {
  if (!user) return;
  const m = modal({ title: 'صلاحيات ' + (user.name || user.email || ''), wide: true });
  m.body.innerHTML = `<div class="muted" style="font-size:12px;margin-bottom:10px">الدور: <b>${esc((ROLES[user.role] || {}).name || user.role)}</b> — نفس الصلاحيات اللي بيقراها تطبيق الإدارة.</div>
    <div id="pmList">${permsEditor(user.permissions || [])}</div>`;
  const save = document.createElement('button');
  save.className = 'btn primary'; save.textContent = 'حفظ الصلاحيات';
  save.onclick = async () => {
    const picked = Array.from(m.body.querySelectorAll('#pmList input:checked')).map(x => x.value);
    save.disabled = true;
    try {
      await api('/rest/v1/profiles?id=eq.' + encodeURIComponent(user.id), { method: 'PATCH', body: { permissions: picked }, prefer: 'return=minimal' });
      toast('اتحفظت الصلاحيات (' + picked.length + ')'); m.close(); after && after();
    } catch (e) { toast('مقدرتش أحفظ: ' + (e.message || e), 'bad'); save.disabled = false; }
  };
  const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
  m.foot.prepend(save); m.foot.prepend(cancel);
}

function newStaffModal(after) {
  const m = modal({ title: 'إضافة موظف', wide: true });
  m.body.innerHTML = `
    <div class="field"><label>اسم الموظف</label><input id="nsName" placeholder="مثال: أحمد — مسؤول شحن"></div>
    <div class="field"><label>إيميل الموظف (الكود هيشتغل عليه بس)</label><input id="nsEmail" type="email" placeholder="ahmed@example.com" style="direction:ltr"></div>
    <div class="field"><label>الدور</label><select id="nsRole">${STAFF_ROLE_CHOICES.map(r => `<option value="${r}">${esc(ROLES[r].name)} — ${esc(ROLES[r].desc)}</option>`).join('')}</select></div>
    <div class="field"><label>الصلاحيات</label><div id="nsPerms">${permsEditor(ROLES.manager.perms)}</div></div>
    <div class="muted" style="font-size:12px;line-height:1.9">هيتولّد كود تفعيل مرة واحدة، مربوط بالإيميل اللي فوق، وصالح ٧ أيام. الموظف يفتح صفحة الدخول → «عندي كود تفعيل» → يعمل حسابه بنفس الإيميل والباسورد بتاعه ويكتب الكود، وبعدها الصلاحيات دي بتتطبق عليه.</div>`;
  const roleSel = m.body.querySelector('#nsRole');
  roleSel.onchange = () => { m.body.querySelector('#nsPerms').innerHTML = permsEditor(ROLES[roleSel.value].perms === '*' ? [] : ROLES[roleSel.value].perms); };
  const go = document.createElement('button'); go.className = 'btn primary'; go.textContent = 'إنشاء كود التفعيل';
  go.onclick = async () => {
    const label = (m.body.querySelector('#nsName').value || '').trim();
    const email = (m.body.querySelector('#nsEmail').value || '').trim();
    if (!label) { toast('اكتب اسم الموظف'); return; }
    if (!email) { toast('اكتب إيميل الموظف — الكود بيتقفل عليه'); return; }
    const perms = Array.from(m.body.querySelectorAll('#nsPerms input:checked')).map(x => x.value);
    go.disabled = true;
    try {
      const code = await rpc('create_staff_invite', { p_label: label, p_role: roleSel.value, p_perms: perms, p_email: email });
      m.body.innerHTML = `<div style="text-align:center;padding:14px">
        <div class="muted" style="font-size:12px">كود التفعيل (بيتعرض مرة واحدة بس)</div>
        <div style="font-size:30px;font-weight:900;letter-spacing:5px;margin:10px 0;direction:ltr" id="invCode">${esc(code)}</div>
        <div class="muted" style="font-size:12px;line-height:1.9">الكود ده شغال على إيميل <b style="direction:ltr;display:inline-block">${esc(email)}</b> بس، وصالح ٧ أيام. أي حساب تاني يجربه هيترفض، والكود مش هيتحرق.<br>ابعته للموظف. من صفحة الدخول يدوس «عندي كود تفعيل» ويعمل حسابه بنفس الإيميل ده.</div>
        <button class="btn" id="invCopy" style="margin-top:12px">نسخ الكود</button></div>`;
      m.foot.innerHTML = '';
      const done = document.createElement('button'); done.className = 'btn primary'; done.textContent = 'تم'; done.onclick = () => { m.close(); after && after(); };
      m.foot.prepend(done);
      m.body.querySelector('#invCopy').onclick = () => { navigator.clipboard.writeText(String(code)).then(() => toast('اتنسخ الكود'), () => toast('مقدرتش أنسخ')); };
      toast('اتعمل كود التفعيل');
    } catch (e) { toast('مقدرتش أنشئ الكود: ' + (e.message || e), 'bad'); go.disabled = false; }
  };
  const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
  m.foot.prepend(go); m.foot.prepend(cancel);
}

/* ---------- claim a staff invite from the login screen ---------- */
function claimModal() {
  const m = modal({ title: 'عندي كود تفعيل' });
  m.body.innerHTML = `
    <div class="field"><label>الإيميل</label><input id="clEmail" type="email" placeholder="you@example.com"></div>
    <div class="field"><label>الباسورد</label><input id="clPw" type="password"></div>
    <div class="field"><label>كود التفعيل</label><input id="clCode" placeholder="الكود اللي جالك من الإدارة" style="direction:ltr;letter-spacing:2px"></div>
    <div class="muted" style="font-size:12px;line-height:1.9">لو مالكش حساب، هيتعمل حساب جديد بالإيميل والباسورد دول وبيتفعّل بكود الإدارة على طول.</div>`;
  const go = document.createElement('button'); go.className = 'btn primary'; go.textContent = 'تفعيل الحساب';
  go.onclick = async () => {
    const email = (m.body.querySelector('#clEmail').value || '').trim();
    const pw = m.body.querySelector('#clPw').value || '';
    const code = (m.body.querySelector('#clCode').value || '').trim();
    if (!email || !pw || !code) { toast('كمّل البيانات'); return; }
    go.disabled = true;
    try {
      let r = await fetch(SB + '/auth/v1/signup', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, password: pw }) });
      let j = await r.json();
      if (!r.ok && !/already/i.test(j.msg || j.message || '')) throw new Error(j.msg || j.message || 'مقدرتش أعمل الحساب');
      if (!j.access_token) {
        r = await fetch(SB + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, password: pw }) });
        j = await r.json();
        if (!r.ok) throw new Error(j.error_description || j.msg || 'الحساب موجود — ادخل بالباسورد بتاعه الأول');
      }
      saveSess(j);
      /* staff_claim_attempt بيرجّع النتيجة بدل ما يرمي استثناء، عشان سجل المحاولات الغلط يتسجل
         والحد الأقصى للمحاولات يشتغل فعلاً */
      const res = await rpc('staff_claim_attempt', { p_code: code });
      if (!res || res.ok !== true) throw new Error(arErr((res && res.error) || 'invalid code', 403));
      toast('اتفعّل الحساب — جاري الدخول');
      m.close();
      await loadProfile();
      if (!isStaff()) { clearSess(); showLogin('الحساب اتفعّل بس مش موظف — كلم الإدارة.'); return; }
      showApp();
    } catch (e) {
      toast(e.message || 'مقدرتش أفعّل الكود', 'bad');
      clearSess(); go.disabled = false;
    }
  };
  const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
  m.foot.prepend(go); m.foot.prepend(cancel);
}
