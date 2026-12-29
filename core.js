/* ShowMasr admin panel — core: auth, api, shell, router, dashboard */
const SB = 'https://lxurfcqzxcszkodlatls.supabase.co';
const KEY = 'sb_publishable_pRIdHqwCRDPJC40oVQmKSA_w5eqfly6';
const SKEY = 'sm_admin_panel_sess_v1';
const BUCKET_IMAGES = 'https://showmasr.com/img/';
const BUCKET_ADS = SB + '/storage/v1/object/public/ads/';
const UPLOAD_BASE = SB + '/storage/v1/object/';

/* مفتاح تخزين آمن: Supabase Storage بيرفض أي مفتاح فيه عربي أو مسافات أو رموز («Invalid key»).
   كل رفع في اللوحة لازم يعدي من هنا — المفتاح إنجليزي/أرقام/شرطات بس، والتفرد من الوقت. */
function storageKey(prefix, ext, seed) {
  let s = String(seed == null ? '' : seed).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!s) s = 'x';
  return (prefix ? prefix + '-' : '') + s + '-' + Date.now().toString(36) + (ext || '.jpg');
}
/* صور الموقع: البايتات بتتحفظ في مستودع الموقع نفسه عن طريق دالة الحافة avatar-set (dir=img/products|img/ads)،
   والدالة بترجّع المسار اللي حفظت فيه، والرابط بيبقى https://showmasr.com/img/products/<اسم>.jpg.
   2026-12-28: bucket «product-images» القديم مش موجود في المشروع أصلاً (NoSuchBucket)،
   فأي رفع عليه كان بيرجع 400 والصورة ما بتوصلش للموقع خالص. */
const SITE_IMG = 'https://showmasr.com/img/';
const SITE_UPLOAD_FN = SB + '/functions/v1/avatar-set';
/* مفتاح آمن لجزء من المسار: إنجليزي/أرقام/شرطات بس (التخزين بيرفض العربي والمسافات) */
function keySeg(s) {
  const v = String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return v || 'x';
}
/* 2026-12-29: دالة واحدة لرابط الصورة — نفس منطق الموقع.
   المسار اللي بيرجع من الرفع بقى بيبدأ بـ m/ (مستودع الـKV)، وكان siteImgUrl بيحط قدامه img/
   فيطلع img/m/img/… و٤٠٤. دلوقتي: رابط كامل زي ما هو، m/ → showmasr.com/m/…،
   أي مسار قديم → showmasr.com/img/…، والـimg/ المكرر بيتشال. */
function siteImgUrl(path) {
  let u = String(path || '').trim();
  if (!u) return '';
  if (/^data:/i.test(u)) return u;
  u = u.replace(/\/img\/m\/img\//gi, '/m/img/').replace(/\/img\/m\//gi, '/m/');
  const m = u.match(/^https?:\/\/[^\/]+\/storage\/v1\/object\/(?:public\/)?(.+)$/i);
  if (m) { u = m[1]; const sg = u.split('/'); if (sg.length > 1 && sg[0] !== 'm' && sg[0] !== 'img') u = sg.slice(1).join('/'); }
  else if (/^https?:/i.test(u)) return u;
  u = u.replace(/^\/+/, '').replace(/^img\//, '');
  if (/^m\//.test(u)) return 'https://showmasr.com/' + u;
  return SITE_IMG + u;
}
/* المسار القديم (products/<id>/<file> أو originals/... أو org/<x>/<id>/<file>) بيتحوّل لمجلد من الاتنين
   اللي الدالة بتقبلهم. الدالة بتضيف اسم ملف عشوائي جوه المجلد اللي بنبعته،
   فالرابط اللي بيترجع هو المصدر الوحيد للمسار الفعلي. */
function siteUploadDir(path) {
  const p = String(path || '').replace(/^\/+/, '');
  if (!p) throw new Error('مسار الصورة فاضي.');
  const folder = /(^|\/)ads(\/|$)/.test(p) ? 'img/ads' : 'img/products';
  let base = String(p.split('/').pop() || '').replace(/\.[a-z0-9]+$/i, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!base) base = 'img';
  return folder + '/' + base + '-' + Date.now().toString(36);
}
/* بيرفع الصورة على الموقع عن طريق دالة الحافة ويرجّع الرابط اللي الموقع بيخدمه فعلاً */
async function siteUpload(path, blob) {
  const dir = siteUploadDir(path);
  const fd = new FormData();
  fd.append('file', blob, 'img.jpg');
  fd.append('dir', dir);
  let r, j = null;
  try {
    r = await fetch(SITE_UPLOAD_FN, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + ((S.sess && S.sess.access_token) || '') },
      body: fd
    });
    j = await r.json().catch(() => null);
  } catch (e) { throw new Error('الرفع فشل — مفيش اتصال بالسيرفر، جرّب تاني.'); }
  if (!r.ok || !j || !j.ok) throw new Error(upErrMsg(r.status, JSON.stringify(j || {}), j && (j.error || j.message)));
  const saved = String(j.path || '').replace(/^\/+/, '');
  if (!saved) throw new Error('الرفع رجع من غير مسار — جرّب تاني.');
  /* الدالة بترجّع «img/products/...» (من غير الدومين) — لو حطيناها على siteImgUrl بيطلع img/img/ */
  return /^https?:\/\//i.test(saved) ? saved : ('https://showmasr.com/' + saved);
}
/* اسم ملف إنجليزي مولّد: وقت + عشوائي */
function siteImgName(ext) {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + (ext || '.jpg');
}
/* رسالة رفع مفهومة بدل نص التخزين الخام */
function upErrMsg(status, text, code) {
  const t = String(text || ''), c = String(code || '');
  if (c === 'forbidden') return 'مش مسموح لك ترفع صور المنتجات — الحساب ده مش موظف.';
  if (c === 'too_large') return 'الملف كبير أوي (الحد ٤ ميجا) — صغّره وجرّب تاني.';
  if (c === 'no_file') return 'الصورة مش واصلة للسيرفر — جرّب ترفعها تاني.';
  if (c === 'bad_dir') return 'مسار الصورة غلط — كلّم المطور.';
  if (c === 'server_not_configured') return 'السيرفر مش متظبط للرفع دلوقتي — كلّم المالك.';
  if (c === 'upload_failed') return 'السيرفر رفض يحفظ الصورة — جرّب تاني بعد شوية.';
  if (/invalid key|invalid_key/i.test(t)) return 'اسم الملف فيه حروف مش مسموحة في التخزين (عربي أو مسافات) — جرّب ترفع تاني.';
  if (status === 413 || /too large|exceeded the maximum/i.test(t)) return 'الملف كبير أوي — صغّره وجرّب تاني.';
  if (status === 401 || status === 403 || /policy|permission|unauthor|jwt/i.test(t)) return 'مش مسموح لك ترفع الملفات دي — كلّم مالك الحساب.';
  if (status === 415 || /mime|content-type/i.test(t)) return 'نوع الملف مش مدعوم — استخدم JPG أو PNG.';
  return 'الرفع فشل (كود ' + (status || '؟') + ') — جرّب تاني، ولو كرر ابعتلنا الصورة على الدعم.';
}

const S = { sess: null, profile: null, perms: [], role: null, page: '', query: {} };

/* ---------- tiny helpers ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* 1.12.231: صورة العميل من نفس البكت اللي الموقع والتطبيق بيكتبوا فيه (sm_profiles.avatar_key) */
const AVURL = (k) => { const s = String(k == null ? '' : k); if (!s) return ''; return /^https?:\/\//i.test(s) ? s : 'https://showmasr.com' + (s.charAt(0) === '/' ? s : '/' + s); };
async function custAvatarKey(uid) {
  if (!uid) return null;
  try {
    const k = await rpc('sm_staff_avatar', { p_user: uid });
    return (typeof k === 'string' && k) ? k : null;
  } catch (e) { return null; }
}
/* دايرة بالحرف الأول لو مفيش صورة — مفيش مربع فاضي ولا أيقونة مكسورة */
const avCircle = (k, name, sz) => {
  const s2 = sz || 34;
  if (k) return `<img src="${AVURL(k)}" alt="" loading="lazy" style="width:${s2}px;height:${s2}px;border-radius:50%;object-fit:cover;border:1px solid var(--line);vertical-align:middle">`;
  const ch = String(name || '').trim().charAt(0) || '؟';
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${s2}px;height:${s2}px;border-radius:50%;background:var(--or,#F26522);color:#fff;font-weight:800;font-size:${Math.round(s2 * 0.42)}px;vertical-align:middle">${esc(ch)}</span>`;
};
const avImg = (k, sz) => k ? `<img src="${AVURL(k)}" alt="" loading="lazy" style="width:${sz || 34}px;height:${sz || 34}px;border-radius:50%;object-fit:cover;border:1px solid var(--line);vertical-align:middle">` : '';
const money = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const dt = (s) => { if (!s) return '—'; const d = new Date(s); if (isNaN(d)) return '—'; return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }); };
const dOnly = (s) => { if (!s) return '—'; const d = new Date(s); return isNaN(d) ? '—' : d.toLocaleDateString('ar-EG'); };
function toast(msg, kind) {
  const d = document.createElement('div');
  d.className = 'toast ' + (kind || '');
  d.textContent = msg;
  $('#toasts').appendChild(d);
  setTimeout(() => d.remove(), 4200);
}
function loadSess() { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }
function saveSess(j) {
  const s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user };
  localStorage.setItem(SKEY, JSON.stringify(s)); S.sess = s; return s;
}
function clearSess() { localStorage.removeItem(SKEY); S.sess = null; S.profile = null; S.perms = []; }

