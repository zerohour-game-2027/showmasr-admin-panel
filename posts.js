/* ShowMasr admin panel — المقالات (المدونة)
   المقالات بتتخزن في جدول posts، والموقع بيعمل صفحات ثابتة منها بعد ما نطلب إعادة بناء. */

const POSTS_REBUILD_FN = SB + '/functions/v1/posts_rebuild';
const POSTS_PUBLIC_BASE = 'https://showmasr.com/blog/';

/* الموقع بيقرا جدول posts ويبني الصفحات الثابتة لوحده كل نص ساعة.
   مفيش نداء من المتصفح — بنقول للموظف بس إمتى المقال هيظهر. */
async function triggerSiteRebuild() {
  return { ok: true, msg: 'الموقع هيعيد بناء الصفحات من الجدول خلال نص ساعة' };
}
async function __unusedRebuild() {
  try {
    const r = await fetch(POSTS_REBUILD_FN, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + S.sess.access_token, 'Content-Type': 'application/json' },
      body: '{}'
    });
    const txt = await r.text();
    if (r.ok) return { ok: true, msg: 'إعادة بناء الموقع اتبعتت — الصفحات هتتحدث خلال دقايق' };
    if (r.status === 404) return { ok: false, msg: 'اتحفظ، بس إعادة بناء الموقع لسه مش متظبطة على السيرفر (الدالة posts_rebuild مش موجودة)' };
    return { ok: false, msg: 'اتحفظ، بس إعادة البناء رجّعت ' + r.status + ': ' + String(txt).slice(0, 90) };
  } catch (e) {
    return { ok: false, msg: 'اتحفظ، بس مقدرتش أطلب إعادة البناء: ' + (e.message || e) };
  }
}

/* صورة الغلاف ممكن تكون محفوظة كنسبة للموقع (/img/x.jpg أو /og-image.jpg)
   أو كاسم ملف جوه img/ — بنحوّلها كلها لعنوان كامل عشان المعاينة تفتح،
   بدل ما المتصفح يقراها على دومين اللوحة (admin) وتطلع صورة مكسورة. */
function postCoverSrc(u){
  const s = String(u == null ? '' : u).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.charAt(0) === '/') return 'https://showmasr.com' + s;
  return 'https://showmasr.com/img/' + s;
}
function slugLatin(title) {
  const raw = String(title || '');
  const s = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  /* عنوان عربي: مفيش سلَج إنجليزي نستخرجه — بنحط سلَج مؤقت من الوقت ويتعدّل قبل النشر */
  if (/[\u0600-\u06FF]/.test(raw) || s.length < 3) return 'post-' + Date.now().toString(36);
  return s;
}

