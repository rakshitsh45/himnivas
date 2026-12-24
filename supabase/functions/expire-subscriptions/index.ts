import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set(["https://himnivas.in", "https://www.himnivas.in"]);

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) || isLocal ? origin : "https://himnivas.in";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

async function callRpc(fnName: string, args: Record<string, unknown>) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  if (req.method !== "POST") return json(req, { ok: false, error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const cronHeader = req.headers.get("x-cron-secret")?.trim() || "";
    const authHeader = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

    let authorized = Boolean(serviceKey && (cronHeader === serviceKey || authHeader === serviceKey));
    if (!authorized) {
      const phone = String(body?.phone || "").replace(/\D/g, "");
      const sessionToken = String(body?.sessionToken || "").trim();
      if (/^[6-9]\d{9}$/.test(phone) && sessionToken.length >= 16) {
        const adm = await callRpc("verify_admin_session", { p_phone: phone, p_session_token: sessionToken });
        authorized = Boolean(adm.ok && adm.data === true);
      }
    }

    if (!authorized) {
      return json(req, { ok: false, error: "Unauthorized." }, 401);
    }

    const res = await callRpc("expire_subscriptions", {});
    return json(req, { ok: res.ok, expiredCount: Number(res.data || 0) });
  } catch (err) {
    return json(req, { ok: false, error: err instanceof Error ? err.message : "Expire check failed" }, 500);
  }
});
