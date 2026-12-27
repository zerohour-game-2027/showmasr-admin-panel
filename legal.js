/* ShowMasr admin panel — «السياسة والأحكام»: تعديل نص الخصوصية والشروط.
   الموقع بيقرا النص من public.legal_docs (privacy / terms) وبيعرضه فورًا بعد الحفظ. */
VIEWS.legal = {
  title: 'السياسة والأحكام',
  async render(el) {
    /* الكتابة على الجدول مسموحة للمالك بس (RLS على legal_docs) — غير المالك بيقرأ بس */
    const isOwner = (typeof S !== 'undefined' && S.role === 'owner');
    el.innerHTML = `<div class="panel"><div class="bar"><b>السياسة والأحكام</b><div class="sp"></div>
        <button class="btn sm" id="lgReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;margin-top:4px">النص اللي هنا هو اللي بيظهر على الموقع في صفحتي
        <a href="https://showmasr.com/privacy.html" target="_blank" rel="noopener">الخصوصية</a> و
        <a href="https://showmasr.com/terms.html" target="_blank" rel="noopener">الشروط والأحكام</a>.
        التعديل بيظهر على الموقع فورًا بعد الحفظ.</div>
      ${isOwner ? '' : '<div class="muted" style="font-size:12px;margin-top:6px;color:#a15c00">التعديل والحفظ للمالك بس — هنا بتقرأ النص اللي على الموقع زي ما هو.</div>'}
      <div id="lgList" style="margin-top:12px" class="muted">جارٍ التحميل…</div></div>`;
    const box = el.querySelector('#lgList');
    const NAMES = { privacy: 'سياسة الخصوصية', terms: 'الشروط والأحكام' };
    async function load() {
      box.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try { rows = await api('/rest/v1/legal_docs?select=id,title,body,updated_at&order=id'); }
      catch (e) {
        const m = String(e.message || '');
        box.innerHTML = '<div class="muted">' + (/forbidden|permission|denied/i.test(m) ? 'محتاج صلاحية «تعديل الإعدادات» عشان تشوف النصوص دي.' : esc(m || 'مش قادر أقرأ النصوص')) + '</div>';
        return;
      }
      if (!Array.isArray(rows) || !rows.length) { box.innerHTML = '<div class="muted">مفيش نصوص محفوظة في الجدول.</div>'; return; }
      box.innerHTML = rows.map(r => `<div class="card" style="margin-bottom:12px">
          <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <b>${esc(NAMES[r.id] || r.id)}</b><span class="sp" style="flex:1"></span>
            <span class="muted" style="font-size:11.5px">آخر تعديل: ${esc(dt(r.updated_at))}</span>
            ${isOwner ? `<button class="btn sm" data-save="${esc(r.id)}">حفظ</button>` : ''}</div>
          <label class="muted" style="font-size:11.5px;display:block;margin-top:10px">العنوان</label>
          <input data-title="${esc(r.id)}" value="${esc(r.title || '')}" style="width:100%"${isOwner ? '' : ' readonly'}>
          <label class="muted" style="font-size:11.5px;display:block;margin-top:8px">النص</label>
          <textarea data-body="${esc(r.id)}" rows="18" style="width:100%;font-family:inherit;line-height:1.9"${isOwner ? '' : ' readonly'}>${esc(r.body || '')}</textarea>
        </div>`).join('');
      box.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-save');
        const t = box.querySelector('[data-title="' + id + '"]').value.trim();
        const bd = box.querySelector('[data-body="' + id + '"]').value;
        if (!t || !bd.trim()) { toast('العنوان والنص مطلوبين', 'bad'); return; }
        b.disabled = true; b.textContent = 'بيحفظ…';
        try {
          const r = await api('/rest/v1/legal_docs?id=eq.' + encodeURIComponent(id), {
            method: 'PATCH', body: { title: t, body: bd, updated_at: new Date().toISOString() }
          });
          if (!Array.isArray(r) || !r.length) throw new Error('مفيش صف اتغير — الحفظ للمالك بس، أو السجل مش موجود');
          b.textContent = 'اتحفظ ✓';
          setTimeout(() => { b.textContent = 'حفظ'; b.disabled = false; }, 1800);
        } catch (e) { b.disabled = false; b.textContent = 'حفظ'; toast('مش قادر أحفظ: ' + (e.message || e), 'bad'); }
      });
    }
    el.querySelector('#lgReload').onclick = load;
    await load();
  }
};
