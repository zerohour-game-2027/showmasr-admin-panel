/* sm-upload — رفع صور اللوحة على مستودع الموقع (GitHub Pages) مش مخزن سوبابيز.
   المدخل: { path: "products/<id>/<file>.jpg" | "org/categories/<seg>/<file>.jpg", base64 }
   المخرج: { ok, url: "https://showmasr.com/img/<path>" }
   الأسرار المطلوبة: GH_TOKEN (كتابة على المستودع)، واختياري GH_REPO / GH_BRANCH. */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const REPO = Deno.env.get('GH_REPO') || 'zerohour-game-2027/showmasr-site';
const BRANCH = Deno.env.get('GH_BRANCH') || 'main';
const TOKEN = Deno.env.get('GH_TOKEN') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || '';

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    if (!TOKEN) return json({ error: 'not_configured' }, 500);
    const auth = req.headers.get('Authorization') || '';
    if (!/^Bearer\s+/i.test(auth)) return json({ error: 'unauthorized' }, 401);

    /* لازم يكون موظف مسجّل — مش أي حد معاه المفتاح العام */
    const sb = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } } });
    const { data: u, error: ue } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
    if (ue || !u || !u.user) return json({ error: 'unauthorized' }, 401);
    const { data: prof } = await sb.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
    const role = String((prof && prof.role) || 'customer');
    if (role === 'customer') return json({ error: 'forbidden' }, 403);

    const body = await req.json().catch(() => ({} as any));
    const path = String(body.path || '').replace(/^\/+|\/+$/g, '');
    const b64 = String(body.base64 || '').replace(/^data:[^,]*,/, '');
    if (!path || !/^[A-Za-z0-9._\-]+(\/[A-Za-z0-9._\-]+)*$/.test(path) || path.indexOf('..') >= 0) return json({ error: 'bad_path' }, 400);
    if (!b64) return json({ error: 'empty' }, 400);
    if (b64.length > 7_000_000) return json({ error: 'too_large' }, 413);

    const filePath = 'img/' + path;
    const gh = { Authorization: 'Bearer ' + TOKEN, 'User-Agent': 'showmasr-panel', Accept: 'application/vnd.github+json' };
    let sha: string | undefined;
    const head = await fetch(`https://api.github.com/repos/${REPO}/contents/${filePath}?ref=${BRANCH}`, { headers: gh });
    if (head.ok) { const j: any = await head.json().catch(() => null); sha = j && j.sha; }

    const put = await fetch(`https://api.github.com/repos/${REPO}/contents/${filePath}`, {
      method: 'PUT',
      headers: { ...gh, 'content-type': 'application/json' },
      body: JSON.stringify({ message: `panel: image ${path}`, content: b64, branch: BRANCH, ...(sha ? { sha } : {}) })
    });
    const pj: any = await put.json().catch(() => ({}));
    if (!put.ok) return json({ error: 'github', status: put.status, detail: String((pj && pj.message) || '').slice(0, 200) }, 502);
    return json({ ok: true, url: `https://showmasr.com/img/${path}`, commit: (pj && pj.commit && pj.commit.sha) || null });
  } catch (e: any) {
    return json({ error: 'failed', detail: String((e && e.message) || e).slice(0, 200) }, 500);
  }
});