/* رسايل الأخطاء بالإنجليزي من Supabase/PostgREST بتتحول لعربي واضح */
/* تسجيل أي خطأ خام في شاشة أخطاء العملاء (من غير بيانات حساسة) */
function logErr(msg, status, path) {
  try {
    const body = { kind: 'admin', page: location.pathname, product_id: null,
      message: String(msg == null ? '' : msg).slice(0, 500),
      detail: String(path || '').slice(0, 200) + ' HTTP ' + (status || ''),
      user_agent: navigator.userAgent, url: location.origin + location.pathname, meta: { k: 'admin' } };
    fetch(SB + '/rest/v1/site_errors', { method: 'POST', keepalive: true,
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(body) }).catch(function () {});
  } catch (e) {}
}
/* 2026-12-29 (طلب المالك ٧ ديسمبر): رسالة واحدة لأي فشل شبكة في اللوحة */
const NET_ERR_TEXT = 'يوجد خطأ في الشبكة 😔 — تحقق من شبكة الإنترنت وحاول تاني';
/* نص خطأ للعرض: عربي بس. أي تفاصيل تقنية بتتسجل في سجل الأخطاء ومبتتلزقش في الرسالة. */
function errText(e) {
  const m = String((e && e.message) || e || '');
  try { if (m && !/[\u0600-\u06FF]/.test(m)) logErr(m, (e && e.status) || 0, ''); } catch (_e) {}
  if (!m) return 'حصلت مشكلة — جرّب تاني';
  if (/[\u0600-\u06FF]/.test(m)) return m;               /* الرسالة عربية أصلاً */
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(m)) return NET_ERR_TEXT;
  return 'حصلت مشكلة — جرّب تاني، ولو كررت كلّمنا';
}
function arErr(msg, status, path) {
  const m = String(msg == null ? '' : msg);
  if (/invalid login credentials/i.test(m)) return 'الإيميل أو الباسورد غلط';
  if (/invalid code/i.test(m)) return 'كود التفعيل غلط أو مستخدم قبل كده — اطلب كود جديد من الإدارة';
  if (/email mismatch/i.test(m)) return 'الكود ده متسجل على إيميل تاني — سجّل دخول بالإيميل اللي الكود اتبعت عليه';
  if (/code expired/i.test(m)) return 'الكود انتهت صلاحيته — اطلب كود جديد من الإدارة';
  if (/too many attempts/i.test(m)) return 'محاولات كتير غلط — استنى شوية وجرب تاني';
  if (/already staff/i.test(m)) return 'الحساب ده موظف بالفعل — الكود سليم ولسه متستخدمش، ابعته للي اتعمل عشانه';
  if (/code already pending for this email/i.test(m)) return 'فيه كود مستني بالفعل للإيميل ده — امسحه الأول لو عايز تعمل كود جديد';
  if (/email required/i.test(m)) return 'اكتب إيميل الموظف الأول — الكود بيتقفل على الإيميل';
  if (/bad email/i.test(m)) return 'الإيميل مش مكتوب صح';
  if (/email not confirmed/i.test(m)) return 'الإيميل محتاج تفعيل الأول';
  if (/user not found/i.test(m)) return 'الحساب مش موجود';
  if (/row-level security|permission denied|42501/i.test(m) || status === 403) return 'مش عندك صلاحية تعمل ده';
  if (/jwt|token is expired|invalid claim/i.test(m) || status === 401) return 'الجلسة انتهت — سجّل الدخول تاني';
  if (/failed to fetch|networkerror|load failed|err_network|fetch failed/i.test(m)) return NET_ERR_TEXT;
  if (/database error querying schema/i.test(m)) return 'حصلت مشكلة في السيرفر — جرّب تاني بعد لحظة، ولو كررت كلّمنا';
  if (/signups? (are )?(disabled|not allowed)|email signups are disabled/i.test(m)) return 'التسجيل مقفول دلوقتي — كلّمنا';
  if (/duplicate key|already exists|23505/i.test(m)) return 'السجل ده موجود بالفعل';
  if (/null value in column|not-null|23502/i.test(m)) return 'فيه بيانات مطلوبة ناقصة';
  if (/foreign key|23503/i.test(m)) return 'مش قادر أربط البيانات — السجل المرتبط مش موجود';
  if (/invalid input syntax|22P02|invalid text representation/i.test(m)) return 'صيغة البيانات غلط — راجع الخانات';
  if (/does not exist|42P01|42703|PGRST20[0-9]/i.test(m)) return 'حصلت مشكلة في السيرفر — كلّمنا';
  if (/JSON object requested|PGRST116/i.test(m)) return 'مفيش نتائج مطابقة';
  if (/rate limit|too many|over_/i.test(m)) return 'محاولات كتير — استنى دقيقة وجرّب تاني';
  /* أي إنجليزي خام أو رسالة مش معروفة: رسالة عربية عامة + تسجيل النص الأصلي */
  if (/[A-Za-z]{3,}/.test(m)) { logErr(m, status, path); return 'حصلت مشكلة — جرّب تاني، ولو كررت كلّمنا'; }
  return m || ('حصلت مشكلة — جرّب تاني، ولو كررت كلّمنا');
}

