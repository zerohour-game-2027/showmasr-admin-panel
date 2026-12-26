/* ShowMasr admin panel — live updates (Supabase Realtime over WebSocket) */
const RT = {
  ws: null, ref: 1, hbTimer: null, table: null, retry: 0, joined: false, onRow: null, onStatus: null, insertOnly: false,
  start(table, onRow, onStatus) {
    this.stop();
    this.table = table; this.onRow = onRow; this.onStatus = onStatus || null; this.retry = 0;
    this.open();
  },
  stop() {
    this.table = null;
    clearInterval(this.hbTimer); this.hbTimer = null;
    if (this.ws) { try { this.ws.onclose = null; this.ws.close(); } catch (e) { } this.ws = null; }
    this.joined = false;
  },
  open() {
    if (!this.table) return;
    const url = 'wss://lxurfcqzxcszkodlatls.supabase.co/realtime/v1/websocket?apikey=' + KEY + '&vsn=1.0.0';
    let ws;
    try { ws = new WebSocket(url); } catch (e) { this.retryLater(); return; }
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.join(); };
    ws.onmessage = (ev) => this.handle(ev.data);
    ws.onerror = () => { };
    ws.onclose = () => {
      this.joined = false;
      clearInterval(this.hbTimer); this.hbTimer = null;
      if (this.onStatus) this.onStatus('down');
      this.retryLater();
    };
  },
  join() {
    const tok = (S.sess && S.sess.access_token) || null;
    const msg = {
      topic: 'realtime:' + this.table, event: 'phx_join',
      payload: {
        config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: this.insertOnly
          ? [{ event: 'INSERT', schema: 'public', table: this.table }]
          : [{ event: 'INSERT', schema: 'public', table: this.table }, { event: 'UPDATE', schema: 'public', table: this.table }] },
        access_token: tok
      },
      ref: String(++this.ref)
    };
    try { this.ws.send(JSON.stringify(msg)); } catch (e) { }
    clearInterval(this.hbTimer);
    this.hbTimer = setInterval(() => {
      try { this.ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) })); } catch (e) { }
    }, 25000);
  },
  handle(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.event === 'phx_reply' && m.payload) {
      if (m.payload.status === 'ok' && !this.joined) { this.joined = true; if (this.onStatus) this.onStatus('live'); }
      else if (m.payload.status === 'error') { if (this.onStatus) this.onStatus('error', m.payload); }
      return;
    }
    if (m.event === 'postgres_changes') {
      const p = m.payload || {};
      const rec = (p.data && p.data.record) || p.record || null;
      const type = (p.data && p.data.type) || p.type || 'INSERT';
      if (!rec) return;
      /* تحديث صف (زي ما الترجمة بتتكتب) مش رسالة جديدة */
      if (type === 'UPDATE') { if (typeof window.__threadUpdate === 'function') { try { window.__threadUpdate(rec); } catch (e) { } } return; }
      if (this.onRow) this.onRow(rec);
    }
  },
  retryLater() {
    if (!this.table) return;
    this.retry++;
    const d = Math.min(30000, 800 * Math.pow(2, Math.min(this.retry, 5)));
    setTimeout(() => {
      if (this.table && (!this.ws || this.ws.readyState > 1)) this.open();
    }, d);
  }
};

/* ---------- live support notifications ---------- */
let SUPPORT_UNREAD = 0;
const BASE_TITLE = 'لوحة إدارة ShowMasr';

function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = beep.ctx || (beep.ctx = new C());
    if (ctx.state === 'suspended') ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880;
    g.gain.value = 0.07;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.16);
  } catch (e) { }
}

function onSupportRow(rec) {
  const mine = rec && rec.staff_id && S.sess && rec.staff_id === S.sess.user.id;
  if (rec && rec.sender === 'customer' && !mine) {
    beep();
    if (S.page !== 'support' || !window.__threadLive) {
      SUPPORT_UNREAD++;
      renderNav();
      document.title = '(' + SUPPORT_UNREAD + ') ' + BASE_TITLE;
    }
    refreshSupportBadge();
  }
  /* المحادثة المفتوحة: الرسالة تتضاف جوّاها على طول (العميل أو أي موظف تاني) */
  if (typeof window.__threadLive === 'function') { try { window.__threadLive(rec); } catch (e) { } }
  if (typeof window.__supportLive === 'function') window.__supportLive(rec, mine);
  try { if (window.__notifRefresh) window.__notifRefresh(); } catch (e) { }
}

/* العداد الأحمر = عدد الرسايل غير المقروءة من السيرفر، مش عدد الرسايل اللي وصلت وإنت واقف */
let __badgeT = null;
function refreshSupportBadge() {
  clearTimeout(__badgeT);
  __badgeT = setTimeout(async () => {
    try {
      const th = await rpc('admin_support_threads');
      const n = (th || []).reduce((a, t) => a + (Number(t.unread != null ? t.unread : (t.unread_admin || 0)) || 0), 0);
      SUPPORT_UNREAD = n;
      renderNav();
      document.title = n ? '(' + n + ') ' + BASE_TITLE : BASE_TITLE;
    } catch (e) { }
  }, 700);
}

/* 1.12.230: طلب جديد يظهر في اللوحة من غير ما حد يدوس «تحديث» */
function onOrderRow(rec) {
  try { beep(); } catch (e) { }
  try { toast('طلب جديد ' + ((rec && rec.id) || '')); } catch (e) { }
  try { if (typeof window.__ordersLive === 'function') window.__ordersLive(rec); } catch (e) { }
  /* إشعار الطلب بيتحفظ في sm_push_outbox مع نفس العملية، فالعدّاد يتحدّث من غير ما حد يعمل تحديث */
  try { if (window.__notifRefresh) window.__notifRefresh(); } catch (e) { }
}

function startRealtime() {
  RT.start('support_messages', onSupportRow, (state, payload) => {
    if (typeof window.__rtStatus === 'function') window.__rtStatus(state, payload);
  });
  /* اتصال تاني مستقل للطلبات — RT الواحد بيشيل جدول واحد بس */
  try {
    const RTO = Object.create(RT);
    RTO.ws = null; RTO.ref = 1; RTO.hbTimer = null; RTO.table = null; RTO.retry = 0; RTO.joined = false; RTO.onRow = null; RTO.onStatus = null;
    RTO.start('orders', onOrderRow, null);
    window.__ordersRT = RTO;
  } catch (e) { }
  /* إشعارات الموظف نفسها (sm_push_outbox) — العدّاد يتحدّث لحظيًا لكل الأنواع، مش بس الدعم والطلبات */
  try {
    const RTN = Object.create(RT);
    RTN.ws = null; RTN.ref = 1; RTN.hbTimer = null; RTN.table = null; RTN.retry = 0; RTN.joined = false; RTN.onRow = null; RTN.onStatus = null; RTN.insertOnly = true;
    RTN.start('sm_push_outbox', function () { try { if (window.__notifRefresh) window.__notifRefresh(); } catch (e) { } }, null);
    window.__notifRT = RTN;
  } catch (e) { }
  /* العداد الأحمر يتقرأ من السيرفر أول ما اللوحة تفتح، مش بس جوّه صفحة الدعم */
  refreshSupportBadge();
}

/* ---------- language of a message ---------- */
function langOf(s) {
  const t = String(s || '');
  const ar = (t.match(/[\u0600-\u06FF]/g) || []).length;
  const la = (t.match(/[A-Za-z]/g) || []).length;
  if (!ar && !la) return null;
  return ar >= la ? 'ar' : 'en';
}
const LANG_LABEL = { ar: 'عربي', en: 'إنجليزي' };
