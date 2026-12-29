/* ShowMasr admin panel — categories, product groups, ads, platforms */

/* رفع صورة القسم/الفئة: مفتاح ASCII مولّد (اسم القسم عربي — ومفاتيح التخزين العربية بتترفض)
   + معاينة + خطأ ظاهر جوه الفورم بدل توست بيطير. */
function imgPicker(o) {
  const inp = $('#' + o.input), btn = $('#' + o.btn), fi = $('#' + o.file), prev = $('#' + o.prev), err = $('#' + o.err);
  if (!inp || !btn || !fi) return;
  const paint = () => {
    const v = (inp.value || '').trim();
    if (prev) prev.innerHTML = v ? `<img src="${esc(v)}" alt="" style="max-width:200px;max-height:200px;border-radius:10px;border:1px solid var(--line);object-fit:cover">` : '<span class="muted" style="font-size:12px">مفيش صورة</span>';
  };
  paint();
  inp.onchange = paint;
  btn.onclick = () => fi.click();
  fi.onchange = async () => {
    const f = fi.files && fi.files[0]; if (!f) return;
    if (err) { err.style.display = 'none'; err.textContent = ''; }
    const old = btn.textContent; btn.disabled = true; btn.textContent = 'بيرفع…';
    try {
      if (!/^image\//.test(f.type || '')) throw new Error('الملف لازم يكون صورة (JPG أو PNG).');
      const out = await smProcess(f, 1080, 0.85);
      /* نفس المسار في التخزين وفي الرابط — المزامنة بتنزّل البايتات من المسار اللي في الرابط */
      const path = o.folder + '/' + keySeg(typeof o.seed === 'function' ? o.seed() : o.seed) + '/' + siteImgName('.jpg');
      const url = await siteUpload(path, out.clean);
      inp.value = url;
      paint();
      toast('الصورة اترفعت — هتظهر على الموقع خلال ٥ دقايق', 'ok');
    } catch (e) {
      const m = String(e.message || e);
      if (err) { err.style.display = ''; err.textContent = 'الصورة مش اترفعت: ' + m; }
      else toast('الصورة مش اترفعت: ' + m, 'bad');
    } finally { btn.disabled = false; btn.textContent = old; fi.value = ''; }
  };
}
function imgFieldHtml(ids, value) {
  return `<div class="field" style="grid-column:1/-1"><label>الصورة</label>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <input id="${ids.input}" dir="ltr" value="${esc(value || '')}" placeholder="https://…" style="flex:1;min-width:200px">
      <input type="file" id="${ids.file}" accept="image/*" style="display:none">
      <button class="btn sm" type="button" id="${ids.btn}">ارفع صورة</button>
    </div>
    <div id="${ids.prev}" style="margin-top:8px"></div>
    <div class="err-box" id="${ids.err}" style="display:none;margin:8px 0 0"></div></div>`;
}

/* ---------- shared: simple table view helper ---------- */
function simpleTable(el, opts) {
  el.innerHTML = `<div class="panel"><div class="bar"><b>${esc(opts.title)}</b><div class="sp"></div><button class="btn primary" data-add>${esc(opts.addLabel || '+ جديد')}</button></div><div data-tbl></div></div>`;
  el.querySelector('[data-add]').onclick = () => opts.onAdd();
  const box = el.querySelector('[data-tbl]');
  return { load: () => opts.load(box) };
}

/* ---------- categories ---------- */
VIEWS.categories = {
  title: 'الأقسام والفئات',
  async render(el) {
    el.innerHTML = `<div id="cats"></div><div id="groups" style="margin-top:20px"></div>`;
    /* categories */
    const c = simpleTable($('#cats'), {
      title: 'الأقسام الرئيسية', addLabel: '+ قسم',
      load: async (box) => {
        box.innerHTML = '<div class="empty">جاري التحميل…</div>';
        try {
          const rows = await api('/rest/v1/categories?select=*&order=sort.asc');
          box.innerHTML = rows.length ? `<table><thead><tr><th>الاسم</th><th>الكود</th><th>ترتيب</th><th>ظاهر</th><th></th></tr></thead><tbody>` +
            rows.map(r => `<tr><td><b>${esc(r.name)}</b>${r.description ? `<div class="muted" style="font-size:12px;line-height:1.7;max-width:340px">${esc(String(r.description).slice(0,90))}${String(r.description).length > 90 ? '…' : ''}</div>` : ''}</td><td class="mono">${esc(r.id)}</td><td class="num">${r.sort == null ? '' : r.sort}</td>
              <td>${r.visible ? '<span class="pill ok">ظاهر</span>' : '<span class="pill">مخفي</span>'}</td>
              <td class="row-actions"><button class="btn sm" data-e="${esc(r.id)}">تعديل</button><button class="btn sm" data-gadd="${esc(r.id)}">+ فئة</button><button class="btn sm danger" data-cdel="${esc(r.id)}">حذف</button></td></tr>`).join('') + '</tbody></table>'
            : '<div class="empty">مفيش أقسام</div>';
          box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => catEdit(rows.find(x => x.id === b.getAttribute('data-e'))));
          box.querySelectorAll('[data-cdel]').forEach(b => b.onclick = () => catDelete(rows.find(x => x.id === b.getAttribute('data-cdel'))));
          /* «+ فئة» من جوه القسم: القسم بيتحدد لوحده على القسم اللي فتحت منه */
          box.querySelectorAll('[data-gadd]').forEach(b => b.onclick = () => grpEdit(null, rows, b.getAttribute('data-gadd')));
        } catch (e) { showErr(box, e); }
      },
      onAdd: () => catEdit(null)
    });
    function catEdit(row) {
      const m = modal({ title: row ? 'تعديل قسم' : 'قسم جديد' });
      m.body.innerHTML = `<div class="grid2">
        <div class="field"><label>الاسم *</label><input id="c_name" value="${esc(row ? row.name : '')}"></div>
        <div class="field" style="grid-column:1/-1"><label>الوصف (بيظهر تحت اسم القسم في الموقع)</label><textarea id="c_desc" rows="3" placeholder="سيبه فاضي لو مش عايز وصف يظهر">${esc(row && row.description ? row.description : '')}</textarea></div>
        <div class="field"><label>الكود (id)</label><input id="c_id" value="${esc(row ? row.id : 'هيتكتب زي الاسم بالظبط')}" disabled></div>
        <div class="field"><label>الترتيب</label><input id="c_sort" type="number" value="${row && row.sort != null ? row.sort : 0}"></div>
        ${imgFieldHtml({ input: 'c_img', btn: 'c_imgbtn', file: 'c_imgfile', prev: 'c_imgprev', err: 'c_imgerr' }, row && row.image_url)}
      </div>
      ${row ? '<div class="err-box" style="margin:10px 0 0;background:#fdf8ec;border-color:#f0d9a8;color:#7a5200">تنبيه: المنتجات مخزّنة باسم القسم نفسه، فتغيير الاسم هنا مش بيعيد تسمية المنتجات القديمة — الأفضل تسيب الاسم زي ما هو وتغيّر الصورة أو الترتيب.</div>'
        : '<div class="err-box" style="margin:10px 0 0;background:#fdf8ec;border-color:#f0d9a8;color:#7a5200">كود القسم بيتكتب زي الاسم بالظبط، عشان المنتج يتخزن بنفس القسم اللي تطبيق الإدارة والتطبيق بيقراه. أي قسم ظاهر هنا بيظهر في الموقع — والفئة بتظهر جواه لما يكون فيها منتج واحد على الأقل.</div>'}<label class="chk" style="margin-top:12px"><input type="checkbox" id="c_vis" ${!row || row.visible ? 'checked' : ''}> ظاهر في الموقع والتطبيق</label>`;
      imgPicker({ input: 'c_img', btn: 'c_imgbtn', file: 'c_imgfile', prev: 'c_imgprev', err: 'c_imgerr', folder: 'org/categories', seed: () => (row && row.id) || $('#c_name').value || 'new' });
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'حفظ';
      b.onclick = async () => {
        try {
          const body = { name: $('#c_name').value.trim(), description: $('#c_desc').value.trim() || null, sort: Number($('#c_sort').value) || 0, visible: $('#c_vis').checked, image_url: $('#c_img').value.trim() || null };
          if (!body.name) throw new Error('الاسم مطلوب');
          if (row) await api('/rest/v1/categories?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body, prefer: 'return=minimal' });
          else { body.id = body.name; await api('/rest/v1/categories', { method: 'POST', body, prefer: 'return=minimal' }); }
          m.close(); toast('اتحفظ', 'ok'); siteBuildFlag('category', row ? row.id : body.id, Object.keys(body)); CATS.list = []; c.load(); g.load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      };
      m.foot.prepend(b);
    }
    c.load();

    /* groups */
    const g = simpleTable($('#groups'), {
      title: 'الفئات الفرعية (المجلدات)', addLabel: '+ فئة',
      load: async (box) => {
        box.innerHTML = '<div class="empty">جاري التحميل…</div>';
        try {
          const [rows, cats, prods] = await Promise.all([
            api('/rest/v1/product_groups?select=*&order=cat.asc,sort.asc'),
            api('/rest/v1/categories?select=id,name,visible&order=sort.asc'),
            api('/rest/v1/products?select=id,group_id,active&limit=2000')
          ]);
          /* عدد منتجات كل فئة — الفئة من غير منتجات مش بتظهر في الموقع ولا التطبيق، فبنقولها في الجدول */
          const byG = {};
          (prods || []).forEach(p => { const k = p.group_id || ''; if (!k) return; const o = byG[k] || (byG[k] = { all: 0, on: 0 }); o.all++; if (p.active) o.on++; });
          box.innerHTML = rows.length ? `<table><thead><tr><th>الاسم</th><th>القسم</th><th>ترتيب</th><th>مفعّل</th><th>منتجات</th><th></th></tr></thead><tbody>` +
            rows.map(r => {
              /* عمود «القسم» بيعرض اسم القسم الحالي مش الكود القديم — الاسم ممكن يتغيّر والكود ثابت */
              const catRow = cats.find(x => x.id === r.cat);
              const catTxt = !r.cat ? '<span class="muted">—</span>'
                : (!catRow ? esc(r.cat) + ' <span class="pill warn">قسم مش موجود</span>'
                           : esc(catRow.name) + (catRow.visible === false ? ' <span class="pill warn">مخفي في الموقع</span>' : ''));
              const pc = byG[r.id] || { all: 0, on: 0 };
              const pTxt = pc.on ? String(pc.on) + (pc.all > pc.on ? ` <span class="muted" style="font-size:11px">(${pc.all})</span>` : '')
                                 : '<span class="pill warn">مفيش — مش ظاهرة</span>';
              return `<tr><td><b>${esc(r.name)}</b><div class="muted mono">${esc(r.id)}</div>${r.description ? `<div class="muted" style="font-size:12px;line-height:1.7;max-width:340px">${esc(String(r.description).slice(0,90))}${String(r.description).length > 90 ? '…' : ''}</div>` : ''}</td><td>${catTxt}</td>
              <td class="num">${r.sort == null ? '' : r.sort}</td>
              <td>${r.active ? '<span class="pill ok">مفعّل</span>' : '<span class="pill">مخفي</span>'}</td>
              <td class="num">${pTxt}</td>
              <td class="row-actions"><button class="btn sm" data-e="${esc(r.id)}">تعديل</button><button class="btn sm danger" data-gdel="${esc(r.id)}">حذف</button></td></tr>`;
            }).join('') + '</tbody></table>'
            : '<div class="empty">مفيش فئات</div>';
          box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => grpEdit(rows.find(x => x.id === b.getAttribute('data-e')), cats));
          box.querySelectorAll('[data-gdel]').forEach(b => b.onclick = () => grpDelete(rows.find(x => x.id === b.getAttribute('data-gdel'))));
        } catch (e) { showErr(box, e); }
      },
      onAdd: async () => grpEdit(null, await api('/rest/v1/categories?select=id,name,visible,sort&order=sort.asc'))
    });
    /* حذف قسم: المنتجات اللي جواه بتمنع الحذف (بنقول السبب في نافذة مش توست).
       الفئات الفرعية الفاضية بتتمسح معاه في نفس الخطوة بعد تأكيد بيسمّيها. */
    async function catDelete(row) {
      if (!row) return;
      let gs = [], pN = 0;
      try {
        gs = await api('/rest/v1/product_groups?select=id,name&cat=eq.' + encodeURIComponent(row.id)) || [];
        const ps = await api('/rest/v1/products?select=id&cat=eq.' + encodeURIComponent(row.id) + '&limit=1000') || [];
        pN = ps.length;
      } catch (e) { alertBox('مش قادر أتأكد من اللي تحت القسم ده دلوقتي (' + e.message + ') — جرّب تاني بعد لحظة.', 'الحذف مش اتم'); return; }
      if (pN) {
        alertBox('القسم «' + row.name + '» فيه ' + pN + ' منتج، فمش هينفع يتحذف.\nانقل المنتجات لقسم تاني من شاشة المنتجات، وبعدين امسح القسم.', 'مش هينفع نحذف القسم');
        return;
      }
      const extra = gs.length ? '\nومعاه هيتحذف ' + gs.length + ' فئة فرعية: ' + gs.map(g => '«' + g.name + '»').join('، ') : '';
      confirmBox('هتحذف القسم «' + row.name + '» نهائيًا؟' + extra + '\nمش هيظهر في الموقع ولا التطبيق، والخطوة دي مش بترجع.', async () => {
        try {
          for (const g of gs) await api('/rest/v1/product_groups?id=eq.' + encodeURIComponent(g.id), { method: 'DELETE', prefer: 'return=minimal' });
          await api('/rest/v1/categories?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE', prefer: 'return=minimal' });
          toast('اتحذف القسم' + (gs.length ? ' ومعاه ' + gs.length + ' فئة' : ''), 'ok');
          CATS.list = []; c.load(); g.load();
        } catch (e) {
          alertBox('الحذف وقف: ' + e.message + '\nلو القسم لسه موجود، شوف الفئات الفرعية اللي تحته وامسحها الأول وجرّب تاني.', 'الحذف مش اتم');
          c.load(); g.load();
        }
      }, 'احذف');
    }
    /* حذف فئة فرعية: المنتجات اللي عليها بتمنع الحذف — بنقول السبب في نافذة. */
    async function grpDelete(row) {
      if (!row) return;
      let pN = 0;
      try {
        const ps = await api('/rest/v1/products?select=id&group_id=eq.' + encodeURIComponent(row.id) + '&limit=1000') || [];
        pN = ps.length;
      } catch (e) { alertBox('مش قادر أتأكد من منتجات الفئة دي دلوقتي (' + e.message + ') — جرّب تاني بعد لحظة.', 'الحذف مش اتم'); return; }
      if (pN) {
        alertBox('الفئة «' + row.name + '» فيها ' + pN + ' منتج، فمش هينفع تتحذف.\nانقل المنتجات لفئة تانية (أو امسحها) وبعدين امسح الفئة.', 'مش هينفع نحذف الفئة');
        return;
      }
      confirmBox('هتحذف الفئة «' + row.name + '» نهائيًا؟ الخطوة دي مش بترجع.', async () => {
        try {
          await api('/rest/v1/product_groups?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE', prefer: 'return=minimal' });
          toast('اتحذفت الفئة', 'ok'); CATS.groups = []; g.load(); c.load();
        } catch (e) {
          alertBox('الحذف مش اتم: ' + e.message + '\nحدّث الصفحة وجرّب تاني، ولو كررت قوللي.', 'الحذف مش اتم');
        }
      }, 'احذف');
    }

    /* القسم في الفئة اختيار من الأقسام اللي في اللوحة (مش كتابة حرة)، وبيتحدد لوحده على القسم
       اللي فتحت الفئة منه. الموقع بيعرض أي قسم ظاهر عنده فئة فيها منتجات — عشان كده بنحذّر
       لو القسم مخفي أو الفئة من غير منتجات. */
    /* ---------- إعدادات الفئة اللي بتتنقل للمنتجات الجديدة ----------
       كل عمود NULL = «مش محدد في الفئة»، والمنتج الجديد مابياخدش قيمة من الفئة.
       مفيش أي default على الأعمدة دي في الداتابيز، ومفيش أي منتج موجود بيتغيّر. */
    const INH_FIELDS = ['print_enabled','print_mode','print_required','print_min','print_color_names','print_faces_max','print_option_ids','min_qty','step','unit_kind','pricing_mode','tiers','qty_discounts','design_fee_layout','design_fee_logo','design_extra_price','custom_size_enabled'];
    function inheritHtml(row) {
      const g = row || {};
      /* صلاحية الأسعار بتتقرا وقت الرسم مش وقت تحميل الملف — الصلاحيات بتتحمّل بعد تسجيل الدخول */
      const PXV = (typeof can === 'function') ? can('prices_edit') : false;
      const ROV = PXV ? '' : ' readonly style="background:#f6f7f9"';
      const DISV = PXV ? '' : ' disabled';
      const anySet = INH_FIELDS.some(k => g[k] !== null && g[k] !== undefined);
      const tri = (id, label, v, hint) => `<div class="field"><label>${label}</label>
        <select id="${id}">
          <option value=""${v == null ? ' selected' : ''}>غير محدد في الفئة</option>
          <option value="1"${v === true ? ' selected' : ''}>نعم</option>
          <option value="0"${v === false ? ' selected' : ''}>لا</option>
        </select>${hint ? `<small>${hint}</small>` : ''}</div>`;
      const num = (id, label, v, hint, lock) => `<div class="field"><label>${label}</label><input id="${id}" type="number" step="any" value="${v == null ? '' : esc(String(v))}" placeholder="غير محدد"${lock ? ROV : ''}>${hint ? `<small>${hint}</small>` : ''}</div>`;
      const txt = (id, label, v, hint) => `<div class="field"><label>${label}</label><input id="${id}" dir="ltr" value="${v == null ? '' : esc(String(v))}" placeholder="غير محدد">${hint ? `<small>${hint}</small>` : ''}</div>`;
      const jsn = (id, label, v, hint, lock) => `<div class="field"><label>${label}</label><input id="${id}" class="mono" dir="ltr" value="${v == null ? '' : esc(typeof jv === 'function' ? jv(v) : JSON.stringify(v))}" placeholder="غير محدد"${lock ? ROV : ''}>${hint ? `<small>${hint}</small>` : ''}</div>`;
      const pm = g.print_mode == null ? '' : String(g.print_mode);
      const pr = g.pricing_mode == null ? '' : String(g.pricing_mode);
      const pmodeOpts = [['legacy', 'سعر أساسي + شرائح'], ['simple', 'سعر واحد لكل قطعة'], ['tier', 'شرائح سعرية'], ['material', 'مواد / مقاسات']];
      if (pr && !pmodeOpts.some(o => o[0] === pr)) pmodeOpts.push([pr, pr + ' — قيمة محفوظة']);
      return `<details class="adv" style="margin-top:12px"${anySet ? ' open' : ''}>
        <summary>إعدادات تتنقل للمنتجات الجديدة في الفئة</summary>
        <div class="muted" style="font-size:12px;margin:6px 0 10px">أي خانة تسيبها «غير محدد» معناها إن المنتج الجديد مش هياخد قيمة من الفئة — مش صفر. اللي تحدده هنا بيتنسخ للمنتجات اللي بتتضاف للفئة دي بعد كده، والمنتجات الموجودة مابتتغيّرش.</div>
        <div class="grid3">
          ${tri('g_print_enabled', 'الطباعة متاحة', g.print_enabled, 'لو «لا» الفئة كلها سادة')}
          <div class="field"><label>نوع الطلب</label><select id="g_print_mode">
            <option value=""${pm === '' ? ' selected' : ''}>غير محدد في الفئة</option>
            <option value="plain_and_print"${pm === 'plain_and_print' ? ' selected' : ''}>سادة وطباعة</option>
            <option value="plain_only"${pm === 'plain_only' ? ' selected' : ''}>سادة بس</option>
            <option value="print_only"${pm === 'print_only' ? ' selected' : ''}>طباعة بس</option>
          </select></div>
          ${tri('g_print_required', 'الطباعة إلزامية', g.print_required)}
          ${num('g_print_min', 'أقل كمية مطبوع', g.print_min)}
          ${num('g_print_faces_max', 'أقصى عدد أوجه', g.print_faces_max, '1 أو 2')}
          ${tri('g_print_color_names', 'أسماء الألوان', g.print_color_names, 'بتظهر وإجبارية؟')}
        </div>
        <div class="field" style="margin-top:10px"><label>أنواع الطباعة المتاحة</label>
          <div id="g_printopts" style="display:flex;flex-wrap:wrap;gap:6px"></div>
          <small id="g_printopts_hint">لو مختارتش حاجة = غير محدد في الفئة</small></div>
        <div class="grid3" style="margin-top:10px">
          ${num('g_min_qty', 'أقل كمية سادة', g.min_qty)}
          ${num('g_step', 'خطوة الكمية', g.step)}
          ${txt('g_unit_kind', 'نوع الوحدة (unit_kind)', g.unit_kind)}
          <div class="field"><label>نظام التسعير</label><select id="g_pricing_mode"${DISV}>
            <option value=""${pr === '' ? ' selected' : ''}>غير محدد في الفئة</option>
            ${pmodeOpts.map(o => `<option value="${esc(o[0])}"${pr === o[0] ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}
          </select></div>
          ${num('g_design_fee_layout', 'رسم تصميم لاي أوت', g.design_fee_layout, '', !PXV)}
          ${num('g_design_fee_logo', 'رسم تصميم لوجو', g.design_fee_logo, '', !PXV)}
          ${num('g_design_extra_price', 'تصميم إضافي', g.design_extra_price, '', !PXV)}
          ${tri('g_custom_size_enabled', 'المقاس المخصوص متاح', g.custom_size_enabled)}
        </div>
        <div class="grid2" style="margin-top:10px">
          ${jsn('g_tiers', 'شرائح السعر (tiers — JSON)', g.tiers, 'مصفوفة شرائح: الكمية والسعر', !PXV)}
          ${jsn('g_qty_discounts', 'خصومات الكمية (qty_discounts — JSON)', g.qty_discounts, 'مثال: {"100":5,"500":10}', !PXV)}
        </div>
      </details>`;
    }
    function inheritBody() {
      const PXV = (typeof can === 'function') ? can('prices_edit') : false;
      const triVal = (sel) => { const v = $(sel).value; return v === '' ? null : v === '1'; };
      const numVal = (sel) => { const v = $(sel).value.trim(); return v === '' ? null : Number(v); };
      const txtVal = (sel) => { const v = $(sel).value.trim(); return v === '' ? null : v; };
      const jsonVal = (sel, label) => { const v = $(sel).value.trim(); if (!v) return null; try { return JSON.parse(v); } catch (e) { throw new Error(label + ' مش JSON صح'); } };
      const out = {
        print_enabled: triVal('#g_print_enabled'),
        print_mode: txtVal('#g_print_mode'),
        print_required: triVal('#g_print_required'),
        print_min: numVal('#g_print_min'),
        print_color_names: triVal('#g_print_color_names'),
        print_faces_max: numVal('#g_print_faces_max'),
        print_option_ids: (window.__gPick && window.__gPick.length) ? window.__gPick.slice() : null,
        min_qty: numVal('#g_min_qty'),
        step: numVal('#g_step'),
        unit_kind: txtVal('#g_unit_kind'),
        pricing_mode: txtVal('#g_pricing_mode'),
        tiers: jsonVal('#g_tiers', 'شرائح السعر'),
        qty_discounts: jsonVal('#g_qty_discounts', 'خصومات الكمية'),
        design_fee_layout: numVal('#g_design_fee_layout'),
        design_fee_logo: numVal('#g_design_fee_logo'),
        design_extra_price: numVal('#g_design_extra_price'),
        custom_size_enabled: triVal('#g_custom_size_enabled')
      };
      /* من غير «تعديل الأسعار»: أسعار الفئة مابتتبعتش، والقيم المحفوظة بتفضل زي ما هي */
      if (!PXV) { ['pricing_mode','tiers','qty_discounts','design_fee_layout','design_fee_logo','design_extra_price'].forEach(k => { delete out[k]; }); }
      return out;
    }
    /* اختيار أنواع الطباعة للفئة — نفس أزرار محرر المنتج */
    async function inheritPick(row) {
      const box = $('#g_printopts'); if (!box) return;
      window.__gPick = Array.isArray(row && row.print_option_ids) ? row.print_option_ids.slice() : [];
      let opts = [];
      try { opts = await api('/rest/v1/print_options?select=id,name,note,active&active=eq.true&order=sort.asc') || []; } catch (e) { opts = []; }
      if (!opts.length) { box.innerHTML = '<span class="muted">مفيش أنواع طباعة في القايمة — ضيفها من «الإدارة ← أنواع الطباعة».</span>'; return; }
      const paint = () => {
        box.innerHTML = opts.map(o => `<button type="button" class="btn sm${window.__gPick.includes(o.id) ? ' primary' : ''}" data-gpo="${esc(o.id)}" title="${esc(o.note || '')}">${esc(o.name)}</button>`).join('');
        box.querySelectorAll('[data-gpo]').forEach(b => b.onclick = () => {
          const id = b.getAttribute('data-gpo');
          const i = window.__gPick.indexOf(id);
          if (i >= 0) window.__gPick.splice(i, 1); else window.__gPick.push(id);
          paint();
        });
      };
      paint();
    }
    async function grpEdit(row, cats, presetCat) {
      const catsAll = (cats || []).slice().sort((a, b) => (a.sort == null ? 0 : a.sort) - (b.sort == null ? 0 : b.sort));
      let pAll = 0, pOn = 0;
      if (row) {
        try {
          const ps = await api('/rest/v1/products?select=id,active&group_id=eq.' + encodeURIComponent(row.id) + '&limit=2000') || [];
          pAll = ps.length; pOn = ps.filter(x => x.active).length;
        } catch (e) { pAll = -1; }
      }
      const cur = row && row.cat ? String(row.cat) : '';
      const known = catsAll.some(c => c.id === cur);
      const def = cur && known ? cur : (!cur && presetCat && catsAll.some(c => c.id === presetCat) ? presetCat : '');
      const catSel = (def ? '' : '<option value="" selected>— اختار القسم —</option>')
        + catsAll.map(c => `<option value="${esc(c.id)}" ${def === c.id ? 'selected' : ''}>${esc(c.name || c.id)}${c.visible === false ? ' — مخفي في الموقع' : ''}</option>`).join('')
        + (cur && !known ? `<option value="${esc(cur)}" selected>${esc(cur)} — القسم مش موجود</option>` : '');
      const warn = [];
      const selRow = catsAll.find(c => c.id === (def || cur));
      if (cur && !known) warn.push('الفئة دي متسجلة تحت قسم «' + cur + '» مش موجود في الأقسام — اختار قسم موجود واحفظ.');
      if (selRow && selRow.visible === false) warn.push('القسم «' + (selRow.name || selRow.id) + '» مخفي في الموقع والتطبيق، فالفئة مش هتظهر لحد ما تظهر القسم.');
      if (!row) warn.push('الفئة الجديدة مش هتظهر في الموقع ولا التطبيق لحد ما تضيف لها منتج.');
      else if (pOn === 0) warn.push('الفئة دي ملهاش منتجات، فمش ظاهرة في الموقع ولا التطبيق لحد ما تضيف لها منتج.');
      const m = modal({ title: row ? 'تعديل فئة' : 'فئة جديدة' });
      m.body.innerHTML = `${warn.length ? `<div class="err-box" style="margin:0 0 12px;background:#fdf8ec;border-color:#f0d9a8;color:#7a5200">${warn.join('<br>')}</div>` : ''}<div class="grid2">
        <div class="field"><label>الاسم *</label><input id="g_name" value="${esc(row ? row.name : '')}"></div>
        <div class="field" style="grid-column:1/-1"><label>الوصف (بيظهر تحت اسم الفئة في الموقع)</label><textarea id="g_desc" rows="3" placeholder="سيبه فاضي لو مش عايز وصف يظهر">${esc(row && row.description ? row.description : '')}</textarea></div>
        <div class="field"><label>الكود (id)</label><input id="g_id" value="${esc(row ? row.id : '')}" ${row ? 'disabled' : ''} placeholder="g-..."></div>
        <div class="field"><label>القسم</label><select id="g_cat">${catSel}</select></div>
        <div class="field"><label>الترتيب</label><input id="g_sort" type="number" value="${row && row.sort != null ? row.sort : 0}"></div>
        ${imgFieldHtml({ input: 'g_img', btn: 'g_imgbtn', file: 'g_imgfile', prev: 'g_imgprev', err: 'g_imgerr' }, row && row.image_url)}
      </div><label class="chk" style="margin-top:12px"><input type="checkbox" id="g_act" ${!row || row.active ? 'checked' : ''}> مفعّل</label>
      ${inheritHtml(row)}`;
      imgPicker({ input: 'g_img', btn: 'g_imgbtn', file: 'g_imgfile', prev: 'g_imgprev', err: 'g_imgerr', folder: 'org/product_groups', seed: () => (row && row.id) || $('#g_id').value || $('#g_name').value || 'new' });
      inheritPick(row);
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'حفظ';
      b.onclick = async () => {
        try {
          const body = { name: $('#g_name').value.trim(), description: $('#g_desc').value.trim() || null, cat: $('#g_cat').value, sort: Number($('#g_sort').value) || 0, active: $('#g_act').checked, image_url: $('#g_img').value.trim() || null };
          /* إعدادات الفئة اللي بتتنقل للمنتجات الجديدة — بتتحفظ زي ما هي، والفاضي بيتحفظ NULL */
          Object.assign(body, inheritBody());
          if (!body.name) throw new Error('الاسم مطلوب');
          if (!body.cat) throw new Error('اختار القسم الأول');
          if (row) await api('/rest/v1/product_groups?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body, prefer: 'return=minimal' });
          else { body.id = $('#g_id').value.trim() || ('g-' + Date.now().toString(36)); await api('/rest/v1/product_groups', { method: 'POST', body, prefer: 'return=minimal' }); }
          m.close(); toast('اتحفظ', 'ok'); siteBuildFlag('group', row ? row.id : body.id, Object.keys(body)); CATS.groups = []; g.load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      };
      m.foot.prepend(b);
    }
    g.load();
    /* نفس الحكاية للفئات والأقسام: الجدول بيتحدّث لوحده وهو مفتوح */
    if (window.__catTick) { clearInterval(window.__catTick); window.__catTick = null; }
    const catRefresh = () => {
      if (S.page !== 'products' && S.page !== 'categories') return;
      if (!document.body.contains(el) || document.querySelector('.modal-bg')) return;
      try { c.load(); g.load(); } catch (e) { }
    };
    window.__catTick = setInterval(catRefresh, 30000);
    if (window.__catVis) document.removeEventListener('visibilitychange', window.__catVis);
    window.__catVis = () => { if (!document.hidden) catRefresh(); };
    document.addEventListener('visibilitychange', window.__catVis);
  }
};

/* ---------- ads ---------- */
/* لينك الإعلان ممكن يكون اسم ملف في bucket «ads» (القديم) أو لينك كامل على الموقع (الجديد) */
const adUrl = (f) => !f ? null : (/^https?:\/\//i.test(String(f)) ? String(f).trim() : BUCKET_ADS + encodeURIComponent(String(f).trim()));
VIEWS.ads = {
  title: 'الإعلانات',
  async render(el) {
    const v = simpleTable(el, {
      title: 'إعلانات البانر (نفس الإعلانات في الموقع والتطبيق)', addLabel: '+ إعلان',
      load: async (box) => {
        box.innerHTML = '<div class="empty">جاري التحميل…</div>';
        try {
          const rows = await api('/rest/v1/ads?select=*&order=sort.asc');
          box.innerHTML = rows.length ? `<table><thead><tr><th></th><th>العنوان</th><th>الحالة</th><th>مدة</th><th>ترتيب</th><th>يبدأ</th><th>ينتهي</th><th></th></tr></thead><tbody>` +
            rows.map(r => `<tr>
              <td>${(r.media_kind === 'video' || r.site_media_kind === 'video') ? '<span class="pill info">فيديو</span>' : ((r.site_media_path || r.media_path) ? `<img class="thumb" src="${adUrl(r.site_media_path || r.media_path)}" alt="">` : '<span class="thumb ph">—</span>')}</td>
              <td><b>${esc(r.title || '')}</b><div class="muted mono">${esc(r.id)}</div></td>
              <td>${r.archived_at ? '<span class="pill">مؤرشف</span>' : (r.status === 'live' ? '<span class="pill ok">لايف</span>' : `<span class="pill warn">${esc(r.status || '')}</span>`)}</td>
              <td class="num">${r.duration_seconds || ''}</td><td class="num">${r.sort == null ? '' : r.sort}</td>
              <td class="nowrap">${dOnly(r.starts_at)}</td><td class="nowrap">${dOnly(r.ends_at)}</td>
              <td class="row-actions"><button class="btn sm" data-e="${esc(r.id)}">تعديل</button></td></tr>`).join('') + '</tbody></table>'
            : '<div class="empty">مفيش إعلانات</div>';
          box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => adEdit(rows.find(x => x.id === b.getAttribute('data-e'))));
        } catch (e) { showErr(box, e); }
      },
      onAdd: () => adEdit(null)
    });
    function adEdit(row) {
      const m = modal({ title: row ? 'تعديل إعلان' : 'إعلان جديد', wide: true });
      const t = (s) => s ? String(s).slice(0, 16) : '';
      m.body.innerHTML = `<div class="grid2">
        <div class="field"><label>العنوان</label><input id="a_title" value="${esc(row ? row.title || '' : '')}"></div>
        <div class="field"><label>الكود (id)</label><input id="a_id" value="${esc(row ? row.id : '')}" ${row ? 'disabled' : ''}></div>
        <div class="field"><label>ملف إعلان التطبيق *</label><input id="a_media" value="${esc(row ? row.media_path || '' : '')}" dir="ltr" placeholder="اسم الملف بعد الرفع">
          <div style="display:flex;gap:6px;margin-top:6px"><input id="a_up" type="file" accept="image/*,video/*" style="flex:1"><button class="btn sm" id="a_upbtn">رفع</button></div></div>
        <div class="field"><label>نوعه</label><input id="a_kind" value="${esc(row ? row.media_kind || 'image' : 'image')}" list="mkList"><datalist id="mkList"><option value="image"><option value="video"></datalist></div>
        <div class="field"><label>ملف إعلان الموقع</label><input id="a_smedia" value="${esc(row ? row.site_media_path || '' : '')}" dir="ltr" placeholder="اسم الملف بعد الرفع">
          <div style="display:flex;gap:6px;margin-top:6px"><input id="a_sup" type="file" accept="image/*,video/*" style="flex:1"><button class="btn sm" id="a_supbtn">رفع</button></div></div>
        <div class="field"><label>نوعه (الموقع)</label><input id="a_skind" value="${esc(row ? row.site_media_kind || 'image' : 'image')}" list="mkList"></div>
        <div class="field"><label>صورة الغلاف (poster)</label><input id="a_poster" value="${esc(row ? row.poster_path || '' : '')}" dir="ltr"></div>
        <div class="field"><label>المدة (ثانية)</label><input id="a_dur" type="number" value="${row && row.duration_seconds != null ? row.duration_seconds : 5}"></div>
        <div class="field"><label>الحالة</label><select id="a_status">${['live', 'paused', 'draft', 'archived'].map(s => `<option value="${s}" ${row && row.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label>الترتيب</label><input id="a_sort" type="number" value="${row && row.sort != null ? row.sort : 0}"></div>
        <div class="field"><label>يبدأ (تاريخ/وقت)</label><input id="a_start" type="datetime-local" value="${esc(t(row && row.starts_at))}"></div>
        <div class="field"><label>ينتهي</label><input id="a_end" type="datetime-local" value="${esc(t(row && row.ends_at))}"></div>
        <div class="field"><label>نوع الضغط</label><input id="a_click" value="${esc(row ? row.click_kind || 'none' : 'none')}" list="ckList"><datalist id="ckList"><option value="none"><option value="product"><option value="category"><option value="url"><option value="app"></datalist></div>
        <div class="field"><label>قيمة الضغط</label><input id="a_clickv" value="${esc(row ? row.click_value || '' : '')}"></div>
      </div>`;
      const upload = async (fileEl, targetEl, tag) => {
        const f = $(fileEl).files[0]; if (!f) { toast('اختار ملف الأول'); return; }
        const isImg = /^image\//.test(f.type || '') || /\.(jpe?g|png|webp)$/i.test(f.name || '');
        const nm = tag + '-' + Date.now() + '.' + (isImg ? 'jpg' : (f.name.split('.').pop() || 'png'));
        try {
          /* 1.11.97: صور الإعلانات بتاخد علامة شومصر — الفيديو زي ما هو */
          const body = isImg ? (await smProcess(f, 1600, 0.82)).clean : f;
          const r = await fetch(UPLOAD_BASE + 'ads/' + encodeURIComponent(nm), { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + S.sess.access_token, 'Content-Type': isImg ? 'image/jpeg' : (f.type || 'application/octet-stream'), 'x-upsert': 'true' }, body: body });
          if (!r.ok) throw new Error((await r.text()).slice(0, 140));
          $(targetEl).value = nm;
          if (/^video/i.test(f.type)) $('#a_kind').value = 'video';
          toast('اترفع: ' + nm + ' — متنساش تحفظ', 'ok');
        } catch (e) { toast('الرفع فشل: ' + errText(e), 'bad'); }
      };
      $('#a_upbtn').onclick = () => upload('#a_up', '#a_media', 'ad');
      $('#a_supbtn').onclick = () => upload('#a_sup', '#a_smedia', 'ad-site');
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'حفظ';
      b.onclick = async () => {
        try {
          const dv = (id) => { const v = $(id).value; return v ? new Date(v).toISOString() : null; };
          const body = {
            title: $('#a_title').value.trim() || null, media_path: $('#a_media').value.trim() || null, media_kind: $('#a_kind').value.trim() || 'image',
            site_media_path: $('#a_smedia').value.trim() || null, site_media_kind: $('#a_skind').value.trim() || 'image',
            poster_path: $('#a_poster').value.trim() || null, duration_seconds: Number($('#a_dur').value) || 5,
            status: $('#a_status').value, sort: Number($('#a_sort').value) || 0, starts_at: dv('#a_start'), ends_at: dv('#a_end'),
            click_kind: $('#a_click').value.trim() || 'none', click_value: $('#a_clickv').value.trim() || null
          };
          if (!body.media_path) throw new Error('ارفع ملف الإعلان الأول (زرار رفع جانب «ملف إعلان التطبيق»)');
          if (row) await api('/rest/v1/ads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body, prefer: 'return=minimal' });
          else { body.id = $('#a_id').value.trim() || ('ad' + Date.now().toString(36)); await api('/rest/v1/ads', { method: 'POST', body, prefer: 'return=minimal' }); }
          m.close(); toast('اتحفظ', 'ok'); siteBuildFlag('ad', row ? row.id : body.id, Object.keys(body)); v.load();
        } catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      };
      const del = document.createElement('button'); del.className = 'btn danger'; del.textContent = 'أرشفة';
      del.onclick = () => confirmBox('أرشفة الإعلان؟ (يتشال من العرض لكن يفضل في السجل)', async () => {
        try { await api('/rest/v1/ads?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body: { archived_at: new Date().toISOString(), status: 'archived' }, prefer: 'return=minimal' }); m.close(); toast('اتأرشف', 'ok'); v.load(); }
        catch (e) { toast('فشل: ' + errText(e), 'bad'); }
      }, 'أرشفة');
      /* حذف نهائي: الصف + ملفاته من bucket «ads» — الملف مايفضلش يتيم في التخزين */
      const hardDel = document.createElement('button'); hardDel.className = 'btn danger'; hardDel.textContent = 'حذف نهائي';
      hardDel.onclick = () => confirmBox('حذف الإعلان نهائيًا؟ هيتشال الصف وملفاته من التخزين كمان، والخطوة دي مش بترجع.', async () => {
        const files = [row.media_path, row.site_media_path, row.poster_path].filter(Boolean);
        try {
          await api('/rest/v1/ads?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE', prefer: 'return=minimal' });
          m.close(); toast('اتحذف الإعلان', 'ok'); v.load();
          if (files.length) {
            const sr = await storageRemove('ads', files);
            if (!sr.ok) alertBox('الإعلان اتحذف من اللوحة، بس مش قادر أمسح ' + sr.failed.length + ' ملف من التخزين:\n' + sr.failed.join('\n') + '\nجرب تاني أو امسحه من لوحة Supabase.', 'الملفات لسه في التخزين');
            else toast('اتمسحت ملفاته من التخزين', 'ok');
          }
        } catch (e) { toast('الحذف فشل: ' + errText(e), 'bad'); }
      }, 'حذف نهائي');
      m.foot.prepend(b);
      if (row) { m.foot.prepend(del); m.foot.prepend(hardDel); }
    }
    v.load();
  }
};

/* ---------- platforms ---------- */
VIEWS.platforms = {
  title: 'المنصات',
  async render(el) {
    const v = simpleTable(el, {
      title: 'منصات التواصل الظاهرة في الموقع والتطبيق', addLabel: '+ منصة',
      load: async (box) => {
        box.innerHTML = '<div class="empty">جاري التحميل…</div>';
        try {
          const rows = await api('/rest/v1/platforms?select=*&order=sort.asc');
          box.innerHTML = rows.length ? `<table><thead><tr><th>الاسم</th><th>الأيقونة</th><th>الرابط</th><th>ترتيب</th><th>ظاهرة</th><th></th></tr></thead><tbody>` +
            rows.map(r => `<tr><td><b>${esc(r.name)}</b><div class="muted mono">${esc(r.id)}</div></td><td class="mono">${esc(r.icon || '')}</td>
              <td class="mono" style="max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.url || '')}</td>
              <td class="num">${r.sort == null ? '' : r.sort}</td>
              <td>${r.visible ? '<span class="pill ok">ظاهرة</span>' : '<span class="pill">مخفية</span>'}</td>
              <td class="row-actions"><button class="btn sm" data-e="${esc(r.id)}">تعديل</button>
                <button class="btn sm" data-d="${esc(r.id)}" style="color:#b42318;border-color:#fda29b">حذف</button></td></tr>`).join('') + '</tbody></table>'
            : '<div class="empty">مفيش منصات</div>';
          box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => platEdit(rows.find(x => x.id === b.getAttribute('data-e'))));
          box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => platDelete(rows.find(x => x.id === b.getAttribute('data-d'))));
        } catch (e) { showErr(box, e); }
      },
      onAdd: () => platEdit(null)
    });
    function platEdit(row) {
      const m = modal({ title: row ? 'تعديل منصة' : 'منصة جديدة' });
      m.body.innerHTML = `<div class="grid2">
        <div class="field"><label>الاسم *</label><input id="pl_name" value="${esc(row ? row.name : '')}"></div>
        <div class="field"><label>الكود (id) *</label><input id="pl_id" value="${esc(row ? row.id : '')}" ${row ? 'disabled' : ''}></div>
        <div class="field"><label>الأيقونة</label><input id="pl_icon" value="${esc(row ? row.icon || '' : '')}" placeholder="facebook / instagram / tiktok / youtube"></div>
        <div class="field"><label>الترتيب</label><input id="pl_sort" type="number" value="${row && row.sort != null ? row.sort : 0}"></div>
        <div class="field" style="grid-column:1/-1"><label>الرابط</label><input id="pl_url" dir="ltr" value="${esc(row ? row.url || '' : '')}"></div>
      </div><label class="chk" style="margin-top:12px"><input type="checkbox" id="pl_vis" ${!row || row.visible ? 'checked' : ''}> ظاهرة</label>
      <div class="err-box" id="plErr" style="display:none;margin-top:10px"></div>`;
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'حفظ';
      b.onclick = async () => {
        const errBox = $('#plErr');
        const fail = (msg) => { if (errBox) { errBox.style.display = ''; errBox.innerHTML = '<b>مش قادر أحفظ:</b> ' + esc(msg); } };
        try {
          const body = { name: $('#pl_name').value.trim(), icon: $('#pl_icon').value.trim() || null, url: $('#pl_url').value.trim() || null, sort: Number($('#pl_sort').value) || 0, visible: $('#pl_vis').checked };
          if (!body.name) { fail('اكتب اسم المنصة'); $('#pl_name').focus(); return; }
          b.disabled = true;
          if (row) await api('/rest/v1/platforms?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body, prefer: 'return=representation' });
          else { body.id = $('#pl_id').value.trim() || ('pf-' + Date.now().toString(36)); await api('/rest/v1/platforms', { method: 'POST', body, prefer: 'return=representation' }); }
          m.close(); toast('اتحفظ', 'ok'); siteBuildFlag('platform', row ? row.id : body.id, Object.keys(body)); v.load();
        } catch (e) { b.disabled = false; fail(e.message || e); }
      };
      m.foot.prepend(b);
    }
    /* حذف منصة: بيتمسح الصف فعلاً (مش إخفاء). الحارس في api() بيرمي لو الصفوف المتأثرة = 0 */
    function platDelete(row) {
      if (!row) return;
      confirmBox('حذف منصة «' + row.name + '» نهائيًا؟ هتختفي من الموقع والتطبيق على طول ومفيش رجوع.', async () => {
        try {
          await api('/rest/v1/platforms?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE' });
          toast('اتحذفت من المنصات', 'ok'); v.load();
        } catch (e) { toast('الحذف فشل: ' + (e && errText(e) ? errText(e) : e), 'bad'); }
      }, 'حذف');
    }
    v.load();
  }
};
