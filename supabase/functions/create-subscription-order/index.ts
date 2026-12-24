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
    const orderType = String(body?.orderType || "subscription").trim().toLowerCase();

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required." }, 401);
    }
    if (!planCode) {
      return json(req, { ok: false, error: "Subscription package selection is required." }, 400);
    }

    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
    const envKeyId = Deno.env.get("RAZORPAY_KEY_ID")?.trim() || "";
    if (!keySecret) {
      return json(req, { ok: false, code: "RAZORPAY_NOT_CONFIGURED", error: "Razorpay server secret missing." }, 500);
    }

    // 1. Atomically reserve coupon (if any) & prepare payment_orders in paise
    const prep = await callRpc("internal_create_subscription_order_prep", {
      p_phone: phone,
      p_session_token: sessionToken,
      p_plan_code: planCode,
      p_coupon_code: couponCode,
      p_listing_id: listingId,
      p_order_type: orderType,
    });

    const prepData = (prep.data || {}) as Record<string, unknown>;
    if (!prep.ok || !prepData.ok) {
      return json(
        req,
        { ok: false, error: String(prepData.error || "Could not prepare subscription order.") },
        Number(prepData.status || 400),
      );
    }

    const amountPaise = Number(prepData.amountPaise || 0);
    const paymentOrderId = String(prepData.paymentOrderId || "");
    const receipt = String(prepData.receipt || "");

    if (amountPaise < 100) {
      await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: "",
        p_payment_id: "",
        p_reason: "Invalid order amount below 100 paise",
        p_new_status: "failed",
        p_payment_order_id: paymentOrderId,
      });
      return json(req, { ok: false, error: "Order amount must be at least 100 paise (₹1)." }, 400);
    }

    // Resolve public Key ID from env or platform_settings
    let keyId = envKeyId;
    if (!keyId) {
      const cat = await callRpc("get_public_pricing_catalog", { p_phone: "", p_session_token: "" });
      keyId = String((cat.data as Record<string, unknown>)?.razorpayKeyId || "").trim();
    }
    if (!keyId) {
      await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: "",
        p_payment_id: "",
        p_reason: "Razorpay Key ID missing",
        p_new_status: "failed",
        p_payment_order_id: paymentOrderId,
      });
      return json(req, { ok: false, error: "Razorpay Key ID is not configured." }, 500);
    }

    // 2. Create order at Razorpay Orders API
    const authHeader = `Basic ${btoa(`${keyId}:${keySecret}`)}`;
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
          payment_order_id: paymentOrderId,
          plan_code: planCode,
          coupon_code: couponCode || "NONE",
          owner_phone: phone,
          listing_id: listingId || "",
        },
      }),
    });

    const rzpData = await rzpRes.json().catch(() => ({})) as Record<string, unknown>;
    if (!rzpRes.ok || !rzpData.id) {
      const errObj = (rzpData.error || {}) as Record<string, unknown>;
      const reason = String(errObj.description || errObj.reason || "Razorpay order creation failed");

      // Release reserved coupon slot immediately on failure
      await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: "",
        p_payment_id: "",
        p_reason: reason,
        p_new_status: "failed",
        p_payment_order_id: paymentOrderId,
      });

      return json(req, { ok: false, error: reason }, rzpRes.status === 401 ? 401 : 500);
    }

    const rzpOrderId = String(rzpData.id);
    await callRpc("internal_attach_razorpay_order_id", {
      p_payment_order_id: paymentOrderId,
      p_razorpay_order_id: rzpOrderId,
    });

    return json(req, {
      ok: true,
      keyId,
      orderId: rzpOrderId,
      paymentOrderId,
      receipt,
      amountPaise,
      amountInr: amountPaise / 100,
      currency: "INR",
      planCode,
      planName: String(prepData.planName || planCode),
      couponCode: String(prepData.couponCode || ""),
      originalPricePaise: Number(prepData.originalPricePaise || 0),
      regularPricePaise: Number(prepData.regularPricePaise || 0),
      discountPaise: Number(prepData.discountPaise || 0),
      prefill: {
        name: String(prepData.ownerName || "Property Owner"),
        contact: phone,
        email: String(prepData.ownerEmail || ""),
      },
    });
  } catch (err) {
    return json(
      req,
      { ok: false, error: err instanceof Error ? err.message : "Failed to create Razorpay subscription order" },
      500,
    );
  }
});
