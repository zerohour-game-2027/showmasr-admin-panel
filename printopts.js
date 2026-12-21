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
      try { await api('/rest/v1/print_options?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body }); toast('اتحفظ', 'ok'); await load(); }
      catch (e) { toast('فشل: ' + e.message, 'bad'); }
    }
    async function del(id) {
      if (!confirm('حذف النوع ده؟ المنتجات اللي مربوطة بيه هتفضل من غير وصف طباعة.')) return;
      try { await api('/rest/v1/print_options?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); toast('اتحذف', 'ok'); await load(); }
      catch (e) { toast('فشل: ' + e.message, 'bad'); }
    }
    $('#poNew').onclick = async () => {
      const name = prompt('اسم نوع الطباعة؟'); if (!name) return;
      const note = prompt('وصف قصير (اختياري)') || null;
      const id = 'po-' + Date.now().toString(36);
      try { await api('/rest/v1/print_options', { method: 'POST', body: { id, name, note, sort: (rows.length + 1) * 10, active: true } }); toast('اتضاف', 'ok'); await load(); }
      catch (e) { toast('فشل: ' + e.message, 'bad'); }
    };
    $('#poReload').onclick = load;
    await load();
  }
};
