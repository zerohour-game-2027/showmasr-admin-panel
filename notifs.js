/* ShowMasr admin panel — مركز الإشعارات
   كل الأنواع في مكان واحد بأيقونات وعدّاد غير مقروء، والضغط على إشعار بيفتح مكانه.
   المصدر: sm_push_outbox (نفس مصدر إشعارات التطبيق) — RLS بيسمح للموظف بصفوفه بس،
   وقراءة/تحديد كمقروء عبر sm_notif_read / sm_notif_read_all. */

const NOTIF_GROUPS = [
  { key: 'support', label: 'رسايل الدعم', perm: 'support_reply', color: 'pink', icon: 'chat', types: ['support', 'support_message', 'support_reply'] },
  { key: 'order', label: 'الطلبات', perm: 'orders_view', color: 'blue', icon: 'box', types: ['order', 'order_status'] },
  { key: 'conv', label: 'المحادثات', perm: 'support_reply', color: 'navy', icon: 'bubble', types: ['conversation', 'support_closed', 'rating'] },
  { key: 'member', label: 'الأعضاء', perm: 'customers_view', color: 'green', icon: 'user', types: ['signup', 'phone_request', 'phone_change', 'password_help', 'account'] }
];
const NOTIF_OTHER = { key: 'other', label: 'تنبيهات تانية', perm: null, color: 'grey', icon: 'bell', types: [] };

const NOTIF_ICON = {
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12.5c0 3.6-3.6 6.5-8 6.5-1 0-2-.2-2.9-.5L4.5 20l1.2-3.2C4.6 15.6 4 14.1 4 12.5 4 8.9 7.6 6 12 6s8 2.9 8 6.5z"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></svg>',
  bubble: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16v9H9l-5 4z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 20c1.2-3.6 3.9-5.4 7.2-5.4s6 1.8 7.2 5.4"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 1 0-12 0c0 4-1.6 5.2-2 6h16c-.4-.8-2-2-2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>'
};

const NOTIF = { items: [], loading: false, filter: '' };

function notifGroupOf(type) {
  const t = String(type || '').toLowerCase();
  for (const g of NOTIF_GROUPS) if (g.types.indexOf(t) >= 0) return g;
  return NOTIF_OTHER;
}
/* الموظف بيشوف بس الأنواع اللي عنده صلاحيتها — والشاشة كلها تختفي لو مفيش ولا نوع */
function notifAllowedGroups() {
  return NOTIF_GROUPS.filter(g => !g.perm || can(g.perm));
}
function notifCanSee(type) {
  const g = notifGroupOf(type);
  if (g.key === 'other') return notifAllowedGroups().length > 0;
  return !g.perm || can(g.perm);
}

async function notifLoad() {
  if (NOTIF.loading) return NOTIF.items;
  NOTIF.loading = true;
  try {
    const uid = S.sess && S.sess.user && S.sess.user.id;
    if (!uid) { NOTIF.items = []; return NOTIF.items; }
    const rows = await api('/rest/v1/sm_push_outbox?select=id,title,body,data,created_at,read_at&user_id=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=120');
    NOTIF.items = (rows || [])
      .map(r => ({ id: r.id, title: r.title || '', body: r.body || '', type: (r.data && r.data.type) || 'general', ref: (r.data && r.data.id) || null, at: r.created_at, read: !!r.read_at }))
      .filter(r => notifCanSee(r.type));
    return NOTIF.items;
  } catch (e) {
    NOTIF.items = [];
    return NOTIF.items;
  } finally { NOTIF.loading = false; }
}

function notifUnreadCount() { return NOTIF.items.filter(r => !r.read).length; }

function notifPaintBell() {
  const box = document.querySelector('#notifBell');
  if (!box) return;
  if (!notifAllowedGroups().length) { box.style.display = 'none'; return; }
  box.style.display = '';
  const n = notifUnreadCount();
  const b = box.querySelector('.nbadge');
  if (b) { b.textContent = n > 99 ? '99+' : String(n); b.style.display = n ? '' : 'none'; }
}

function notifPaintList(box) {
  const g = NOTIF.filter ? NOTIF_GROUPS.find(x => x.key === NOTIF.filter) : null;
  const list = NOTIF.items.filter(r => !g || notifGroupOf(r.type).key === g.key);
  if (!list.length) { box.innerHTML = '<div class="empty">مفيش إشعارات هنا</div>'; return; }
  box.innerHTML = list.slice(0, 60).map(r => {
    const grp = notifGroupOf(r.type);
    return `<a href="#" class="nrow${r.read ? '' : ' unread'}" data-nid="${esc(String(r.id))}" data-ntype="${esc(r.type)}" data-nref="${esc(String(r.ref || ''))}">
      <span class="mic" data-c="${esc(grp.color || 'blue')}">${NOTIF_ICON[grp.icon] || NOTIF_ICON.bell}</span>
      <span class="mmain"><span class="mt">${esc(r.title || grp.label)}${r.read ? '' : ' <span class="pill bad">جديد</span>'}</span>
      <span class="ms">${esc(String(r.body || '').slice(0, 90))}</span></span>
      <span class="mch" style="font-size:11.5px;color:#98a2b3">${dt(r.at)}</span></a>`;
  }).join('');
  box.querySelectorAll('.nrow').forEach(a => a.onclick = async (e) => {
    e.preventDefault();
    await notifOpen(a.getAttribute('data-nid'), a.getAttribute('data-ntype'), a.getAttribute('data-nref'));
  });
}

