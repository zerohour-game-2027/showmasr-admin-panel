/* ShowMasr admin panel — أنواع الطباعة (قايمة يختار منها كل منتج) */
VIEWS.printopts = {
  title: 'أنواع الطباعة',
  async render(el) {
    el.innerHTML = `<div class="panel"><div class="bar"><b>أنواع الطباعة</b><span class="sp"></span>
      <button class="btn sm" id="poNew">+ نوع جديد</button><button class="btn sm" id="poReload">تحديث</button></div>
      <div class="muted" style="font-size:12px;margin-bottom:8px">القايمة دي اللي بتظهر للعميل في المنتج. كل منتج بيتربط بواحدة أو أكتر.</div>
      <div id="poList"></div></div>`;
    const box = $('#poList');
    let rows = [];
    function paint() {
      box.innerHTML = rows.length ? rows.map(o => `<div class="card" style="margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input class="po-name" data-id="${esc(o.id)}" value="${esc(o.name)}" style="flex:1;min-width:180px">
        <input class="po-note" data-id="${esc(o.id)}" value="${esc(o.note || '')}" placeholder="وصف قصير" style="flex:2;min-width:200px">
        <input class="po-sort" data-id="${esc(o.id)}" type="number" value="${Number(o.sort || 0)}" style="width:80px">
        <label class="chk"><input type="checkbox" class="po-active" data-id="${esc(o.id)}" ${o.active ? 'checked' : ''}> مفعّل</label>
        <button class="btn sm po-save" data-id="${esc(o.id)}">حفظ</button>
        <button class="btn sm po-del" data-id="${esc(o.id)}">حذف</button>
      </div>`).join('') : '<div class="muted">مفيش أنواع بعد.</div>';
      box.querySelectorAll('.po-save').forEach(b => b.onclick = () => save(b.getAttribute('data-id')));
      box.querySelectorAll('.po-del').forEach(b => b.onclick = () => del(b.getAttribute('data-id')));
    }
    async function load() {
      try { rows = await api('/rest/v1/print_options?select=*&order=sort.asc') || []; }
      catch (e) { showErr(box, e); return; }
      paint();
    }
    async function save(id) {
      const g = s => box.querySelector(s + '[data-id="' + id + '"]');
      const body = { name: g('.po-name').value.trim(), note: g('.po-note').value.trim() || null, sort: Number(g('.po-sort').value || 0), active: g('.po-active').checked };
      if (!body.name) { toast('اكتب الاسم', 'bad'); return; }
      try { await api('/rest/v1/print_options?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body }); toast('اتحفظ', 'ok'); siteBuildFlag('print_option', id, Object.keys(body || {})); await load(); }
      catch (e) { toast('فشل: ' + errText(e), 'bad'); }
    }
    function del(id) {
      /* confirm() بتاع المتصفح بيرجع false جوه WebView — بنستخدم مودال اللوحة */
      confirmBox('حذف النوع ده؟ المنتجات اللي مربوطة بيه هتفضل من غير وصف طباعة.', async () => {
        try { await api('/rest/v1/print_options?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); toast('اتحذف', 'ok'); await load(); }
        catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      }, 'حذف');
    }
    /* كان prompt() المتصفح — جوه WebView تطبيق الإدارة بيرجع فاضي والزرار يبقى مش بيعمل حاجة */
    $('#poNew').onclick = () => {
      const m = modal({ title: 'نوع طباعة جديد' });
      m.body.innerHTML = `<div class="field"><label>الاسم *</label><input id="poNewName" placeholder="مثال: طباعة ديجيتال"></div>
        <div class="field" style="margin-top:10px"><label>وصف قصير</label><input id="poNewNote" placeholder="اختياري — بيظهر للعميل تحت النوع"></div>
        <div class="err-box" id="poNewErr" style="display:none;margin-top:10px"></div>`;
      const nameEl = m.body.querySelector('#poNewName');
      const noteEl = m.body.querySelector('#poNewNote');
      const errEl = m.body.querySelector('#poNewErr');
      const fail = (msg) => { errEl.style.display = ''; errEl.innerHTML = '<b>مش قادر أضيف:</b> ' + esc(msg); };
      const add = document.createElement('button'); add.className = 'btn primary'; add.textContent = 'إضافة';
      add.onclick = async () => {
        const name = nameEl.value.trim();
        if (!name) { errEl.style.display = ''; errEl.innerHTML = '<b>اكتب اسم النوع الأول</b>'; nameEl.focus(); return; }
        add.disabled = true;
        const id = 'po-' + Date.now().toString(36);
        try {
          await api('/rest/v1/print_options', { method: 'POST', body: { id, name, note: noteEl.value.trim() || null, sort: (rows.length + 1) * 10, active: true }, prefer: 'return=representation' });
          m.close(); toast('اتضاف', 'ok'); await load();
        } catch (e) { add.disabled = false; fail(e.message || e); }
      };
      const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'إلغاء'; cancel.onclick = m.close;
      m.foot.prepend(add); m.foot.prepend(cancel);
      setTimeout(() => nameEl.focus(), 50);
    };
    $('#poReload').onclick = load;
    await load();
  }
};
