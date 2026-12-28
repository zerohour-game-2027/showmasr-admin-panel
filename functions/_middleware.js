// 2026-12-28: ملفات المصدر (sql/ و supabase/) تتفضل في الريبو لكن ماتتقدمش من الدومين.
// الـmiddleware بيشتغل قبل الملفات الثابتة، عشان كده هو اللي بيمنعها.
const BLOCKED = /^\/(sql|supabase)(\/|$)/i;
export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  if (BLOCKED.test(path)) {
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  return context.next();
}
