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
    const phone = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();
    const planCode = String(body?.planCode || "").trim().toLowerCase();
    const couponCode = String(body?.couponCode || "").trim().toUpperCase();
    const listingId = body?.listingId ? String(body.listingId).trim() : null;

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required." }, 401);
    }
    if (!planCode || !couponCode) {
      return json(req, { ok: false, error: "Plan code and coupon code are required." }, 400);
    }

    const prep = await callRpc("internal_create_subscription_order_prep", {
      p_phone: phone,
      p_session_token: sessionToken,
      p_plan_code: planCode,
      p_coupon_code: couponCode,
      p_listing_id: listingId,
      p_order_type: "subscription",
    });

    const data = (prep.data || {}) as Record<string, unknown>;
    if (!prep.ok || !data.ok) {
      return json(req, { ok: false, error: String(data.error || "Could not reserve coupon slot.") }, Number(data.status || 400));
    }

    return json(req, data);
  } catch (err) {
    return json(req, { ok: false, error: err instanceof Error ? err.message : "Coupon reservation failed" }, 500);
  }
});