/* ---------- api ---------- */

/* بعد أي حفظ في الكتالوج: نطلب من الـedge function (catalog-publish) تعيد بناء data/catalog.json على الموقع
   فورًا — عشان تعديل المنتج يظهر في ثواني مش في دورة البناء. لو الدالة مش منشورة، الطلب بيفشل بصمت
   والبناء الدوري بيغطيها. */
let _pubT = null;
function publishCatalog(){
  if (_pubT) clearTimeout(_pubT);
  _pubT = setTimeout(function(){
    _pubT = null;
    try{
      const h = { apikey: KEY, 'Content-Type': 'application/json' };
      if (S.sess && S.sess.access_token) h.Authorization = 'Bearer ' + S.sess.access_token;
      fetch(SB + '/functions/v1/catalog-publish', { method: 'POST', headers: h, body: '{}' }).catch(function(){});
    }catch(e){}
  }, 1200);
}
window.smPublishCatalog = publishCatalog;
async function api(path, opt) {
  opt = opt || {};
  let s = S.sess;
  if (s && s.expires_at && s.expires_at - 60 < Math.floor(Date.now() / 1000) && s.refresh_token) {
    try {
      const r = await fetch(SB + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      if (r.ok) saveSess(await r.json()); else throw new Error('refresh failed');
    } catch (e) { clearSess(); showLogin('انتهت الجلسة، سجّل الدخول تاني'); throw new Error('انتهت الجلسة'); }
  }
  const h = { apikey: KEY, 'Content-Type': 'application/json' };
  if (S.sess && S.sess.access_token) h.Authorization = 'Bearer ' + S.sess.access_token;
  if (opt.count) h.Prefer = 'count=exact';
  if (opt.prefer) h.Prefer = opt.prefer;
  /* PATCH/DELETE: لو RLS منعت التعديل، PostgREST بيرجع نجاح من غير ما يغيّر أي صف —
     بنطلب الصفوف المتأثرة ونتأكد إن فيه صف اتغير فعلاً. */
  if (opt.method === 'PATCH' || opt.method === 'DELETE') {
    /* بنجبر return=representation عشان نعرف الصف اتغير/اتحذف فعلاً ولا RLS منعته في صمت */
    h.Prefer = String(h.Prefer || '').split(',').map(t => t.trim()).filter(t => t && !/^return=/.test(t)).concat('return=representation').join(',');
  }
  if (opt.headers) Object.assign(h, opt.headers);
  let r;
  try { r = await fetch(SB + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined }); }
  catch (e) { try { logErr(String((e && e.message) || e), 0, path); } catch (_e) {} throw new Error(NET_ERR_TEXT); }
  let txt; try { txt = await r.text(); } catch (e) { throw new Error(NET_ERR_TEXT); }
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = txt; }
  if (!r.ok) {
    const msg = (j && (j.message || j.msg || j.error_description || j.hint || j.error)) || ('HTTP ' + r.status);
    const err = new Error(arErr(msg, r.status, path)); err.status = r.status; err.raw = msg; err.body = j; throw err;
  }
  if (/^\/rest\/v1\/(products|product_materials|product_groups|categories|print_options|ads)(\?|$)/.test(path)
      && /^(POST|PATCH|DELETE)$/.test(String(opt.method || ''))) {
    try{ publishCatalog(); }catch(e){}
  }
  if (opt.count) return { rows: j || [], total: Number((r.headers.get('content-range') || '').split('/')[1] || 0) };
  /* PATCH/DELETE: لازم يرجع صف واحد على الأقل. 204 من غير جسم، أو مصفوفة فاضية،
     معناها إن مفيش صف اتغيّر — مينفعش نقول «اتحفظ» في الحالة دي. */
  if ((opt.method === 'PATCH' || opt.method === 'DELETE') && (!Array.isArray(j) || j.length === 0)) {
    /* مفيش صف اتغير/اتحذف. السبب الحقيقي مش واحد: يا السجل مش موجود أصلاً، يا RLS منعه.
       بنسأل الداتا: لو السجل مش موجود خلاص يبقى مفيش حاجة تتعمل (نجاح)، ولو لسه موجود يبقى الصلاحية. */
    if (opt.allowEmpty) return j;
    let still = null;
    try {
      const qi = path.indexOf('?');
      const base = qi >= 0 ? path.slice(0, qi) : path;
      const qs = qi >= 0 ? path.slice(qi + 1) : '';
      const hp = { apikey: KEY, 'Content-Type': 'application/json' };
      if (S.sess && S.sess.access_token) hp.Authorization = 'Bearer ' + S.sess.access_token;
      const rp = await fetch(SB + base + '?select=*' + (qs ? '&' + qs : ''), { headers: hp });
      const jp = await rp.json().catch(() => null);
      if (Array.isArray(jp)) still = jp.length;
    } catch (e) { still = null; }
    if (still === 0) return j;
    const verb = opt.method === 'DELETE' ? 'حذفه' : 'تعديله';
    const what = opt.method === 'DELETE' ? 'اتحذفش' : 'اتغيرش';
    const e = new Error(still === null
      ? 'الصف ' + what + ' — مش قادرين نتأكد السبب دلوقتي، حدّث الصفحة وجرّب تاني'
      : 'السجل لسه موجود، والصلاحية منعت ' + verb + ' — الحساب ده مش معاه صلاحية كفاية');
    e.status = 403; throw e;
  }
  return j;
}
const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} });

