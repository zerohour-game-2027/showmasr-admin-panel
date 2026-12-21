/* ShowMasr admin panel — أخطاء العملاء (تطبيق العميل) */
VIEWS.errorsapp = {
  title: 'أخطاء التطبيق',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>أخطاء العملاء</b><span class="sp"></span>
      <select id="eKind" style="min-width:150px"><option value="">كل الأنواع</option></select>
      <button class="btn sm" id="eReload">تحديث</button></div>
      <div id="eCounts" class="muted" style="margin:6px 0 10px;font-size:12.5px"></div>
      <div id="eList"></div></div>`;
    const box = $('#eList'), counts = $('#eCounts');
    const KIND = { exception: 'استثناء', promise: 'وعد مرفوض', toast: 'رسالة خطأ', http: 'فشل طلب', test: 'اختبار' };
    let rows = [];
    function paint() {
      const byKind = {};
      rows.forEach(r => { byKind[r.kind] = (byKind[r.kind] || 0) + 1; });
      counts.innerHTML = 'الإجمالي: <b>' + rows.length + '</b> · ' +
        Object.keys(byKind).map(k => (KIND[k] || k) + ': <b>' + byKind[k] + '</b>').join(' · ');
      const sel = $('#eKind');
      const cur = sel.value;
      sel.innerHTML = '<option value="">كل الأنواع</option>' +
        Object.keys(byKind).map(k => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(KIND[k] || k)} (${byKind[k]})</option>`).join('');
      const list = cur ? rows.filter(r => r.kind === cur) : rows;
      box.innerHTML = list.length ? list.map(r => `<div class="card" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="pill ${r.kind === 'exception' ? 'bad' : 'warn'}">${esc(KIND[r.kind] || r.kind)}</span>
          <b dir="auto">${esc(r.message || '')}</b>
          <span class="sp"></span><span class="muted" style="font-size:11.5px">${dt(r.created_at)}</span>
        </div>
        <div class="muted" style="font-size:12px;margin-top:5px" dir="auto">
          الشاشة: ${esc(r.screen || '—')} · المنتج: ${esc(r.product_id || '—')} · النسخة: ${esc(r.app_version || '—')} · الحساب: ${esc(r.user_id || 'زائر')}
        </div>
        ${r.detail ? `<details style="margin-top:5px"><summary style="cursor:pointer;font-size:12px">تفاصيل</summary><div dir="auto" style="font-size:12px;white-space:pre-wrap">${esc(r.detail)}</div></details>` : ''}
      </div>`).join('') : '<div class="muted">مفيش أخطاء مسجلة.</div>';
    }
    async function load() {
      try {
        rows = await api('/rest/v1/client_errors?select=id,created_at,user_id,app_version,screen,product_id,kind,message,detail&order=created_at.desc&limit=300') || [];
      } catch (e) { rows = []; showErr(box, e); return; }
      paint();
    }
    $('#eReload').onclick = load;
    $('#eKind').onchange = paint;
    await load();
  }
};
