/* ShowMasr admin panel — «استعادة كلمة السر»: طلبات العملاء اللي مسجلين بالموبايل بس.
   بتيجي من admin_list_password_requests() وبتتقفل بـ admin_dismiss_password_request(p_id). */
VIEWS.pwrequests = {
  title: 'طلبات استعادة كلمة السر',
  async render(el) {
    el.innerHTML = `<div class="card">
      <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <b>طلبات استعادة كلمة السر</b><span class="sp" style="flex:1"></span>
        <button class="btn sm" id="pwReload">تحديث</button>
      </div>
      <div class="muted" style="font-size:12px;margin-top:4px">عملاء مسجلين بالموبايل بس (من غير بريد) طلبوا استعادة كلمة السر من الموقع. كلّمهم على واتساب وابعتلهم كود، وبعدها اقفل الطلب.</div>
      <div id="pwList" style="margin-top:12px" class="muted">جارٍ التحميل…</div>
    </div>`;
    const list = el.querySelector('#pwList');
    async function load() {
      list.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try { rows = await api('/rest/v1/rpc/admin_list_password_requests', { method: 'POST', body: {} }); }
      catch (e) {
        const m = String(e.message || '');
        list.innerHTML = '<div class="muted">' + (/forbidden/i.test(m) ? 'محتاج صلاحية «استعادة كلمة سر العملاء» عشان تشوف الطلبات دي.' : esc(m || 'مش قادر أقرأ الطلبات')) + '</div>';
        return;
      }
      if (!Array.isArray(rows) || !rows.length) { list.innerHTML = '<div class="muted">مفيش طلبات استعادة مفتوحة دلوقتي.</div>'; return; }
      list.innerHTML = `<table><thead><tr><th>الرقم / البريد</th><th>الوقت</th><th>العميل</th><th></th></tr></thead><tbody>` +
        rows.map(r => `<tr>
          <td dir="ltr" style="text-align:start"><b>${esc(r.ident || '—')}</b></td>
          <td class="muted">${esc(dt(r.created_at))}</td>
          <td>${esc(r.customer_name || r.name || '—')}</td>
          <td class="row-actions"><a class="btn sm" href="https://wa.me/2${esc(String(r.ident || '').replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>
            <button class="btn sm" data-done="${esc(r.id)}">تم</button></td></tr>`).join('') + '</tbody></table>';
      list.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => {
        b.disabled = true;
        try { await api('/rest/v1/rpc/admin_dismiss_password_request', { method: 'POST', body: { p_id: b.getAttribute('data-done') } }); await load(); }
        catch (e) { b.disabled = false; toast('مش قادر أقفل الطلب: ' + (e.message || e), 'bad'); }
      });
    }
    el.querySelector('#pwReload').onclick = load;
    await load();
  }
};
