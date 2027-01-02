/* ShowMasr admin panel — «أنواع الإعلانات»: الأنواع اللي بتظهر في «نوع الإعلان»
   في فورم /ad-request.html على الموقع (جدول public.ad_types).
   الفورم بيقرا الجدول لحظيًا، فأي إضافة أو ترتيب أو إخفاء هنا بيبان على الموقع فورًا من غير نشر.
   الحذف مش بيأثر على الطلبات القديمة: كل طلب محفوظ بنص النوع وقت الإرسال (sm_ad_requests.service). */
VIEWS.adtypes = {
  title: 'أنواع الإعلانات',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>أنواع الإعلانات</b><span class="sp"></span>
      <button class="btn sm" id="atNew">+ نوع جديد</button><button class="btn sm" id="atReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;line-height:1.8;margin-bottom:10px">القايمة دي هي اللي العميل بيشوفها في «نوع الإعلان» على <a href="https://showmasr.com/ad-request.html" target="_blank" rel="noopener">صفحة طلب إعلان</a>. الأصغر في الترتيب بيظهر الأول، واللي مش مفعّل مش بيظهر للعميل.</div>
      <div id="atList"></div>
      <div class="muted" style="font-size:11.5px;line-height:1.8;margin-top:12px">حذف نوع مش بيغيّر الطلبات القديمة — كل طلب محفوظ بنص النوع اللي اتبعت بيه. «تاني — اكتب النوع» ثابت في الفورم ومش جزء من القايمة.</div></div>`;
    const box = $('#atList');
    let rows = [];
    function paint() {
      box.innerHTML = rows.length ? rows.map(o => `<div class="card" style="margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input class="at-name" data-id="${esc(o.id)}" value="${esc(o.name)}" style="flex:1;min-width:180px" aria-label="اسم النوع">
        <input class="at-sort" data-id="${esc(o.id)}" type="number" value="${Number(o.sort || 0)}" style="width:80px" title="الترتيب — الأصغر بيظهر الأول" aria-label="الترتيب">
        <label class="chk"><input type="checkbox" class="at-active" data-id="${esc(o.id)}" ${o.active ? 'checked' : ''}> مفعّل</label>
        <button class="btn sm at-save" data-id="${esc(o.id)}">حفظ</button>
        <button class="btn sm danger at-del" data-id="${esc(o.id)}">حذف</button>
      </div>`).join('') : '<div class="muted">مفيش أنواع بعد.</div>';
      box.querySelectorAll('.at-save').forEach(b => b.onclick = () => save(b.getAttribute('data-id')));
      box.querySelectorAll('.at-del').forEach(b => b.onclick = () => del(b.getAttribute('data-id')));
    }
    async function load() {
      try { rows = await api('/rest/v1/ad_types?select=*&order=sort.asc,id.asc') || []; }
      catch (e) { showErr(box, e); return; }
      paint();
    }
    async function save(id) {
      const g = s => box.querySelector(s + '[data-id="' + id + '"]');
      const body = { name: g('.at-name').value.trim(), sort: Number(g('.at-sort').value || 0), active: g('.at-active').checked };
      if (!body.name) { toast('اكتب اسم النوع', 'bad'); return; }
      try {
        const r = await api('/rest/v1/ad_types?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body });
        if (!Array.isArray(r) || !r.length) throw new Error('مفيش صف اتغير — يمكن مفيش صلاحية');
        toast('اتحفظ — ظاهر على الموقع حالًا', 'ok'); await load();
      } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    }
    function del(id) {
      /* confirm() بتاع المتصفح بيرجع false جوه WebView — بنستخدم مودال اللوحة */
      const r = (rows || []).filter(x => String(x.id) === String(id))[0] || {};
      confirmBox('حذف نوع «' + (r.name || id) + '» من القايمة؟ مش هيظهر للعميل تاني. الطلبات القديمة اللي اتبعتت بالنوع ده هتفضل زي ما هي في سجلاتها.', async () => {
        try {
          await api('/rest/v1/ad_types?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
          toast('اتحذف', 'ok'); await load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      }, 'حذف');
    }
    /* prompt() المتصفح بيرجع فاضي جوه WebView — مودال اللوحة */
    $('#atNew').onclick = () => {
      const m = modal({ title: 'نوع إعلان جديد' });
      const nextSort = rows.length ? (Math.max.apply(null, rows.map(x => Number(x.sort) || 0)) + 10) : 10;
      m.body.innerHTML = `<div class="field"><label>اسم النوع *</label><input id="atNewName" placeholder="مثال: لوحة إعلانية"></div>
        <div class="field" style="margin-top:10px"><label>الترتيب</label><input id="atNewSort" type="number" value="${nextSort}"></div>
        <div class="err-box" id="atNewErr" style="display:none;margin-top:10px"></div>`;
      const nameEl = m.body.querySelector('#atNewName');
      const sortEl = m.body.querySelector('#atNewSort');
      const errEl = m.body.querySelector('#atNewErr');
      const fail = (msg) => { errEl.style.display = ''; errEl.innerHTML = '<b>مش قادر أضيف:</b> ' + esc(msg); };
      const add = document.createElement('button'); add.className = 'btn primary'; add.textContent = 'إضافة';
      add.onclick = async () => {
        const name = nameEl.value.trim();
        if (!name) { errEl.style.display = ''; errEl.innerHTML = '<b>اكتب اسم النوع الأول</b>'; nameEl.focus(); return; }
        add.disabled = true;
        try {
          await api('/rest/v1/ad_types', { method: 'POST', body: { name, sort: Number(sortEl.value || 0), active: true }, prefer: 'return=representation' });
          m.close(); toast('اتضاف — ظاهر على الموقع حالًا', 'ok'); await load();
        } catch (e) { add.disabled = false; fail(errText(e)); }
      };
      const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
      m.foot.prepend(add); m.foot.prepend(cancel);
      setTimeout(() => nameEl.focus(), 50);
    };
    $('#atReload').onclick = load;
    await load();
  }
};
