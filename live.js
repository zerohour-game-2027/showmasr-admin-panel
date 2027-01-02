/* ShowMasr admin panel — تحديث لحظي متعدد الجداول.
   RT في realtime.js بيشترك في جدول واحد (الدعم). الملف ده بيفتح اشتراك واحد إضافي
   بيغطي الجداول اللي بقت لحظية في الداتا، وأي تغيير بيعيد تحميل الشاشة المفتوحة بس. */
const LIVE = {
  ws: null, ref: 1, hb: null, retry: 0, joined: 0, want: 0, timers: {},
  TABLES: ['orders', 'order_notes', 'payments', 'ads', 'ad_types', 'settings', 'profiles', 'staff_invites', 'sm_leads'],
  SCREEN: { orders: 'orders', order_notes: 'orders', payments: 'orders', ads: 'ads', ad_types: 'adtypes', settings: 'settings', profiles: 'staff', staff_invites: 'staff', sm_leads: 'leads' },
  start() {
    if (this.ws && this.ws.readyState <= 1) return;
    let ws;
    try { ws = new WebSocket('wss://lxurfcqzxcszkodlatls.supabase.co/realtime/v1/websocket?apikey=' + KEY + '&vsn=1.0.0'); }
    catch (e) { this.retryLater(); return; }
    this.ws = ws; this.joined = 0; this.want = this.TABLES.length;
    ws.onopen = () => { this.retry = 0; this.TABLES.forEach(t => this.join(t)); this.heartbeat(); };
    ws.onmessage = (ev) => this.handle(ev.data);
    ws.onerror = () => { };
    ws.onclose = () => { this.joined = 0; clearInterval(this.hb); this.hb = null; this.retryLater(); };
  },
  join(table) {
    const tok = (S.sess && S.sess.access_token) || null;
    const evs = ['INSERT', 'UPDATE', 'DELETE'].map(event => ({ event, schema: 'public', table }));
    try {
      this.ws.send(JSON.stringify({
        topic: 'realtime:' + table, event: 'phx_join',
        payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: evs }, access_token: tok },
        ref: String(++this.ref)
      }));
    } catch (e) { }
  },
  heartbeat() {
    clearInterval(this.hb);
    this.hb = setInterval(() => { try { this.ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) })); } catch (e) { } }, 25000);
  },
  handle(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.event === 'phx_reply' && m.payload && m.payload.status === 'ok') { this.joined++; return; }
    if (m.event !== 'postgres_changes') return;
    const p = m.payload || {};
    const table = (p.data && p.data.table) || p.table || '';
    if (!table) return;
    clearTimeout(this.timers[table]);
    this.timers[table] = setTimeout(() => { this.hit(table); }, 500);
  },
  hit(table) {
    /* لو فيه نافذة تعديل مفتوحة، منلمسش الشاشة عشان ما نضيّعش اللي بيتكتب */
    if (document.querySelector('.modal-bg')) return;
    if ((table === 'orders' || table === 'order_notes' || table === 'payments') && typeof window.__ordersLive === 'function') { try { window.__ordersLive({}); } catch (e) { } }
    const scr = this.SCREEN[table];
    if (!scr || S.page !== scr) return;
    if (table === 'orders' || table === 'order_notes' || table === 'payments') return; /* الطلبات عندها تحميلها الخاص */
    this.refresh(scr);
  },
  /* 2026-12-30: كان بينادي go() وهي مش موجودة في اللوحة خالص — فالإعلانات والإعدادات
     والموظفين والطلبات المحتملة مكانت بتتحدّثش أبدًا. بنستخدم route() (راوتر اللوحة).
     وحماية: ممنوع نعيد الرسم وفيه حقل في الفوكس أو المستخدم كتب حاجة لسه محفوظة. */
  busy() {
    if (document.querySelector('.modal-bg')) return true;
    /* ١) المستخدم واقف في حقل دلوقتي → استنى */
    if (LIVE.isField(document.activeElement)) return true;
    /* ٢) فيه حقل اتكتب فيه ومحتواه لسه مختلف عن اللي كان عليه → استنى لحد ما يرجع أو يسيب الشاشة */
    const fields = document.querySelectorAll('#content input, #content textarea, #content select');
    for (let i = 0; i < fields.length; i++) { if (fields[i].__lvDirty) return true; }
    return false;
  },
  isField(el) {
    if (!el) return false;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '') || !!el.isContentEditable;
  },
  refresh(scr) {
    if (this.busy()) { this.pending = scr; this.arm(); return; }
    this.pending = null;
    if (typeof route === 'function') { try { route(); return; } catch (e) { } }
    location.hash = '#/' + scr;
  },
  /* فيه تحديث مستني: بنحاول كل شوية لحد ما الشاشة تبقى فاضية من الكتابة.
     مستحيل نعيد الرسم وفيه حقل في الفوكس أو فيه كتابة مش محفوظة. */
  arm() {
    if (this.armed) return;
    this.armed = true;
    let tries = 0;
    const tick = () => {
      setTimeout(() => {
        if (!this.pending) { this.armed = false; return; }
        if (this.pending !== S.page) { this.pending = null; this.armed = false; return; }
        if (this.busy()) { if (++tries < 240) tick(); else this.armed = false; return; }
        this.armed = false;
        this.refresh(this.pending);
      }, 700);
    };
    tick();
  },
  retryLater() {
    this.retry++;
    const d = Math.min(30000, 900 * Math.pow(2, Math.min(this.retry, 5)));
    setTimeout(() => this.start(), d);
  }
};
/* علامة «الحقل ده اتغيّر» — بتتحط أول ما المستخدم يبدأ يكتب، وبتتشال لو رجّع القيمة زي ما كانت.
   الهدف: التحديث اللحظي ما يمسحش كتابة حد، ويرجع يشتغل أول ما الحقل يتساب ومحتواه زي ما كان. */
try {
  document.addEventListener('focusin', function (e) {
    const t = e.target;
    if (LIVE.isField(t)) { t.__lvStart = t.value; }
  }, true);
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (!LIVE.isField(t)) return;
    if (t.__lvStart === undefined) t.__lvStart = t.value;
    t.__lvDirty = (t.value !== t.__lvStart);
    if (t.__lvDirty && LIVE.pending) LIVE.arm();
  }, true);
  document.addEventListener('focusout', function (e) {
    const t = e.target;
    if (LIVE.isField(t)) { t.__lvDirty = (t.value !== (t.__lvStart === undefined ? t.value : t.__lvStart)); }
  }, true);
} catch (e) { }
try { LIVE.start(); } catch (e) { }
