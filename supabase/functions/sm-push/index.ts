// Supabase Edge Function: sm-push. Sends queued notifications (sm_push_outbox) through FCM HTTP v1.
// 2026-12-16: token exchange is done inline exactly as the sm-push-test diagnostic that returned 200,
// and every attempt is recorded (fcm_status / fcm_error); sent_at is written only on a 2xx from FCM.
const RAW = Deno.env.get("FCM_SA") ?? "";
const SA: Record<string, string> = JSON.parse(RAW || "{}");
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

function b64url(b: ArrayBuffer | string) {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ""; bytes.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function patch(id: number, body: Record<string, unknown>) {
  return fetch(`${URL_}/rest/v1/sm_push_outbox?id=eq.${id}`, { method: "PATCH", headers: H, body: JSON.stringify(body) });
}

Deno.serve(async () => {
  try {
    const rows = await (await fetch(`${URL_}/rest/v1/sm_push_outbox?sent_at=is.null&order=id.asc&limit=40`, { headers: H })).json();
    if (!Array.isArray(rows) || !rows.length) return new Response(JSON.stringify({ sent: 0 }));

    // ---- token exchange (verbatim shape of the proven diagnostic) ----
    const pk = String(SA.private_key ?? "");
    const pem = pk.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      iss: SA.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3300,
    };
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64url(JSON.stringify(claims));
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
    const jwt = `${head}.${claim}.${b64url(sig)}`;
    const form = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`;
    const tr = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const traw = await tr.text();
    let tok = "";
    try { tok = (JSON.parse(traw) as Record<string, string>).access_token || ""; } catch (_e) { tok = ""; }
    if (!tok) {
      return new Response(JSON.stringify({ error: "token", status: tr.status, body: traw.slice(0, 300), jwt_len: jwt.length, der_len: der.length }), { status: 500 });
    }

    let sent = 0, dead = 0, failed = 0, retry = 0;
    for (const r of rows) {
      const toks = await (await fetch(`${URL_}/rest/v1/sm_push_tokens?user_id=eq.${r.user_id}&select=token,app`, { headers: H })).json();
      const errs: string[] = [];
      let tried = 0, ok = 0, lastStatus = 0, terminal = true;
      for (const t of Array.isArray(toks) ? toks : []) {
        const want = r.data?.app;
        if (want && want !== t.app) continue;
        tried++;
        const nc = Number(r.data?.count ?? 0) || 0;
        const data: Record<string, string> = { title: String(r.title), body: String(r.body ?? ""), type: String(r.data?.type ?? ""), id: String(r.data?.id ?? ""), msg: String(r.data?.msg ?? ""), count: String(nc) };
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${SA.project_id}/messages:send`, {
          method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
          body: JSON.stringify({ message: {
            token: t.token,
            notification: { title: String(r.title), body: String(r.body ?? "") },
            data,
            android: { priority: "HIGH", ttl: "86400s", notification: { channel_id: "sm_default", icon: "ic_stat_showmasr", color: "#FF6D00", image: "https://showmasr.com/img/notif-icon.png", default_vibrate_timings: true, notification_count: nc } },
          } }),
        });
        lastStatus = res.status;
        if (res.ok) { ok++; sent++; continue; }
        const txt = (await res.text()).slice(0, 400);
        errs.push(res.status + " " + txt);
        if (res.status >= 500) { terminal = false; continue; }
        if (/UNREGISTERED|NOT_FOUND|INVALID_ARGUMENT/.test(txt)) { dead++; await fetch(`${URL_}/rest/v1/sm_push_tokens?token=eq.${encodeURIComponent(t.token)}`, { method: "DELETE", headers: H }); }
      }
      const err = errs.length ? errs.join(" | ").slice(0, 900) : null;
      if (ok > 0) await patch(r.id, { sent_at: new Date().toISOString(), fcm_status: 200, fcm_error: err });
      else if (tried === 0) await patch(r.id, { sent_at: new Date().toISOString(), fcm_status: -1, fcm_error: "NO_TOKEN" });
      else if (terminal) { failed++; await patch(r.id, { sent_at: new Date().toISOString(), fcm_status: lastStatus, fcm_error: err }); }
      else { retry++; await patch(r.id, { fcm_status: lastStatus, fcm_error: err }); }
    }
    return new Response(JSON.stringify({ sent, dead, failed, retry }));
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e).slice(0, 300) }), { status: 500 });
  }
});
