/* ShowMasr admin panel — «طلبات من الموقع»
   أي زرار واتساب مستقل على الموقع بيفتح فورم (اسم + موبايل + عايز إيه) وبيسجّل الطلب
   عن طريق public.sm_lead_create، والقراءة من public.sm_leads_list.
   الطلب بيظهر هنا قبل ما العميل يكمّل على واتساب — عشان ما يضيعش. */
async function leadsFetch(limit) {
  const rows = await rpc('sm_leads_list', { p_limit: limit || 200 });
  return Array.isArray(rows) ? rows : [];
}

/* عدد الطلبات: بيتحسب مرة عند فتح اللوحة عشان العنصر يختفي من «الإدارة» لو مفيش طلبات */
window.__HAS_LEADS = null;
(async function leadsProbe() {
  try {
    const rows = await leadsFetch(1);
    window.__HAS_LEADS = rows.length > 0;
  } catch (e) { window.__HAS_LEADS = null; }
})();

VIEWS.leads = {
  title: 'طلبات من الموقع',
  async render(el) {
    el.innerHTML = `<div class="panel">
      <div class="bar"><b>طلبات من الموقع</b><div class="sp"></div>
        <button class="btn sm" id="ldReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;margin-top:4px">
        دي الطلبات اللي جاية من أزرار واتساب على الموقع: العميل بيكتب اسمه ورقمه واللي عايزه،
        الطلب بيتسجل هنا، وبعدها بيفتح واتساب بنفس البيانات. لو المحادثة اتقفلت، الطلب موجود هنا برضه.
      </div>
      <div id="ldList" style="margin-top:12px" class="muted">جارٍ التحميل…</div>
    </div>`;
    const list = el.querySelector('#ldList');

    async function load() {
      list.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try { rows = await leadsFetch(200); }
      catch (e) {
        const m = String((e && e.message) || '');
        list.innerHTML = '<div class="muted">' + (/forbidden|permission|denied|صلاحية/i.test(m)
          ? 'محتاج صلاحية عرض الطلبات عشان تشوف الطلبات دي.'
          : esc(m || 'مش قادر أقرأ الطلبات')) + '</div>';
        return;
      }
      window.__HAS_LEADS = rows.length > 0;
      if (!rows.length) { list.innerHTML = '<div class="muted">مفيش طلبات من الموقع لحد دلوقتي.</div>'; return; }
      list.innerHTML = rows.map(r => {
        const phone = String(r.phone || '').replace(/\D/g, '');
        const wa = phone ? ('https://wa.me/2' + phone) : '';
        const page = String(r.page || '');
        const pageShort = page.replace(/^https?:\/\/(www\.)?showmasr\.com/, '') || page;
        return `<div class="card" style="margin-bottom:10px" data-lead="${esc(r.code || '')}">
          <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <b dir="ltr">${esc(r.code || '—')}</b>
            <span class="muted" style="font-size:11.5px">${esc(dt(r.created_at))}</span>
            <span class="sp" style="flex:1"></span>
            ${wa ? `<a class="btn sm" href="${esc(wa)}" target="_blank" rel="noopener">واتساب</a>` : ''}
          </div>
          <div style="font-size:12.5px;line-height:1.9;margin-top:6px">
            <b>${esc(r.name || '—')}</b>
            ${phone ? ' · <a dir="ltr" href="tel:+2' + esc(phone) + '">' + esc(r.phone || '') + '</a>' : ''}
          </div>
          ${r.want ? '<div style="font-size:12.5px;line-height:1.9;white-space:pre-wrap;margin-top:4px">' + esc(r.want) + '</div>' : ''}
          <div class="muted" style="font-size:11.5px;margin-top:6px" dir="ltr">${esc(pageShort)}</div>
        </div>`;
      }).join('');
    }

    el.querySelector('#ldReload').onclick = load;
    await load();
    /* تحديث دوري خفيف: أي طلب جديد يظهر من غير ما حد يدوس تحديث */
    try {
      if (window.__ldTimer) clearInterval(window.__ldTimer);
      window.__ldTimer = setInterval(function () {
        if (!document.body.contains(list) || document.querySelector('.modal-bg')) return;
        load();
      }, 30000);
    } catch (e) {}
  }
};