/* ---------- auth ---------- */
async function signIn(ident, pw) {
  let email = ident.trim();
  if (email.indexOf('@') < 0) {
    /* resolve_login مابترجّعش إيميل غير لما الباسورد يطابق — يعني مفيش تحويل
       لموبايل/يوزرنيم لإيميل من غير باسورد صح. */
    const r = await rpc('resolve_login', { ident: email, pw: pw });
    const mail = (typeof r === 'string' && r.indexOf('@') > 0) ? r : '';
    if (!mail) throw new Error('الإيميل أو الباسورد غلط');
    email = mail;
  }
  const r = await fetch(SB + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email, password: pw })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(arErr(j.error_description || j.msg || j.message, r.status));
  saveSess(j);
  await loadProfile();
}
const KNOWN_PERMS = ['products_edit', 'settings_edit', 'orders_view', 'orders_update', 'orders_cancel', 'orders_delete', 'prices_edit', 'customers_view', 'customers_contact', 'customers_edit', 'customers_reset_pw', 'support_reply', 'support_initiate', 'support_ratings_edit', 'staff_manage', 'site_manage', 'site_dev', 'posts_manage', 'errors_view', 'stats_view'];
async function loadProfile() {
  const uid = S.sess && S.sess.user && S.sess.user.id;
  let rows = [];
  S.authFail = false;
  try { rows = await api('/rest/v1/profiles?select=id,email,name,phone,role,permissions&id=eq.' + encodeURIComponent(uid)); }
  catch (e) { if (e && (e.status === 401 || e.status === 403)) S.authFail = true; }
  let p = (rows && rows[0]) || {};
  S.profile = p;
  S.role = p.role || null;
  S.perms = Array.isArray(p.permissions) ? p.permissions.slice() : [];
  if (!p.id) S.profile = { email: (S.sess.user && S.sess.user.email) || '', name: '', role: null };
  /* fallback: ask the DB directly when the profile row is not readable */
  if (!S.role && !S.perms.length) {
    let staff = false;
    for (const fn of ['is_staff', 'sm_is_staff']) {
      try { const r = await rpc(fn, {}); if (r === true || r === 'true') { staff = true; break; } }
      catch (e) { if (e && (e.status === 401 || e.status === 403)) S.authFail = true; }
    }
    if (staff) {
      const found = [];
      await Promise.all(KNOWN_PERMS.map(async (perm) => {
        for (const fn of ['has_perm', 'sm_can']) {
          try { const r = await rpc(fn, { p: perm }); if (r === true) { found.push(perm); return; } } catch (e) { }
        }
      }));
      S.perms = found;
      /* لو كل الصلاحيات راجعة true يبقى الحساب مالك (sm_can فيها استثناء owner) */
      S.role = (found.length >= KNOWN_PERMS.length && KNOWN_PERMS.length > 0) ? 'owner' : 'staff';
    }
  }
}
function can(perm) {
  if (S.role === 'owner') return true;
  if (!S.perms.length) return false;
  return S.perms.indexOf(perm) >= 0;
}
/* شاشة المنتجات بتفتح كمان لصاحب «تعديل الأسعار» — يشوف المنتج ويعدّل سعره بس */
function canNav(n) { if (!n) return false; if (!n.perm) return true; if (can(n.perm)) return true; return Array.isArray(n.permAlt) && n.permAlt.some(can); }
function isStaff() { return S.role === 'owner' || ['manager', 'shipping', 'ops', 'viewer'].indexOf(S.role) >= 0 || S.perms.length > 0; }

/* ---------- nav ---------- */
const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z"/></svg>',
  orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><circle cx="4.4" cy="6.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.4" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.4" cy="17.5" r="1.3" fill="currentColor" stroke="none"/></svg>',
  products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 7.5 12 3 3.5 7.5v9L12 21l8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>'
};
/* نفس تقسيم لوحة تطبيق الإدارة بالحرف: الرئيسية · الطلبات · المنتجات · الإدارة */
const NAV = [
  { id: 'dashboard', label: 'الرئيسية', svg: ICON.home, perm: null },
  { id: 'orders', label: 'الطلبات', svg: ICON.orders, perm: 'orders_view' },
  { id: 'products', label: 'المنتجات', svg: ICON.products, perm: 'products_edit', permAlt: ['prices_edit'] },
  { id: 'printopts', label: 'أنواع الطباعة', svg: ICON.products, perm: 'products_edit' },
  /* 2026-12-29: «أخطاء العملاء» مكانت في القائمة الرئيسية وكمان أول عنصر في «الإدارة» —
     شيلناها من الرئيسية عشان تطابق شاشة more في تطبيق الإدارة */
  { id: 'more', label: 'الإدارة', svg: ICON.more, perm: null }
];
function renderNav() {
  const nav = $('#nav');
  nav.innerHTML = NAV.filter(n => canNav(n)).map(n => {
    /* العداد الأحمر بيبان على «الإدارة» كمان عشان أي رسالة جديدة تبان من أي صفحة */
    const badge = ((n.id === 'support' || n.id === 'more') && SUPPORT_UNREAD > 0) ? `<span class="pill bad" style="margin-inline-start:6px">${SUPPORT_UNREAD}</span>` : '';
    return `<a href="#/${n.id}" data-p="${n.id}" class="${S.page === n.id ? 'on' : ''}"><span class="ico">${n.svg || n.ico || ''}</span>${esc(n.label)}${badge}</a>`;
  }).join('');
  const p = S.profile || {};
  $('#who').innerHTML = `<b>${esc(p.name || p.email || 'موظف')}</b>
    <span class="muted" style="color:#8b95a3">${esc(p.role || '')} ${S.perms.length ? '· ' + S.perms.length + ' صلاحية' : ''}</span>
    <button id="helpBtn" style="margin-inline-end:6px">؟ مساعدة</button><button id="logoutBtn">خروج</button>`;
  $('#helpBtn').onclick = showHelp;
  $('#logoutBtn').onclick = doLogout;
}
async function doLogout() {
  try { RT.stop(); } catch (e) { }
  try { await api('/auth/v1/logout', { method: 'POST' }); } catch (e) { }
  clearSess(); showLogin('');
}