VIEWS.posts = {
  title: 'المقالات',
  async render(el) {
    /* الحماية في الشاشة نفسها مش في أيقونة «الإدارة» بس — الرابط ممكن يتكتب بإيد */
    if (!can('posts_manage')) {
      el.innerHTML = '<div class="panel"><div class="empty">القسم ده محتاج صلاحية «إدارة المقالات» — اطلبها من المالك.</div></div>';
      return;
    }
    el.innerHTML = `<div class="panel"><div class="bar"><b>المقالات</b><div class="sp"></div>
        <span class="muted" style="font-size:11.5px">كل مقال منشور بيطلع صفحة ثابتة على showmasr.com/blog/ — الموقع بيبنيها لوحده خلال نص ساعة</span>
        <button class="btn primary" id="psNew">+ مقال جديد</button></div>
      <div id="psBody"><div class="empty">جاري التحميل…</div></div></div>`;
    const box = $('#psBody');
    let ROWS = [];
    async function load() {
      box.innerHTML = '<div class="empty">جاري التحميل…</div>';
      try {
        ROWS = await api('/rest/v1/posts?select=id,slug,title,status,published_at,updated_at,cover_image_url&order=updated_at.desc&limit=200') || [];
        if (!ROWS.length) { box.innerHTML = '<div class="empty">مفيش مقالات لسه — اضغط «+ مقال جديد»</div>'; return; }
        box.innerHTML = `<table><thead><tr><th>المقال</th><th>الحالة</th><th>النشر</th><th>آخر تعديل</th><th></th></tr></thead><tbody>` +
          ROWS.map(p => `<tr><td><b>${esc(p.title)}</b><div class="muted mono">${esc(p.slug)}</div></td>
            <td>${p.status === 'published' ? '<span class="pill ok">منشور</span>' : '<span class="pill">مسودة</span>'}</td>
            <td class="nowrap">${p.published_at ? dt(p.published_at) : '—'}</td>
            <td class="nowrap">${dt(p.updated_at)}</td>
            <td class="row-actions">
              ${p.status === 'published' ? `<a class="btn sm" href="${POSTS_PUBLIC_BASE}${encodeURIComponent(p.slug)}.html" target="_blank" rel="noopener">معاينة</a>` : ''}
              <button class="btn sm" data-edit="${esc(p.id)}">تعديل</button>
              <button class="btn sm" data-toggle="${esc(p.id)}">${p.status === 'published' ? 'إرجاع لمسودة' : 'نشر'}</button>
              <button class="btn sm" data-del="${esc(p.id)}">حذف</button></td></tr>`).join('') + '</tbody></table>';
        box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editor(ROWS.find(r => r.id === b.getAttribute('data-edit'))));
        box.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
          const row = ROWS.find(r => r.id === b.getAttribute('data-toggle'));
          const next = row.status === 'published' ? 'draft' : 'published';
          try {
            await api('/rest/v1/posts?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body: { status: next }, prefer: 'return=minimal' });
            toast(next === 'published' ? 'اتنشر' : 'رجع مسودة', 'ok');
            const rb = await triggerSiteRebuild();
            toast(rb.msg, rb.ok ? 'ok' : 'bad');
            load();
          } catch (e) { toast('فشل: ' + (e.message || e), 'bad'); }
        });
        box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const row = ROWS.find(r => r.id === b.getAttribute('data-del'));
          confirmBox('تحذف المقال «' + row.title + '» نهائي؟ الصفحة هتتشال من الموقع بعد إعادة البناء.', async () => {
            try {
              await api('/rest/v1/posts?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE', prefer: 'return=minimal' });
              toast('اتحذف', 'ok');
              const rb = await triggerSiteRebuild();
              toast(rb.msg, rb.ok ? 'ok' : 'bad');
              load();
            } catch (e) { toast('فشل: ' + (e.message || e), 'bad'); }
          }, 'حذف');
        });
      } catch (e) {
        box.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(e.message || e)}</div>`;
      }
    }

    function editor(row) {
      const p = row || { title: '', slug: '', description: '', excerpt: '', body_html: '', cover_image_url: '', status: 'draft' };
      const m = modal({ title: row ? 'تعديل مقال' : 'مقال جديد', wide: true });
      m.body.innerHTML = `
        <div class="grid2">
          <div class="field"><label>العنوان *</label><input id="poTitle" value="${esc(p.title)}"></div>
          <div class="field"><label>الرابط (slug) *</label>
            <div style="display:flex;gap:6px"><input id="poSlug" dir="ltr" value="${esc(p.slug)}" placeholder="kraft-box-sizes">
              <button class="btn sm" id="poSlugGen" type="button">توليد</button></div>
            <small class="muted" style="font-size:11px">حروف إنجليزي وأرقام وشرطات. الصفحة هتبقى showmasr.com/blog/<span id="poSlugPrev">${esc(p.slug || '...')}</span>.html</small></div>
        </div>
        <div class="field" style="margin-top:10px"><label>وصف للمحركات (meta description)</label>
          <textarea id="poDesc" rows="2" maxlength="300">${esc(p.description)}</textarea></div>
        <div class="field" style="margin-top:10px"><label>مقتطف قصير (بيظهر في كارت المقال)</label>
          <textarea id="poExcerpt" rows="2" maxlength="300">${esc(p.excerpt)}</textarea></div>
        <div class="field" style="margin-top:10px"><label>صورة الغلاف</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="poImg" dir="ltr" value="${esc(p.cover_image_url || '')}" placeholder="https://…" style="flex:1">
            <input type="file" id="poImgFile" accept="image/*" style="display:none">
            <button class="btn sm" type="button" id="poImgBtn">ارفع صورة</button>
          </div>
          <div id="poImgPrev" style="margin-top:8px">${p.cover_image_url ? `<img src="${esc(postCoverSrc(p.cover_image_url))}" style="max-width:220px;border-radius:10px">` : ''}</div>
        </div>
        <div class="field" style="margin-top:10px"><label>نص المقال (HTML)</label>
          <textarea id="poBody" rows="14" dir="auto" placeholder="<p>…</p>">${esc(p.body_html)}</textarea>
          <small class="muted" style="font-size:11px">ينفع HTML بسيط: &lt;p&gt; &lt;h2&gt; &lt;ul&gt; &lt;li&gt; &lt;b&gt; &lt;a&gt; &lt;img&gt;</small></div>
        <label class="chk" style="margin-top:12px"><input type="checkbox" id="poPub" ${p.status === 'published' ? 'checked' : ''}> منشور على الموقع</label>`;
      const save = document.createElement('button');
      save.className = 'btn primary'; save.textContent = 'حفظ';
      m.foot.prepend(save);
      m.body.querySelector('#poSlug').oninput = (e) => { m.body.querySelector('#poSlugPrev').textContent = e.target.value || '...'; };
      m.body.querySelector('#poSlugGen').onclick = () => {
        const s = slugLatin(m.body.querySelector('#poTitle').value);
        m.body.querySelector('#poSlug').value = s; m.body.querySelector('#poSlugPrev').textContent = s;
      };
      m.body.querySelector('#poImgBtn').onclick = () => m.body.querySelector('#poImgFile').click();
      m.body.querySelector('#poImgFile').onchange = async (ev) => {
        const f = ev.target.files && ev.target.files[0]; if (!f) return;
        try {
          const ext = (f.name.match(/\.[A-Za-z0-9]{1,6}$/) || ['.jpg'])[0].toLowerCase();
          /* مسار إنجليزي مولّد + نفس المسار في الرابط (شرط مزامنة الموقع) */
          const path = 'posts/' + siteImgName(ext);
          const blob = await smProcess(f, 1400, 0.85).then(r => r.clean).catch(() => f);
          const url = await siteUpload(path, blob);
          m.body.querySelector('#poImg').value = url;
          m.body.querySelector('#poImgPrev').innerHTML = `<img src="${esc(url)}" style="max-width:220px;border-radius:10px">`;
          toast('الصورة اترفعت', 'ok');
        } catch (e) { toast(String(e.message || e), 'bad'); }
      };
      save.onclick = async () => {
        const title = m.body.querySelector('#poTitle').value.trim();
        const slug = m.body.querySelector('#poSlug').value.trim();
        if (!title) { toast('اكتب عنوان المقال'); return; }
        if (!slug) { toast('اكتب رابط المقال (slug)'); return; }
        if (!/^[a-z0-9-]+$/.test(slug)) { toast('الرابط بحروف إنجليزي صغيرة وأرقام وشرطات بس'); return; }
        const body = {
          title, slug,
          description: m.body.querySelector('#poDesc').value.trim(),
          excerpt: m.body.querySelector('#poExcerpt').value.trim(),
          body_html: m.body.querySelector('#poBody').value,
          cover_image_url: m.body.querySelector('#poImg').value.trim() || null,
          status: m.body.querySelector('#poPub').checked ? 'published' : 'draft'
        };
        save.disabled = true;
        try {
          if (row) await api('/rest/v1/posts?id=eq.' + encodeURIComponent(row.id), { method: 'PATCH', body, prefer: 'return=minimal' });
          else await api('/rest/v1/posts', { method: 'POST', body, prefer: 'return=minimal' });
          m.close(); toast('اتحفظ', 'ok');
          const rb = await triggerSiteRebuild();
          toast(rb.msg, rb.ok ? 'ok' : 'bad');
          load();
        } catch (e) { toast('الحفظ فشل: ' + (e.message || e), 'bad'); }
        finally { save.disabled = false; }
      };
    }

    $('#psNew').onclick = () => editor(null);
    await load();
  }
};
