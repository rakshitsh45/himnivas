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

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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
    const action = String(body?.action || "verify").trim().toLowerCase();
    const phone = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();
    const razorpayOrderId = String(body?.razorpayOrderId || body?.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body?.razorpayPaymentId || body?.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body?.razorpaySignature || body?.razorpay_signature || "").trim();
    const paymentOrderId = body?.paymentOrderId ? String(body.paymentOrderId).trim() : null;
    const reason = String(body?.reason || "").trim();

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required." }, 401);
    }

    const sessRes = await callRpc("verify_user_session", {
      p_phone: phone,
      p_session_token: sessionToken,
    });
    if (!sessRes.ok || sessRes.data !== true) {
      return json(req, { ok: false, error: "Your login session has expired. Please sign in again." }, 401);
    }

    if (action === "fail" || action === "cancel") {
      if (!razorpayOrderId && !paymentOrderId) {
        return json(req, { ok: false, error: "Order reference required." }, 400);
      }
      const failRes = await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: razorpayOrderId,
        p_payment_id: razorpayPaymentId,
        p_reason: reason || (action === "cancel" ? "Checkout cancelled by owner" : "Payment failed"),
        p_new_status: action === "cancel" ? "cancelled" : "failed",
        p_payment_order_id: paymentOrderId,
      });
      return json(req, { ok: true, released: Boolean((failRes.data as Record<string, unknown>)?.releasedReservation) });
    }

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return json(req, { ok: false, error: "Missing Razorpay verification fields (order_id, payment_id, signature)." }, 400);
    }

    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
    if (!keySecret) {
      return json(req, { ok: false, error: "Razorpay server secret not configured." }, 500);
    }

    // 1. Constant-time HMAC-SHA256 verification
    const expectedSig = await hmacSha256Hex(keySecret, `${razorpayOrderId}|${razorpayPaymentId}`);
    if (!timingSafeEqualHex(expectedSig.toLowerCase(), razorpaySignature.toLowerCase())) {
      return json(req, { ok: false, error: "Invalid payment signature. Verification rejected." }, 400);
    }

    // 2. Verify live payment status, order_id, amount & currency directly from Razorpay API
    let keyId = Deno.env.get("RAZORPAY_KEY_ID")?.trim() || "";
    if (!keyId) {
      const cat = await callRpc("get_public_pricing_catalog", { p_phone: "", p_session_token: "" });
      keyId = String((cat.data as Record<string, unknown>)?.razorpayKeyId || "").trim();
    }

    let verifiedAmountPaise: number | null = null;
    let verifiedCurrency = "INR";
    let rawPaymentPayload: Record<string, unknown> = {};

    if (keyId) {
      const rzpPayRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
      });
      if (!rzpPayRes.ok) {
        return json(req, { ok: false, error: "Unable to verify payment status with Razorpay gateway." }, 400);
      }
      const rzpPay = await rzpPayRes.json().catch(() => ({})) as Record<string, unknown>;
      const payStatus = String(rzpPay.status || "").toLowerCase();
      if (String(rzpPay.order_id || "") !== razorpayOrderId) {
        return json(req, { ok: false, error: "Payment does not belong to this order." }, 400);
      }
      if (payStatus !== "captured" && payStatus !== "authorized") {
        await callRpc("internal_fail_subscription_payment", {
          p_razorpay_order_id: razorpayOrderId,
          p_payment_id: razorpayPaymentId,
          p_reason: `Gateway status is ${payStatus || "incomplete"}`,
          p_new_status: "failed",
          p_payment_order_id: paymentOrderId,
        });
        return json(req, { ok: false, error: `Payment not completed (status: ${payStatus}).` }, 400);
      }
      verifiedAmountPaise = Number(rzpPay.amount);
      verifiedCurrency = String(rzpPay.currency || "INR").toUpperCase();
      rawPaymentPayload = rzpPay;
    }

    // 3. Finalize subscription, payment_transactions, and HIM25 redemption atomically
    const fin = await callRpc("internal_finalize_subscription_payment", {
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId,
      p_signature: razorpaySignature,
      p_amount_paise: verifiedAmountPaise,
      p_currency: verifiedCurrency,
      p_source: "checkout",
      p_raw_payload: rawPaymentPayload,
    });

    const finData = (fin.data || {}) as Record<string, unknown>;
    if (!fin.ok || !finData.ok) {
      return json(
        req,
        { ok: false, error: String(finData.error || "Could not finalize subscription payment.") },
        Number(finData.status || 400),
      );
    }

    return json(req, finData);
  } catch (err) {
    return json(
      req,
      { ok: false, error: err instanceof Error ? err.message : "Payment verification failed." },
      500,
    );
  }
});
