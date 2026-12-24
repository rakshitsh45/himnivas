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

function getCashfreeConfig() {
  const appId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
  const secretKey = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
  const envFlag = (Deno.env.get("CASHFREE_ENV") || "").trim().toLowerCase();
  const isSandbox = envFlag === "sandbox" || appId.startsWith("TEST") || secretKey.includes("_test_");
  return {
    appId,
    secretKey,
    mode: isSandbox ? "sandbox" : "production",
    apiBase: isSandbox ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg",
  };
}

function resolveSafeReturnUrl(rawReturnUrl: unknown, reqOrigin: string): string {
  const fallbackBase = ALLOWED_ORIGINS.has(reqOrigin) ? reqOrigin : "https://himnivas.in";
  let candidate = typeof rawReturnUrl === "string" ? rawReturnUrl.trim() : "";
  if (!candidate) {
    return `${fallbackBase}/?tab=dashboard&cf_order_id={order_id}`;
  }
  // Allow only same allowed origins or localhost
  try {
    const cleaned = candidate.replace(/\{order_id\}/g, "ORDER_PLACEHOLDER");
    const u = new URL(cleaned, fallbackBase);
    const isAllowedOrigin = ALLOWED_ORIGINS.has(u.origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(u.origin);
    if (!isAllowedOrigin) {
      return `${fallbackBase}/?tab=dashboard&cf_order_id={order_id}`;
    }
    const finalUrl = u.toString().replace(/ORDER_PLACEHOLDER/g, "{order_id}");
    return finalUrl.includes("{order_id}")
      ? finalUrl
      : `${finalUrl}${finalUrl.includes("?") ? "&" : "?"}cf_order_id={order_id}`;
  } catch {
    return `${fallbackBase}/?tab=dashboard&cf_order_id={order_id}`;
  }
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

    const cf = getCashfreeConfig();
    if (!cf.appId || !cf.secretKey) {
      return json(req, { ok: false, code: "CASHFREE_NOT_CONFIGURED", error: "Cashfree credentials are not configured on server." }, 500);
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
      return json(req, { ok: false, error: "Order amount must be at least ₹1 (100 paise)." }, 400);
    }

    const orderAmountInr = Number((amountPaise / 100).toFixed(2));
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
    const returnUrl = resolveSafeReturnUrl(body?.returnUrl, req.headers.get("origin") || "");
    const notifyUrl = `${supabaseUrl}/functions/v1/cashfree-webhook`;
    const customerName = String(prepData.ownerName || "Property Owner").replace(/[^\w\s.\-]/g, " ").trim().slice(0, 60) || "Property Owner";
    const customerEmail = String(prepData.ownerEmail || "").trim() || `owner_${phone}@himnivas.in`;

    // 2. Create Cashfree Order via PG API 2025-01-01
    const cfRes = await fetch(`${cf.apiBase}/orders`, {
      method: "POST",
      headers: {
        "x-api-version": "2025-01-01",
        "x-client-id": cf.appId,
        "x-client-secret": cf.secretKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        order_id: receipt,
        order_amount: orderAmountInr,
        order_currency: "INR",
        customer_details: {
          customer_id: `hn_owner_${phone}`,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: phone,
        },
        order_meta: {
          return_url: returnUrl,
          notify_url: notifyUrl,
        },
        order_note: `HimNivas ${String(prepData.planName || planCode)}${couponCode ? ` (${couponCode})` : ""}`.slice(0, 120),
        order_tags: {
          payment_order_id: paymentOrderId,
          plan_code: planCode,
          coupon_code: couponCode || "NONE",
          listing_id: listingId || "",
        },
      }),
    });

    const cfData = await cfRes.json().catch(() => ({})) as Record<string, unknown>;
    if (!cfRes.ok || !cfData.payment_session_id) {
      const reason = String(cfData.message || cfData.error_description || cfData.code || "Cashfree order creation failed");

      // Release reserved coupon slot immediately on failure
      await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: "",
        p_payment_id: "",
        p_reason: reason,
        p_new_status: "failed",
        p_payment_order_id: paymentOrderId,
      });

      return json(req, { ok: false, error: reason }, cfRes.status === 401 ? 401 : 500);
    }

    const gatewayOrderId = String(cfData.order_id || receipt);
    const paymentSessionId = String(cfData.payment_session_id);

    await callRpc("internal_attach_gateway_order", {
      p_payment_order_id: paymentOrderId,
      p_gateway_order_id: gatewayOrderId,
      p_payment_session_id: paymentSessionId,
      p_gateway: "cashfree",
    });

    return json(req, {
      ok: true,
      gateway: "cashfree",
      mode: cf.mode,
      orderId: gatewayOrderId,
      cfOrderId: String(cfData.cf_order_id || ""),
      paymentSessionId,
      paymentOrderId,
      receipt,
      amountPaise,
      amountInr: orderAmountInr,
      currency: "INR",
      planCode,
      planName: String(prepData.planName || planCode),
      couponCode: String(prepData.couponCode || ""),
      originalPricePaise: Number(prepData.originalPricePaise || 0),
      regularPricePaise: Number(prepData.regularPricePaise || 0),
      discountPaise: Number(prepData.discountPaise || 0),
    });
  } catch (err) {
    return json(
      req,
      { ok: false, error: err instanceof Error ? err.message : "Failed to create Cashfree subscription order" },
      500,
    );
  }
});