/* ---------- shell ---------- */
function showLogin(err) {
  $('#app').classList.add('hide'); $('#login').classList.remove('hide');
  $('#loginErr').textContent = err || '';
}
function showApp() {
  $('#login').classList.add('hide'); $('#app').classList.remove('hide');
  renderNav(); route();
  startRealtime();
  /* تحديث لحظي للطلبات والإعلانات والإعدادات والموظفين (بعد ما الجلسة تبقى موجودة) */
  try { if (typeof LIVE !== 'undefined' && LIVE.start) LIVE.start(); } catch (e) { }
  try { if (typeof notifMount === 'function') notifMount(); } catch (e) { }
}
function setTitle(t) { $('#pageTitle').textContent = t; }

/* ---------- modal ---------- */
function modal(opts) {
  const root = $('#modalRoot');
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
    <div class="mh"><b>${esc(opts.title || '')}</b><div class="sp"></div><button class="x" aria-label="إغلاق">×</button></div>
    <div class="mb"></div>${opts.footer === false ? '' : '<div class="mf"><div class="sp"></div></div>'}</div>`;
  root.appendChild(bg);
  const close = () => bg.remove();
  bg.querySelector('.x').onclick = close;
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  const box = bg.querySelector('.mb');
  const foot = bg.querySelector('.mf');
  return { bg, body: box, foot, close };
}
function dock(opts) {
  const root = $('#modalRoot');
  const el = document.createElement('div');
  el.className = 'dock' + (opts && opts.wide ? ' wide' : '');
  el.innerHTML = `<div class="dock-head"><b>${esc((opts && opts.title) || '')}</b><span class="sp" style="flex:1"></span>
      <button class="btn sm" data-a="wide" title="تكبير/تصغير">⤢</button>
      <button class="x" data-a="close" aria-label="إغلاق">×</button></div>
    <div class="dock-body"></div><div class="dock-foot"></div>`;
  root.appendChild(el);
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-a=close]').onclick = close;
  el.querySelector('[data-a=wide]').onclick = () => el.classList.toggle('wide');
  return { el, body: el.querySelector('.dock-body'), foot: el.querySelector('.dock-foot'), close };
}

function confirmBox(msg, onYes, yesLabel) {
  const m = modal({ title: 'تأكيد' });
  m.body.innerHTML = `<p style="margin:0;line-height:1.9">${esc(msg).replace(/\n/g, '<br>')}</p>`;
  const b = document.createElement('button');
  b.className = 'btn primary'; b.textContent = yesLabel || 'تأكيد';
  b.onclick = async () => { m.close(); await onYes(); };
  const c = document.createElement('button'); c.className = 'btn'; c.textContent = 'إلغاء'; c.onclick = m.close;
  m.foot.prepend(b); m.foot.prepend(c);
}
/* رسالة لازم تتقري: نافذة بتفضل لحد ما تتقفل — مش توست بيطير قبل ما حد يشوفه */
function alertBox(msg, title) {
  const m = modal({ title: title || 'تنبيه' });
  m.body.innerHTML = `<p style="margin:0;line-height:1.9">${esc(msg).replace(/\n/g, '<br>')}</p>`;
  const b = document.createElement('button');
  b.className = 'btn primary'; b.textContent = 'تمام'; b.onclick = m.close;
  m.foot.prepend(b);
}

/* ---------- router ---------- */
const VIEWS = {};
/* بوابة صلاحية الشاشات: كل شاشة ليها صلاحية من قايمة التنقل أو من كروت «الإدارة» */
const VIEW_PERM_EXTRA = { categories: 'products_edit', errorsapp: 'errors_view', errorsSite: 'errors_view' };
function viewPerm(id) {
  try {
    const n = (typeof NAV !== 'undefined' ? NAV : []).find(x => x.id === id);
    if (n) return n.perm ? { perm: n.perm, alt: n.permAlt } : null;
    const items = [].concat(typeof MORE_ITEMS !== 'undefined' ? MORE_ITEMS : [], typeof WEB_ITEMS !== 'undefined' ? WEB_ITEMS : []);
    const it = items.find(x => x.id === id);
    if (it) return { perm: it.perm || null, ownerOnly: !!it.ownerOnly };
    if (VIEW_PERM_EXTRA[id]) return { perm: VIEW_PERM_EXTRA[id] };
  } catch (e) {}
  return null;
}
function route() {
  if (window.__pageTimer) { clearInterval(window.__pageTimer); window.__pageTimer = null; }
  window.__supportLive = null; window.__threadLive = null;
  /* أي مودال طلب/تأكيد مفتوح يتقفل مع تغيير الصفحة — كان بيفضل فوق الصفحة الجديدة ويغطيها */
  try { const mr = $('#modalRoot'); if (mr) mr.querySelectorAll('.modal-bg, .dock').forEach(function (m) { m.remove(); }); } catch (e) {}
  /* درج الدعم كان بيفضل مفتوح فوق الشاشة الجديدة بعد التنقل وبيقفل اللايف بتاعه في نفس الوقت
     (__supportLive/__threadLive بيتصفّروا فوق) — فبيفضل درج ميت مغطي الصفحة. بنقفله بالـclose بتاعه
     عشان يشيل مستمع الكيبورد كمان. */
  try { if (window.__dock && typeof window.__dock.close === 'function') window.__dock.close(); } catch (e) {}
  window.__dock = null;
  const h = (location.hash || '#/dashboard').replace(/^#\//, '');
  const [page, qs] = h.split('?');
  let id = VIEWS[page] ? page : (NAV.find(n => canNav(n)) || NAV[0]).id;
  /* مفيش شاشة بتفتح من غير صلاحيتها — حتى لو حد كتب الرابط بإيده */
  const need = viewPerm(id);
  if (need && ((need.perm && !can(need.perm) && !((need.alt || []).some(can))) || (need.ownerOnly && S.role !== 'owner'))) {
    const first = (NAV.find(n => canNav(n)) || NAV[0]).id;
    toast('الشاشة دي محتاجة صلاحية مش متاحة في حسابك', 'bad');
    if (location.hash !== '#/' + first) { location.hash = '#/' + first; }
    else { S.page = first; renderNav(); }
    return;
  }
  S.page = id; S.query = {};

  if (qs) qs.split('&').forEach(kv => { const [k, v] = kv.split('='); S.query[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
  renderNav();
  $('#headSearch').innerHTML = '';
  const view = VIEWS[id];
  setTitle(view.title || '');
  /* عنصر جديد لكل صفحة: أي تحميل قديم لسه شغال بيكتب في العنصر القديم ومش بيبوّظ الصفحة الجديدة */
  const old = $('#content');
  const fresh = document.createElement('div');
  fresh.className = 'content'; fresh.id = 'content';
  fresh.innerHTML = '<div class="empty">جاري التحميل…</div>';
  if (old && old.parentNode) old.replaceWith(fresh); else $('#main').appendChild(fresh);
  /* أي شاشة بتعمل render متزامن بترجع undefined — Promise.resolve بتخلي .catch يشتغل مع الاتنين */
  Promise.resolve(view.render(fresh)).catch(e => showErr(fresh, e));
}
function showErr(el, e) {
  /* 2026-12-29: مفيش نص تقني للموظف — التفاصيل بتتسجل في سجل الأخطاء وبتتعرض عربي بس */
  const _m = (typeof errText === 'function') ? errText(e) : 'حصلت مشكلة — جرّب تاني';
  el.innerHTML = `<div class="err-box"><b>مشكلة:</b> ${esc(_m)}
${e && e.status === 403 ? '\n(الصلاحية ناقصة لهذا الحساب)' : ''}
${e && e.status === 401 ? '\n(الجلسة محتاجة تسجيل دخول تاني)' : ''}</div>`;
}
function nav(page) { location.hash = '#/' + page; }

/* ---------- مسح ملفات من الـstorage ----------
   الحذف من الجدول مش بيمسح الملف، فالملفات بتفضل يتيمة وبتتملى الحاوية.
   بنرجّع نتيجة بدل ما نرمي، عشان نقدر نقول للمستخدم «الصف اتمسح والملف لسه موجود». */
function storagePathOf(bucket, v) {
  let p = String(v || '').trim();
  if (!p) return '';
  p = p.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/(public\/)?/i, '');
  p = p.replace(/^https?:\/\/showmasr\.com\/img\//i, '');
  if (p.indexOf(bucket + '/') === 0) p = p.slice(bucket.length + 1);
  return p.replace(/^\/+/, '');
}
async function storageRemove(bucket, paths) {
  const list = Array.from(new Set((paths || []).map(v => storagePathOf(bucket, v)).filter(Boolean)));
  if (!list.length) return { ok: true, failed: [] };
  try {
    const r = await fetch(UPLOAD_BASE + bucket, {
      method: 'DELETE',
      headers: { apikey: KEY, Authorization: 'Bearer ' + (S.sess && S.sess.access_token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: list })
    });
    if (!r.ok) {
      const t = await r.text();
      /* البكت مش موجود = مفيش ملفات يتامى فيه؛ مش خطأ يستاهل تحذير للمالك */
      if (/NoSuchBucket|Bucket not found/i.test(t)) return { ok: true, failed: [] };
      throw new Error(t.slice(0, 160));
    }
    return { ok: true, failed: [] };
  } catch (e) { return { ok: false, failed: list, error: (e && e.message) || String(e) }; }
}

/* ---------- أي استثناء مش متوقع لازم يبان للمستخدم ----------
   زرار بيرمي خطأ كان بيموت في صمت ومحدش يعرف ليه «الزرار مش بيعمل حاجة». */
window.addEventListener('error', (ev) => {
  try {
    const msg = (ev && ev.message) || 'خطأ غير معروف';
    if (/Script error/i.test(msg)) return;
    if (typeof toast === 'function') toast('حصلت مشكلة غير متوقعة: ' + String(msg).slice(0, 160), 'bad');
    if (typeof logErr === 'function') logErr(String(msg), 0, (ev && ev.filename ? ev.filename : '') + ':' + (ev && ev.lineno ? ev.lineno : ''));
  } catch (e) { }
});
window.addEventListener('unhandledrejection', (ev) => {
  try {
    const r = ev && ev.reason;
    const msg = (r && (r.message || r.msg)) || r || 'خطأ غير معروف';
    if (typeof toast === 'function') toast('حصلت مشكلة: ' + String(msg).slice(0, 160), 'bad');
    if (typeof logErr === 'function') logErr(String(msg), 0, 'unhandledrejection');
  } catch (e) { }
});

/* ---------- طلب بناء الموقع ----------
   الموقع بيقرا الكتالوج من /data/catalog.json اللي بيتولّد وقت البناء، فتعديل من اللوحة
   مش بيوصل للموقع غير لما البناء يشتغل. بنكتب علامة في settings بعد كل حفظ ناجح،
   والبناء بياخدها ويشغّل نفسه. مفيش أي توكن كتابة في المتصفح، ولو العلامة فشلت
   الحفظ نفسه مابيتأثرش. */
async function siteBuildFlag(kind, ref, fields) {
  try {
    const u = (S && S.sess && S.sess.user) || {};
    const value = {
      at: new Date().toISOString(),
      by: String(u.email || u.id || 'admin'),
      kind: String(kind || 'catalog'),
      ref: ref ? String(ref) : null,
      fields: Array.isArray(fields) ? fields.slice(0, 15) : null
    };
    await api('/rest/v1/settings?on_conflict=key', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: { key: 'site_build_request', value, updated_at: value.at }
    });
    return value;
  } catch (e) { try { console.warn('site build flag failed', e); } catch (_) { } return null; }
}

/* ---------- حالة الموقع بعد الحفظ ----------
   الموقع بيقرا الكتالوج من /data/catalog.json اللي بيتولّد وقت بناء الموقع.
   يعني تعديل من اللوحة مش بيوصل للموقع غير لما البناء يشتغل. الدالة دي بتقارن اللي
   الموقع بيوريه دلوقتي باللي اتحفظ، وبتقول للموظف بصراحة: الموقع مطابق ولا لسه على القديم. */
async function siteCatalogCheck(pid, want, savedAt) {
  const out = { checked: false, live: null, stale: false, missing: false, generated_at: null, err: null };
  try {
    const r = await fetch('https://showmasr.com/data/catalog.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    out.checked = true;
    out.generated_at = d && d.generated_at ? d.generated_at : null;
    const p = ((d && d.products) || []).find(x => x && x.id === pid);
    if (!p) { out.stale = true; out.missing = true; return out; }
    out.live = { name: p.name, base: p.base };
    const nmOk = !want || !want.name || String(p.name || '') === String(want.name);
    const bsOk = !want || want.base == null || Number(p.base) === Number(want.base);
    const genT = out.generated_at ? new Date(out.generated_at).getTime() : 0;
    const builtBefore = savedAt ? genT < (Number(savedAt) - 60000) : false;
    out.stale = !(nmOk && bsOk) || builtBefore;
  } catch (e) { out.err = e.message || String(e); }
  return out;
}

/* ---------- dashboard — نفس شاشة «الرئيسية» في لوحة التطبيق ---------- */
VIEWS.dashboard = {
  title: 'الرئيسية',
  async render(el) {
    const canOrders = can('orders_view');
    let orders = [], hidden = null;
    try { orders = canOrders ? (await api('/rest/v1/orders?select=id,status,est_price,subtotal,quote_needed,created_at,user_id,item_count,customer_name&is_test=not.is.true&order=created_at.desc&limit=300')) || [] : []; } catch (e) { orders = []; }
    try { const r = await api('/rest/v1/products?select=id&active=eq.false', { count: true }); hidden = r.total; } catch (e) { hidden = null; }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nw = orders.filter(o => o.status === 'sent').length;
    const pr = orders.filter(o => o.status === 'confirmed' || o.status === 'progress').length;
    const rd = orders.filter(o => o.status === 'ready').length;
    const sum = orders.filter(o => o.status !== 'canceled' && new Date(o.created_at) >= monthStart)
      .reduce((a, o) => a + (Number(o.est_price || o.subtotal || 0) || 0), 0);
    const today = now.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });

    const alerts = [];
    const old = orders.filter(o => o.status === 'sent' && (Date.now() - new Date(o.created_at).getTime()) > 12 * 3600e3).length;
    if (old) alerts.push({ t: old + ' طلب جديد مستني رد من أكتر من 12 ساعة', s: 'افتح الطلبات وردّ على العميل', go: 'orders' });
    const quote = orders.filter(o => o.quote_needed && o.status !== 'canceled' && o.status !== 'done').length;
    if (quote) alerts.push({ t: quote + ' طلب مستني تسعير', s: 'حدّد السعر عشان يتبعت للعميل', go: 'orders' });
    if (hidden) alerts.push({ t: hidden + ' منتج مقفول', s: 'مش ظاهر للعملاء دلوقتي', go: 'products' });

    const recent = orders.slice(0, 3);
    el.innerHTML = `<div class="secrow"><b>نظرة سريعة</b><span class="muted">${esc(today)}</span></div>
      <div class="cards">
        <div class="card"><div class="k">طلبات جديدة</div><div class="v">${nw}</div></div>
        <div class="card"><div class="k">تحت التنفيذ</div><div class="v">${pr}</div></div>
        <div class="card"><div class="k">جاهز للتسليم</div><div class="v">${rd}</div></div>
        <div class="card"><div class="k">إجمالي الشهر (تقديري)</div><div class="v">${money(sum)}</div></div>
      </div>
      <div class="panel"><div class="bar"><b>أحدث الطلبات</b><div class="sp"></div><a class="btn sm" href="#/orders">كل الطلبات</a></div>
        <div id="homeOrders"><div class="empty">جاري التحميل…</div></div></div>
      <div class="panel"><div class="bar"><b>محتاج انتباهك</b></div>
        <div class="mgrid">${alerts.length ? alerts.map(a => `<a class="mrow" href="#/${a.go}">
          <span class="mmain"><span class="mt">${esc(a.t)}</span><span class="ms">${esc(a.s)}</span></span>
          <span class="mch">›</span></a>`).join('') : '<div class="empty">كل حاجة تمام</div>'}</div></div>`;

    const box = $('#homeOrders');
    if (!box) return;
    if (!canOrders) { box.innerHTML = '<div class="empty">حسابك مش عنده صلاحية عرض الطلبات</div>'; return; }
    if (!recent.length) { box.innerHTML = '<div class="empty">مفيش طلبات لسه</div>'; return; }
    box.innerHTML = `<table><thead><tr><th>الطلب</th><th>العميل</th><th>القطع</th><th>القيمة</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>` +
      recent.map(o => `<tr><td class="mono"><a href="#/orders">${esc(o.id)}</a></td>
        <td>${esc(o.customer_name || (typeof custName === 'function' ? custName(o.user_id) : '—'))}</td>
        <td class="num">${o.item_count == null ? '—' : o.item_count}</td>
        <td class="num">${o.quote_needed ? '<span class="pill warn">مستني تسعير</span>' : money(o.est_price || o.subtotal || 0)}</td>
        <td>${typeof stPill === 'function' ? stPill(o.status) : esc(o.status || '')}</td>
        <td class="nowrap">${dt(o.created_at)}</td></tr>`).join('') + '</tbody></table>';
  }
};

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  /* أمان: الباسورد عمره ما يفضل في عنوان الصفحة.
     لو حد فتح لينك قديم فيه ident/pw، بنمسحهم من العنوان فورًا (history.replaceState)
     من غير ما نستخدم الباسورد اللي فيه. */
  try {
    const qs = new URLSearchParams(location.search);
    if (qs.has('pw') || qs.has('ident')) {
      const idv = qs.get('ident') || '';
      const clean = location.pathname + (location.hash || '');
      try { history.replaceState({}, '', clean); } catch (e) {}
      const iEl = document.getElementById('ident');
      if (iEl && idv && !iEl.value) iEl.value = idv;
    }
  } catch (e) {}
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginBtn'); btn.disabled = true; $('#loginErr').textContent = '';
    try {
      await signIn($('#ident').value, $('#pw').value);
      if (!isStaff()) { clearSess(); showLogin('الحساب ده مش حساب موظف في شومصر.'); return; }
      showApp();
    } catch (err) { $('#loginErr').textContent = err.message || 'فشل الدخول'; }
    finally { btn.disabled = false; }
  });
  $('#refreshBtn').onclick = () => route();
  const cb = $('#claimBtn'); if (cb) cb.onclick = () => claimModal();
  window.addEventListener('hashchange', route);
  const s = loadSess();
  if (s && s.access_token) {
    S.sess = s;
    try { await loadProfile(); } catch (e) { }
    if (isStaff()) { showApp(); return; }
    const expired = !!S.authFail;
    clearSess();
    /* السبب بيبان: جلسة انتهت ≠ حساب مش موظف. الرسالة الفاضية كانت بتسيب الموظف تايه. */
    showLogin(expired ? 'انتهت الجلسة — سجّل الدخول تاني' : 'الحساب ده مش حساب موظف في شومصر.');
    return;
  }
  showLogin('');
});

function showHelp() {
  const m = modal({ title: 'مساعدة سريعة' });
  m.body.innerHTML = `<div style="line-height:1.9;font-size:13.5px">
    <p style="margin:0 0 8px"><b>الدخول</b>: نفس إيميل وباسورد تطبيق الإدارة. الصلاحيات هي هي — اللي مش مسموح له مش هيشوف القسم.</p>
    <p style="margin:0 0 8px"><b>المنتجات</b>: «+ منتج جديد» أو «تعديل». الصور تترفع من نفس الفورم. المواد والمقاسات تحت في نفس الشاشة.</p>
    <p style="margin:0 0 8px"><b>الإعلانات</b>: لازم ترفع ملف البانر الأول (زرار رفع)، وبعدين تحفظ.</p>
    <p style="margin:0 0 8px"><b>الطلبات</b>: بتيجي من التطبيق والموقع. من هنا تغيّر الحالة وتكتب ملاحظات، أو تعمل طلب جديد للعميل.</p>
    <p style="margin:0 0 8px"><b>الدعم</b>: افتح المحادثة واكتب الرد — العميل بياخد إشعار. «إنهاء المحادثة» بيقفلها ويطلب تقييم.</p>
    <p style="margin:0 0 8px"><b>العملاء</b>: قائمة المسجلين مع عدد طلباتهم، و«تصدير CSV» بينزل ملف يفتح في إكسل بالعربي (فيه الاسم والموبايل والإيميل وتاريخ التسجيل وعدد الطلبات). الموبايل والإيميل بيظهروا بس للي عنده صلاحية «بيانات تواصل العملاء».</p>
    <p style="margin:0 0 8px"><b>الموظفين والصلاحيات</b>: «+ إضافة موظف» بيطلع كود تفعيل مرة واحدة — الموظف بيدوس «عندي كود تفعيل» في صفحة الدخول ويعمل حسابه. بعدها تعدّل صلاحيات أي موظف من نفس الشاشة، و«إلغاء» بترجّعه عميل عادي.</p>
    <p style="margin:0"><b>الأرقام صفر</b> معناها مفيش بيانات فعلًا، مش عطل.</p>
  </div>`;
}


/* ---------- قاعدة التباين (طلب محمود) ----------
   أي عنصر له تعبئة (خلفية مش شفافة) بيتحدد لون نصه من لون الخلفية نفسه:
   غامقة -> أبيض، فاتحة أو ملوّنة -> أسود. بتشتغل بعد كل رسم ولو الثيم اتغير. */
(function () {
  var ON_DARK = '#ffffff', ON_LIGHT = '#0b0f14';
  var SEL = 'button,.btn,.pill,.tag,.mic,.seg button,th,td,.err-box,.toast,.chip,.wmchip,input,select,textarea,.card';
  function parse(c) {
    var m = String(c || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length < 3) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  var WHITE = { r: 255, g: 255, b: 255 }, BLACK = { r: 11, g: 15, b: 20 };
  function fixOne(el) {
    if (!el || el.nodeType !== 1) return;
    /* استثناء واحد مقصود: زر الخطر — أحمر على أبيض بتباين 5.9:1 ومقصود يفضل أحمر. */
    if (el.classList && el.classList.contains('danger')) return;
    var bg;
    try { bg = getComputedStyle(el).backgroundColor; } catch (e) { return; }
    var c = parse(bg);
    if (!c || c.a < 0.85) return;
    /* القاعدة: الأسود لو الخلفية فاتحة أو ملوّنة، والأبيض لو غامقة فعلاً.
       عمليًا: بنختار اللون اللي تباينه أعلى، فالبرتقالي (وهو ملوّن) بياخد أسود. */
    var l = lum(c);
    var cBlack = (l + 0.05) / 0.05;
    var cWhite = 1.05 / (l + 0.05);
    var want = cBlack >= cWhite ? ON_LIGHT : ON_DARK;
    var have = parse(getComputedStyle(el).color);
    var target = want === ON_DARK ? WHITE : BLACK;
    if (!have || Math.abs(lum(have) - lum(target)) > 0.02) el.style.setProperty('color', want, 'important');
  }
  function contrastFix(root) {
    var scope = (root && root.querySelectorAll) ? root : document;
    if (scope !== document && scope.matches && scope.matches(SEL)) fixOne(scope);
    if (scope.querySelectorAll) scope.querySelectorAll(SEL).forEach(fixOne);
  }
  var t = null;
  function schedule() { clearTimeout(t); t = setTimeout(function () { contrastFix(document); }, 120); }
  window.contrastFix = contrastFix;
  document.addEventListener('DOMContentLoaded', function () { contrastFix(document); schedule(); });
  try { new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] }); } catch (e) { }
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', schedule); } catch (e) { }
  setInterval(function () { if (!document.hidden) contrastFix(document); }, 4000);
})();