async function notifOpen(id, type, ref) {
  try { await rpc('sm_notif_read', { p_id: String(id) }); } catch (e) { }
  const it = NOTIF.items.find(x => String(x.id) === String(id));
  if (it) it.read = true;
  notifPaintBell();
  const grp = notifGroupOf(type);
  if (grp.key === 'order' && ref) { location.hash = '#/orders?open=' + encodeURIComponent(ref); return; }
  if ((grp.key === 'support' || grp.key === 'conv') && ref) {
    /* ref = معرّف الجلسة — بنجيب صاحبها وبعدين نفتح المحادثة نفسها */
    try {
      const rows = await api('/rest/v1/sm_support_sessions?select=id,user_id,customer_name&id=eq.' + encodeURIComponent(ref));
      const s = (rows || [])[0];
      if (s) { location.hash = '#/support?session=' + encodeURIComponent(s.id); return; }
    } catch (e) { }
    location.hash = '#/support';
    return;
  }
  location.hash = '#/support';
}

async function notifCenter() {
  const m = modal({ title: 'الإشعارات', wide: true, footer: false });
  m.body.innerHTML = `<div class="ntiles" id="ntiles"></div>
    <div class="panel" style="margin-top:10px"><div class="bar"><b id="ntitle">كل الإشعارات</b><div class="sp"></div>
      <button class="btn sm" id="nAll">تحديد الكل كمقروء</button></div>
      <div id="nlist"><div class="empty">جاري التحميل…</div></div></div>`;
  await notifLoad();
  const groups = notifAllowedGroups();
  const counts = {};
  NOTIF.items.forEach(r => { if (!r.read) { const k = notifGroupOf(r.type).key; counts[k] = (counts[k] || 0) + 1; } });
  const tile = (g, n) => `<button class="ntile${NOTIF.filter === g.key ? ' on' : ''}" data-g="${esc(g.key)}">
      <span class="mic" data-c="${esc(g.color)}">${NOTIF_ICON[g.icon] || NOTIF_ICON.bell}</span>
      <span class="ntile-t">${esc(g.label)}</span>
      <span class="ntile-n${n ? ' has' : ''}">${n || 0}</span></button>`;
  const total = notifUnreadCount();
  m.body.querySelector('#ntiles').innerHTML =
    `<button class="ntile${NOTIF.filter ? '' : ' on'}" data-g=""><span class="mic" data-c="warm">${NOTIF_ICON.bell}</span><span class="ntile-t">الكل</span><span class="ntile-n${total ? ' has' : ''}">${total}</span></button>` +
    groups.map(g => tile(g, counts[g.key] || 0)).join('');
  const listBox = m.body.querySelector('#nlist');
  notifPaintList(listBox);
  m.body.querySelectorAll('.ntile').forEach(b => b.onclick = () => {
    NOTIF.filter = b.getAttribute('data-g');
    m.body.querySelectorAll('.ntile').forEach(x => x.classList.toggle('on', x === b));
    const g = NOTIF_GROUPS.find(x => x.key === NOTIF.filter);
    m.body.querySelector('#ntitle').textContent = g ? g.label : 'كل الإشعارات';
    notifPaintList(listBox);
  });
  m.body.querySelector('#nAll').onclick = async () => {
    try { await rpc('sm_notif_read_all', {}); } catch (e) { toast('مش قادر أحدد كمقروء: ' + errText(e), 'bad'); return; }
    NOTIF.items.forEach(r => r.read = true);
    notifPaintBell(); notifPaintList(listBox);
    m.body.querySelectorAll('.ntile-n').forEach(n => { n.textContent = '0'; n.classList.remove('has'); });
    toast('اتحدد الكل كمقروء', 'ok');
  };
}

function notifMount() {
  const head = document.querySelector('.head');
  if (!head || document.querySelector('#notifBell')) return;
  const btn = document.createElement('button');
  btn.className = 'btn sm';
  btn.id = 'notifBell';
  btn.title = 'الإشعارات';
  btn.innerHTML = `<span style="display:inline-flex;width:16px;height:16px">${NOTIF_ICON.bell}</span><span class="nbadge" style="display:none;margin-inline-start:6px;background:#b42318;color:#fff;border-radius:999px;padding:0 6px;font-size:11px">0</span>`;
  btn.onclick = () => notifCenter();
  const refresh = head.querySelector('#refreshBtn');
  if (refresh) head.insertBefore(btn, refresh); else head.appendChild(btn);
  if (!notifAllowedGroups().length) { btn.style.display = 'none'; return; }
  notifLoad().then(notifPaintBell).catch(() => { });
  /* تحديث العدّاد كل دقيقة وكمان لما الريل تايم ينده علينا */
  if (window.__notifTimer) clearInterval(window.__notifTimer);
  window.__notifTimer = setInterval(() => { if (!document.querySelector('.modal-bg')) notifLoad().then(notifPaintBell); }, 60000);
}
window.__notifRefresh = () => { notifLoad().then(notifPaintBell); };
