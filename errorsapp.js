/* ShowMasr admin panel — أخطاء العملاء (تطبيق العميل) */
VIEWS.errorsapp = {
  title: 'أخطاء التطبيق',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>أخطاء التطبيق</b><span class="sp"></span>
      <label class="muted" style="display:flex;gap:6px;align-items:center;font-size:12px"><input type="checkbox" id="eOpen" checked> اللي لسه متصلحش</label>
      <select id="eKind" style="min-width:150px"><option value="">كل الأنواع</option></select>
      <button class="btn sm" id="eReload">تحديث</button></div>
      <div id="eCounts" class="muted" style="margin:6px 0 10px;font-size:12.5px"></div>
      <div id="eList"></div></div>`;
    /* كل العناصر متاخدة من el بتاع الشاشة دي — مش من الصفحة كلها، عشان التاب التاني ميكسرش الرسم */
    const box = el.querySelector('#eList'), counts = el.querySelector('#eCounts');
    if (!box || !counts) return;
    const KIND = { exception: 'استثناء', promise: 'وعد مرفوض', toast: 'رسالة خطأ', http: 'فشل طلب', test: 'اختبار' };
    let rows = [];
    function dev(r) {
      /* الجهاز: أول 90 حرف من الـUA + بصمة قصيرة */
      const ua = String(r.ua || '').trim();
      const fp = String(r.fingerprint || '').trim();
      const parts = [];
      if (ua) parts.push('الجهاز: ' + esc(ua.slice(0, 90)));
      if (fp) parts.push('البصمة: ' + esc(fp.slice(0, 60)));
      return parts.length ? '<div class="muted" style="font-size:11.5px;margin-top:4px" dir="auto">' + parts.join(' · ') + '</div>' : '';
    }
    function paint() {
      const byKind = {};
      rows.forEach(r => { byKind[r.kind] = (byKind[r.kind] || 0) + 1; });
      counts.innerHTML = 'الإجمالي: <b>' + rows.length + '</b> · ' +
        Object.keys(byKind).map(k => (KIND[k] || k) + ': <b>' + byKind[k] + '</b>').join(' · ');
      const sel = el.querySelector('#eKind');
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = '<option value="">كل الأنواع</option>' +
        Object.keys(byKind).map(k => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(KIND[k] || k)} (${byKind[k]})</option>`).join('');
      const list = cur ? rows.filter(r => r.kind === cur) : rows;
      box.innerHTML = list.length ? list.map((r, i) => `<div class="card" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="pill ${r.kind === 'exception' ? 'bad' : 'warn'}">${esc(KIND[r.kind] || r.kind)}</span>
          <b dir="auto">${esc(r.message || '')}</b>
          ${Number(r.repeat_count) > 1 ? `<span class="pill warn">${Number(r.repeat_count)} مرة</span>` : ''}
          <span class="sp"></span><span class="muted" style="font-size:11.5px">${dt(r.created_at)}</span>
        </div>
        <div class="muted" style="font-size:12px;margin-top:5px" dir="auto">
          الشاشة: ${esc(r.screen || '—')} · المنتج: ${esc(r.product_id || '—')} · النسخة: ${esc(r.app_version || '—')} · الحساب: ${esc(r.user_id || 'زائر')}
        </div>
        ${dev(r)}
        ${r.detail ? `<details style="margin-top:5px"><summary style="cursor:pointer;font-size:12px">تفاصيل</summary><div dir="auto" style="font-size:12px;white-space:pre-wrap">${esc(r.detail)}</div></details>` : ''}
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          ${r.fixed ? '<span class="muted" style="font-size:12px">✓ اتصلح</span>' : `<button class="btn sm" data-fix="${esc(r.id)}">اتصلح</button>`}
        </div>
      </div>`).join('') : '<div class="muted">مفيش أخطاء مسجلة.</div>';
      box.querySelectorAll('[data-fix]').forEach(b => b.onclick = async () => {
        try {
          /* نفس القاعدة: التأكيد من الصف اللي رجع، مش من إن الطلب خلص */
          const r = await api('/rest/v1/client_errors?id=eq.' + encodeURIComponent(b.dataset.fix), { method: 'PATCH', body: { fixed: true, seen: true } });
          if (!Array.isArray(r) || !r.length || r[0].fixed !== true) throw new Error('الصف ماتحدّثش على السيرفر');
          toast('اتعلم كمتصلح'); load();
        } catch (e) { toast(errText(e) || 'مش قادر أحدّث', 'err'); }
      });
    }
    async function load() {
      const openEl = el.querySelector('#eOpen');
      if (!openEl) return;
      const openOnly = openEl.checked;
      try {
        rows = await api('/rest/v1/client_errors?select=id,created_at,user_id,app_version,screen,product_id,kind,message,detail,ua,fingerprint,fixed,seen,repeat_count&order=created_at.desc&limit=300' + (openOnly ? '&fixed=eq.false' : '')) || [];
      } catch (e) { rows = []; showErr(box, e); return; }
      paint();
    }
    const rl = el.querySelector('#eReload'), op = el.querySelector('#eOpen'), kd = el.querySelector('#eKind');
    if (rl) rl.onclick = load;
    if (op) op.onchange = load;
    if (kd) kd.onchange = paint;
    await load();
  }
};
