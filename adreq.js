/* ShowMasr admin panel — «طلبات الإعلانات»: اللي جاي من صفحة /ad-request.html على الموقع
   (sm_ad_request_create). القراءة من public.sm_ad_requests، والحالة بتتغيّر بـPATCH. */
const AD_STATUS = { new: 'جديد', working: 'شغال عليه', done: 'اتعمل', cancelled: 'ملغي' };

async function adFileUrl(path) {
  try {
    const clean = String(path || '').replace(/^custom-requests\//, '');
    const r = await api('/storage/v1/object/sign/custom-requests/' + clean.split('/').map(encodeURIComponent).join('/'),
      { method: 'POST', body: { expiresIn: 3600 } });
    const u = r && (r.signedURL || r.signedUrl);
    if (!u) return '';
    return SB + '/storage/v1' + (u.charAt(0) === '/' ? u : '/' + u);
  } catch (e) { return ''; }
}

VIEWS.adreq = {
  title: 'طلبات الإعلانات',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>طلبات الإعلانات</b><div class="sp"></div>
        <button class="btn sm" id="adReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;margin-top:4px">طلبات جاية من فورم <a href="https://showmasr.com/ad-request.html" target="_blank" rel="noopener">اطلب إعلان</a> على الموقع. كل طلب ليه كود SM-AD، ولو الإيميل اتبعت بيبان حالة الإرسال.</div>
      <div id="adList" style="margin-top:12px" class="muted">جارٍ التحميل…</div></div>`;
    const list = el.querySelector('#adList');
    async function load() {
      list.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try { rows = await api('/rest/v1/sm_ad_requests?select=*&order=created_at.desc&limit=200'); }
      catch (e) {
        const m = String(e.message || '');
        list.innerHTML = '<div class="muted">' + (/forbidden|permission|denied/i.test(m) ? 'محتاج صلاحية عشان تشوف الطلبات دي.' : esc(m || 'مش قادر أقرأ الطلبات')) + '</div>';
        return;
      }
      if (!Array.isArray(rows) || !rows.length) { list.innerHTML = '<div class="muted">مفيش طلبات إعلانات لحد دلوقتي.</div>'; return; }
      list.innerHTML = rows.map(r => {
        const files = Array.isArray(r.files) ? r.files : [];
        const st = String(r.status || 'new');
        return `<div class="card" style="margin-bottom:10px" data-ad="${esc(r.id)}">
          <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <b dir="ltr">${esc(r.code || r.id)}</b>
            <span class="muted" style="font-size:11.5px">${esc(dt(r.created_at))}</span>
            <span class="sp" style="flex:1"></span>
            <span class="pill ${st === 'done' ? 'ok' : st === 'cancelled' ? 'bad' : ''}">${esc(AD_STATUS[st] || st)}</span>
          </div>
          <div style="font-size:12.5px;line-height:1.9;margin-top:6px">
            <b>${esc(r.name || '—')}</b> · <a dir="ltr" href="https://wa.me/2${esc(String(r.phone || '').replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(r.phone || '')}</a>
            ${r.email ? ' · <a dir="ltr" href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : ''}
            ${r.company ? ' · ' + esc(r.company) : ''}
          </div>
          <div style="font-size:12.5px;line-height:1.9">
            <span class="muted">النوع:</span> ${esc(r.service || '—')}
            ${r.size ? ' · <span class="muted">المقاس:</span> ' + esc(r.size) : ''}
            ${r.qty ? ' · <span class="muted">الكمية:</span> ' + esc(String(r.qty)) : ''}
            ${r.budget ? ' · <span class="muted">الميزانية:</span> ' + esc(r.budget) : ''}
          </div>
          ${r.details ? '<div style="font-size:12.5px;line-height:1.9;white-space:pre-wrap;margin-top:4px">' + esc(r.details) + '</div>' : ''}
          <div class="row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">
            ${files.map((f, i) => `<button class="btn sm" data-file="${esc(r.id)}" data-path="${esc(f)}">ملف ${i + 1}</button>`).join('')}
            <span class="sp" style="flex:1"></span>
            <select data-st="${esc(r.id)}" style="font-family:inherit">
              ${Object.keys(AD_STATUS).map(k => `<option value="${k}"${k === st ? ' selected' : ''}>${AD_STATUS[k]}</option>`).join('')}
            </select>
            <button class="btn sm danger" data-del="${esc(r.id)}">حذف</button>
          </div>
          <div class="muted" style="font-size:11px;margin-top:4px">${r.email_status ? 'الإيميل: ' + esc(r.email_status) : ''}${r.email_error ? ' — ' + esc(r.email_error) : ''}</div>
        </div>`;
      }).join('');
      /* حذف طلب إعلان: بيتشال معاه ملفاته من التخزين، وبتأكيد */
      list.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
        const id = b.getAttribute('data-del');
        const r = (rows || []).filter(x => String(x.id) === String(id))[0] || {};
        confirmBox('حذف طلب الإعلان «' + (r.code || id) + '» نهائيًا؟ بيتشال معاه اسم وموبايل وإيميل العميل والملفات المرفوعة، ومفيش رجوع.', async () => {
          const files = Array.isArray(r.files) ? r.files.filter(Boolean).map(x => String(x).replace(/^custom-requests\//, '')) : [];
          let fileNote = '';
          if (files.length) {
            try { await api('/storage/v1/object/custom-requests', { method: 'DELETE', body: { prefixes: files } }); }
            catch (e) { fileNote = ' (الملفات ما اتمسحتش — امسحها من التخزين بإيدك)'; }
          }
          try {
            await api('/rest/v1/sm_ad_requests?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
            toast('اتحذف الطلب' + fileNote, fileNote ? 'bad' : 'ok');
            load();
          } catch (e) { toast('الحذف فشل: ' + (e && e.message ? e.message : e), 'bad'); }
        });
      });
      list.querySelectorAll('[data-file]').forEach(b => b.onclick = async () => {
        b.disabled = true;
        const u = await adFileUrl(b.getAttribute('data-path'));
        b.disabled = false;
        if (!u) { toast('مش قادر أفتح الملف', 'bad'); return; }
        window.open(u, '_blank', 'noopener');
      });
      list.querySelectorAll('[data-st]').forEach(s => s.onchange = async () => {
        const id = s.getAttribute('data-st');
        const v = s.value;
        s.disabled = true;
        try {
          const r = await api('/rest/v1/sm_ad_requests?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { status: v } });
          if (!Array.isArray(r) || !r.length) throw new Error('مفيش صف اتغير — يمكن مفيش صلاحية');
          s.disabled = false;
        } catch (e) { s.disabled = false; toast('مش قادر أغيّر الحالة: ' + (e.message || e), 'bad'); }
      });
    }
    el.querySelector('#adReload').onclick = load;
    await load();
  }
};
