/* أخطاء العملاء على الموقع — بتتسجل من showmasr.com في public.site_errors */
VIEWS.errors = {
  title: 'أخطاء العملاء',
  async render(el) {
    el.innerHTML = `<div class="card">
      <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <b>أخطاء العملاء على الموقع</b><span class="sp" style="flex:1"></span>
        <label class="muted" style="display:flex;gap:6px;align-items:center;font-size:12px"><input type="checkbox" id="errOpen" checked> اللي لسه متصلحش</label>
        <button class="btn sm" id="errReload">تحديث</button>
      </div>
      <div class="muted" style="font-size:12px;margin-top:4px">أي خطأ في جافاسكريبت أو في طلب/دخول/رفع على الموقع بيظهر هنا في نفس اللحظة.</div>
      <div id="errList" style="margin-top:12px" class="muted">جارٍ التحميل…</div>
    </div>`;
    const list = el.querySelector('#errList');
    const KIND = { js: 'خطأ سكربت', promise: 'وعد فاشل', api: 'طلب فاشل', network: 'اتصال', resource: 'ملف مش بيتحمّل', test: 'اختبار' };
    async function load() {
      /* ممكن الطلب يرجع بعد ما الشاشة اتغيّرت (تاب تاني/صفحة تانية) — ساعتها العناصر مش موجودة */
      const openEl = el.querySelector('#errOpen');
      if (!openEl) return;
      const openOnly = openEl.checked;
      list.innerHTML = '<div class="muted">جارٍ التحميل…</div>';
      let rows = [];
      try {
        rows = await api('/rest/v1/site_errors?select=*&order=created_at.desc&limit=300' + (openOnly ? '&fixed=eq.false' : ''));
      } catch (e) { list.innerHTML = '<div class="muted">' + esc(e.message || 'مش قادر أقرأ الأخطاء') + '</div>'; return; }
      if (!rows.length) { list.innerHTML = '<div class="muted">مفيش أخطاء ' + (openOnly ? 'مفتوحة' : 'مسجلة') + ' دلوقتي.</div>'; return; }
      /* نفس الخطأ المتكرر بيتجمع في سطر واحد بعدّاد */
      const groups = {};
      rows.forEach(r => {
        const k = (r.kind || '') + '|' + (r.page || '') + '|' + String(r.message || '').slice(0, 120);
        (groups[k] = groups[k] || { n: 0, last: r, first: r }).n++;
        if (new Date(r.created_at) > new Date(groups[k].last.created_at)) groups[k].last = r;
      });
      const items = Object.values(groups).sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
      list.innerHTML = items.map((g, i) => {
        const r = g.last;
        const when = new Date(r.created_at).toLocaleString('ar-EG', { hour12: true });
        return `<div class="card" style="margin-bottom:10px;padding:12px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <span class="pill" style="background:#FDE8EF;color:#B0135A;font-size:11px;padding:2px 8px;border-radius:999px">${esc(KIND[r.kind] || r.kind || 'خطأ')}</span>
            ${g.n > 1 ? `<span class="pill" style="background:#FFF1E6;color:#A6531B;font-size:11px;padding:2px 8px;border-radius:999px">${g.n} مرة</span>` : ''}
            <b style="font-size:13px">${esc(r.page || '')}</b>
            ${r.product_id ? `<span class="muted" style="font-size:11.5px">منتج: ${esc(r.product_id)}</span>` : ''}
            <span class="sp" style="flex:1"></span>
            <span class="muted" style="font-size:11.5px">${esc(when)}</span>
          </div>
          <div style="margin-top:6px;font-size:13px;line-height:1.7;word-break:break-word">${esc(r.message || '')}</div>
          ${r.detail ? `<details style="margin-top:6px"><summary class="muted" style="font-size:11.5px;cursor:pointer">التفاصيل</summary><pre style="white-space:pre-wrap;font-size:11px;color:#6b7280;max-height:180px;overflow:auto">${esc(r.detail)}</pre></details>` : ''}
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            ${r.url ? `<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">افتح الصفحة</a>` : ''}
            <button class="btn sm" data-fix="${esc(r.id)}">اتصلح</button>
            <button class="btn sm" data-copy="${i}">انسخ النص</button>
          </div>
          <div class="muted" style="font-size:11px;margin-top:6px">${esc((r.user_agent || '').slice(0, 90))}</div>
        </div>`;
      }).join('');
      list.querySelectorAll('[data-fix]').forEach(b => b.onclick = async () => {
        try {
          /* بنتأكد من الصف اللي رجع من السيرفر — «اتصلح» ماتتقالش غير لما القيمة توصل فعلًا */
          const r = await api('/rest/v1/site_errors?id=eq.' + encodeURIComponent(b.dataset.fix), { method: 'PATCH', body: { fixed: true, seen: true } });
          if (!Array.isArray(r) || !r.length || r[0].fixed !== true) throw new Error('الصف ماتحدّثش على السيرفر');
          toast('اتعلم كمتصلح'); load();
        } catch (e) { toast(errText(e) || 'مش قادر أحدّث', 'err'); }
      });
      list.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => {
        const r = items[Number(b.dataset.copy)].last;
        const t = [r.kind, r.page, r.product_id, r.message, r.detail, r.url, r.user_agent].filter(Boolean).join('\n');
        navigator.clipboard.writeText(t).then(() => toast('اتنسخ'), () => toast('مش قادر أنسخ', 'err'));
      });
    }
    const reloadEl = el.querySelector('#errReload'), openEl0 = el.querySelector('#errOpen');
    if (reloadEl) reloadEl.onclick = load;
    if (openEl0) openEl0.onchange = load;
    load();
  }
};
