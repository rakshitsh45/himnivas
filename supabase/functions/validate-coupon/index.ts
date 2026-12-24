import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set(["https://himnivas.in", "https://www.himnivas.in"]);

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) || isLocal ? origin : "https://himnivas.in";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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
    const code = String(body?.code || body?.couponCode || "").trim().toUpperCase();
    const planCode = String(body?.planCode || "monthly").trim().toLowerCase();
    const phoneRaw = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();

    // Only apply per-owner redemption check if caller proves ownership via sessionToken
    let verifiedPhone = "";
    if (/^[6-9]\d{9}$/.test(phoneRaw) && sessionToken.length >= 16) {
      const sess = await callRpc("verify_user_session", { p_phone: phoneRaw, p_session_token: sessionToken });
      if (sess.ok && sess.data === true) {
        verifiedPhone = phoneRaw;
      }
    }

    const res = await callRpc("validate_subscription_coupon", {
      p_code: code,
      p_plan_code: planCode,
      p_phone: verifiedPhone,
    });
    const out = (res.data || {}) as Record<string, unknown>;
    return json(req, out, out.valid ? 200 : 400);
  } catch (err) {
    return json(req, { valid: false, error: err instanceof Error ? err.message : "Coupon check failed" }, 500);
  }
});
