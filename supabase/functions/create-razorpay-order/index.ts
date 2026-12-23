import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set([
  "https://himnivas.in",
  "https://www.himnivas.in",
]);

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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json(req, { ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const phone = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();
    const listingId = String(body?.listingId || "").trim();
    const mode = body?.mode === "renew" ? "renew" : "create";

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required." }, 401);
    }
    if (!listingId) {
      return json(req, { ok: false, error: "Listing ID is required." }, 400);
    }

    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
    if (!keySecret) {
      return json(req, {
        ok: false,
        code: "RAZORPAY_NOT_CONFIGURED",
        error: "Razorpay server secret is not configured yet. Please pay via UPI or apply launch coupon HIMFREE25.",
      }, 500);
    }

    const prep = await callRpc("internal_prepare_razorpay_order", {
      p_phone: phone,
      p_session_token: sessionToken,
      p_listing_id: listingId,
      p_mode: mode,
    });

    const prepData = (prep.data || {}) as Record<string, unknown>;
    if (!prep.ok || !prepData.ok) {
      const errMsg = String(prepData.error || "Could not prepare payment order.");
      const isAuthErr = /session|own/i.test(errMsg);
      return json(req, {
        ok: false,
        code: prepData.code || "ORDER_PREP_FAILED",
        error: errMsg,
      }, isAuthErr ? 401 : 400);
    }

    const keyId = String(prepData.keyId || Deno.env.get("RAZORPAY_KEY_ID") || "").trim();
    if (!keyId) {
      return json(req, {
        ok: false,
        code: "RAZORPAY_NOT_CONFIGURED",
        error: "Razorpay Key ID is not configured.",
      }, 500);
    }
    const amountInr = Number(prepData.amountInr || 0);
    const amountPaise = Math.round(amountInr * 100);
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      return json(req, {
        ok: false,
        error: "Payment amount must be at least 100 paise (₹1).",
      }, 400);
    }
    const planType = String(prepData.planType || "initial_99");
    const propertyCode = String(prepData.propertyCode || "");
    const listingTitle = String(prepData.listingTitle || "HimNivas Property");

    const receipt = `${mode === "renew" ? "ren" : "pub"}_${listingId}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    const authHeader = "Basic " + btoa(`${keyId}:${keySecret}`);

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: {
          listing_id: listingId,
          property_code: propertyCode,
          owner_phone: phone,
          plan_type: planType,
        },
      }),
    });

    const rzpOrder = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !rzpOrder?.id) {
      return json(req, {
        ok: false,
        error: rzpOrder?.error?.description || "Could not create Razorpay order. Please try UPI.",
      }, rzpRes.status === 401 ? 401 : 500);
    }

    const rec = await callRpc("internal_record_razorpay_order", {
      p_listing_id: listingId,
      p_owner_phone: phone,
      p_plan_type: planType,
      p_amount_inr: amountInr,
      p_order_id: String(rzpOrder.id),
      p_property_code: propertyCode,
      p_listing_title: listingTitle,
    });

    const recData = (rec.data || {}) as Record<string, unknown>;
    if (!rec.ok || !recData.ok) {
      return json(req, { ok: false, error: "Could not record Razorpay order." }, 500);
    }

    return json(req, {
      ok: true,
      orderId: String(rzpOrder.id),
      order_id: String(rzpOrder.id),
      keyId,
      amountInr,
      amountPaise,
      amount: amountPaise,
      currency: "INR",
      planType,
      listingTitle,
      ownerName: String(prepData.ownerName || ""),
      ownerEmail: String(prepData.ownerEmail || ""),
    });
  } catch (err) {
    return json(req, { ok: false, error: err instanceof Error ? err.message : "Server error" }, 500);
  }
});
