/* ShowMasr admin panel — «المقاس المخصوص»: طلبات المقاس المخصوص الجاية من /custom.html
   (sm_custom_request_create). القراءة من public.sm_custom_requests، وتحديث الحالة والسعر والرد بـPATCH. */
const CU_STATUS = { new: 'جديد', working: 'شغال عليه', quoted: 'اتبعتله سعر', done: 'اتعمل', cancelled: 'ملغي' };

async function cuFileUrl(path) {
  try {
    const clean = String(path || '').replace(/^custom-requests\//, '');
    const r = await api('/storage/v1/object/sign/custom-requests/' + clean.split('/').map(encodeURIComponent).join('/'),
      { method: 'POST', body: { expiresIn: 3600 } });
    const u = r && (r.signedURL || r.signedUrl);
    if (!u) return '';
    return SB + '/storage/v1' + (u.charAt(0) === '/' ? u : '/' + u);
  } catch (e) { return ''; }
}

VIEWS.custom = {
  title: 'المقاس المخصوص',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>طلبات المقاس المخصوص</b><div class="sp"></div>
        <button class="btn sm" id="cuReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;margin-top:4px">طلبات جاية من <a href="https://showmasr.com/custom.html" target="_blank" rel="noopener">صفحة المقاس المخصوص</a> على الموقع — فيها التصميم والموك أب اللي العميل رفعهم.</div>
      <div id="cuList" style="margin-top:12px" class="muted">جارٍ التحميل…</div></div>`;
    const list = el.querySelector('#cuList');
    async function load() {
      list.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try { rows = await api('/rest/v1/sm_custom_requests?select=*&order=created_at.desc&limit=200'); }
      catch (e) {
        const m = String(e.message || '');
        list.innerHTML = '<div class="muted">' + (/forbidden|permission|denied/i.test(m) ? 'محتاج صلاحية عشان تشوف الطلبات دي.' : esc(m || 'مش قادر أقرأ الطلبات')) + '</div>';
        return;
      }
      if (!Array.isArray(rows) || !rows.length) { list.innerHTML = '<div class="muted">مفيش طلبات مقاس مخصوص لحد دلوقتي.</div>'; return; }
      list.innerHTML = rows.map(r => {
        const st = String(r.status || 'new');
        return `<div class="card" style="margin-bottom:10px" data-cu="${esc(r.id)}">
          <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <b dir="ltr">${esc(r.code || r.id)}</b>
            <span class="muted" style="font-size:11.5px">${esc(dt(r.created_at))}</span>
            <span class="sp" style="flex:1"></span>
            <span class="pill ${st === 'done' ? 'ok' : st === 'cancelled' ? 'bad' : ''}">${esc(CU_STATUS[st] || st)}</span>
          </div>
          <div style="font-size:12.5px;line-height:1.9;margin-top:6px">
            <b>${esc(r.full_name || '—')}</b> · <a dir="ltr" href="https://wa.me/2${esc(String(r.phone || '').replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(r.phone || '')}</a>
            ${r.email ? ' · <a dir="ltr" href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : ''}
          </div>
          <div style="font-size:12.5px;line-height:1.9">
            <span class="muted">المنتج:</span> ${esc(r.product_name || r.product_id || '—')}
            ${r.size ? ' · <span class="muted">المقاس:</span> ' + esc(r.size) : ''}
            ${r.qty ? ' · <span class="muted">الكمية:</span> ' + esc(String(r.qty)) : ''}
          </div>
          ${r.notes ? '<div style="font-size:12.5px;line-height:1.9;white-space:pre-wrap;margin-top:4px">' + esc(r.notes) + '</div>' : ''}
          <div class="row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">
            ${r.design_path ? `<button class="btn sm" data-file="${esc(r.id)}" data-path="${esc(r.design_path)}">التصميم${r.design_name ? ': ' + esc(r.design_name) : ''}</button>` : ''}
            ${r.mockup_path ? `<button class="btn sm" data-file="${esc(r.id)}" data-path="${esc(r.mockup_path)}">الموك أب${r.mockup_name ? ': ' + esc(r.mockup_name) : ''}</button>` : ''}
          </div>
          <div class="row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">
            <select data-st="${esc(r.id)}" style="font-family:inherit">
              ${Object.keys(CU_STATUS).map(k => `<option value="${k}"${k === st ? ' selected' : ''}>${CU_STATUS[k]}</option>`).join('')}
            </select>
            <input data-price="${esc(r.id)}" placeholder="السعر" inputmode="decimal" value="${r.reply_price == null ? '' : esc(String(r.reply_price))}" style="width:110px">
            <input data-reply="${esc(r.id)}" placeholder="رد للعميل" value="${esc(r.reply_text || '')}" style="flex:1;min-width:180px">
            <button class="btn sm" data-save="${esc(r.id)}">حفظ</button>
            <button class="btn sm danger" data-del="${esc(r.id)}">حذف</button>
          </div>
          <div class="muted" style="font-size:11px;margin-top:4px">${r.email_status ? 'الإيميل: ' + esc(r.email_status) : ''}${r.email_error ? ' — ' + esc(r.email_error) : ''}${r.handled_at ? ' · اتنفّذ: ' + esc(dt(r.handled_at)) : ''}</div>
        </div>`;
      }).join('');
      /* حذف طلب مقاس مخصوص: بيتشال معاه ملفاته من التخزين، والخطوة بتأكيد لأنها مش بترجع */
      list.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
        const id = b.getAttribute('data-del');
        const r = (rows || []).filter(x => String(x.id) === String(id))[0] || {};
        confirmBox('حذف طلب المقاس المخصوص «' + (r.code || id) + '» نهائيًا؟ بيتشال معاه اسم وموبايل وإيميل العميل والملفات المرفوعة، ومفيش رجوع.', async () => {
          const paths = [r.design_path, r.mockup_path].filter(Boolean).map(x => String(x).replace(/^custom-requests\//, ''));
          let fileNote = '';
          if (paths.length) {
            try { await api('/storage/v1/object/custom-requests', { method: 'DELETE', body: { prefixes: paths } }); }
            catch (e) { fileNote = ' (الملفات ما اتمسحتش — امسحها من التخزين بإيدك)'; }
          }
          try {
            await api('/rest/v1/sm_custom_requests?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
            toast('اتحذف الطلب' + fileNote, fileNote ? 'bad' : 'ok');
            load();
          } catch (e) { toast('الحذف فشل: ' + (e && e.message ? e.message : e), 'bad'); }
        });
      });
      list.querySelectorAll('[data-file]').forEach(b => b.onclick = async () => {
        b.disabled = true;
        const u = await cuFileUrl(b.getAttribute('data-path'));
        b.disabled = false;
        if (!u) { toast('مش قادر أفتح الملف', 'bad'); return; }
        window.open(u, '_blank', 'noopener');
      });
      list.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-save');
        const st = list.querySelector('[data-st="' + id + '"]').value;
        const pr = list.querySelector('[data-price="' + id + '"]').value.trim();
        const rp = list.querySelector('[data-reply="' + id + '"]').value.trim();
        const body = { status: st, reply_text: rp || null, reply_price: pr === '' ? null : Number(pr) };
        if (pr !== '' && !isFinite(body.reply_price)) { toast('السعر لازم يكون رقم', 'bad'); return; }
        b.disabled = true; b.textContent = 'بيحفظ…';
        try {
          const r = await api('/rest/v1/sm_custom_requests?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body });
          if (!Array.isArray(r) || !r.length) throw new Error('مفيش صف اتغير — يمكن مفيش صلاحية');
          b.textContent = 'اتحفظ ✓';
          setTimeout(() => { b.textContent = 'حفظ'; b.disabled = false; }, 1800);
        } catch (e) { b.disabled = false; b.textContent = 'حفظ'; toast('مش قادر أحفظ: ' + (e.message || e), 'bad'); }
      });
    }
    el.querySelector('#cuReload').onclick = load;
    await load();
  }
};
