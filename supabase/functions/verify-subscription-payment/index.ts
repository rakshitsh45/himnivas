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
    apiBase: isSandbox ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg",
  };
}

async function fetchCashfreeOrderAndPayments(cf: ReturnType<typeof getCashfreeConfig>, orderId: string) {
  const headers = {
    "x-api-version": "2025-01-01",
    "x-client-id": cf.appId,
    "x-client-secret": cf.secretKey,
    Accept: "application/json",
  };

  const [orderRes, payRes] = await Promise.all([
    fetch(`${cf.apiBase}/orders/${encodeURIComponent(orderId)}`, { headers }),
    fetch(`${cf.apiBase}/orders/${encodeURIComponent(orderId)}/payments`, { headers }),
  ]);

  const orderData = await orderRes.json().catch(() => ({})) as Record<string, unknown>;
  const payListRaw = await payRes.json().catch(() => []);
  const payments = Array.isArray(payListRaw) ? (payListRaw as Record<string, unknown>[]) : [];
  return { orderRes, orderData, payRes, payments };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  if (req.method !== "POST") return json(req, { ok: false, error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "verify").trim().toLowerCase();
    const phone = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();
    const orderId = String(body?.orderId || body?.cashfreeOrderId || body?.razorpayOrderId || "").trim();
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

    if (!orderId && !paymentOrderId) {
      return json(req, { ok: false, error: "Order reference required." }, 400);
    }

    const cf = getCashfreeConfig();
    if (!cf.appId || !cf.secretKey) {
      return json(req, { ok: false, error: "Cashfree server credentials not configured." }, 500);
    }

    // Even if user clicked cancel/dismiss after paying (e.g. QR scan right before closing modal),
    // always check Cashfree live order status when an orderId is available before cancelling!
    let liveOrderData: Record<string, unknown> | null = null;
    let livePayments: Record<string, unknown>[] = [];

    if (orderId) {
      const cfState = await fetchCashfreeOrderAndPayments(cf, orderId);
      if (cfState.orderRes.ok && cfState.orderData.order_id) {
        liveOrderData = cfState.orderData;
        livePayments = cfState.payments;
      }
    }

    const liveStatus = String(liveOrderData?.order_status || "").toUpperCase();

    if ((action === "fail" || action === "cancel") && liveStatus !== "PAID") {
      const failedAttempt = livePayments.find((p) => {
        const st = String(p.payment_status || "").toUpperCase();
        return st === "FAILED" || st === "USER_DROPPED" || st === "CANCELLED";
      });
      const cfPaymentId = String(failedAttempt?.cf_payment_id || body?.paymentId || "");
      const failMsg = String(
        reason || failedAttempt?.payment_message || (action === "cancel" ? "Checkout cancelled by owner" : "Payment failed"),
      );

      const failRes = await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: orderId,
        p_payment_id: cfPaymentId,
        p_reason: failMsg,
        p_new_status: action === "cancel" ? "cancelled" : "failed",
        p_payment_order_id: paymentOrderId,
      });
      return json(req, {
        ok: true,
        released: Boolean((failRes.data as Record<string, unknown>)?.releasedReservation),
      });
    }

    if (!orderId || !liveOrderData) {
      return json(req, { ok: false, error: "Unable to locate Cashfree order details for verification." }, 400);
    }

    if (liveStatus !== "PAID") {
      const failedAttempt = livePayments.find((p) => {
        const st = String(p.payment_status || "").toUpperCase();
        return st === "FAILED" || st === "USER_DROPPED" || st === "CANCELLED";
      });

      if (failedAttempt || liveStatus === "EXPIRED" || liveStatus === "TERMINATED") {
        const failReason = String(
          failedAttempt?.payment_message ||
          (liveStatus === "EXPIRED" ? "Cashfree order expired before completion." : `Payment status: ${liveStatus}`),
        );
        await callRpc("internal_fail_subscription_payment", {
          p_razorpay_order_id: orderId,
          p_payment_id: String(failedAttempt?.cf_payment_id || ""),
          p_reason: failReason,
          p_new_status: liveStatus === "EXPIRED" ? "expired" : "failed",
          p_payment_order_id: paymentOrderId,
        });
        return json(req, { ok: false, paymentStatus: liveStatus, error: failReason }, 400);
      }

      return json(req, {
        ok: false,
        pending: true,
        paymentStatus: liveStatus || "ACTIVE",
        error: "Payment not completed yet. Finish paying or reopen checkout.",
      }, 409);
    }

    const successPay = livePayments.find((p) => String(p.payment_status || "").toUpperCase() === "SUCCESS") || livePayments[0] || {};
    const paymentId = String(successPay.cf_payment_id || liveOrderData.cf_order_id || orderId);
    const amountInr = Number(successPay.payment_amount ?? liveOrderData.order_amount ?? 0);
    const verifiedAmountPaise = Math.round(amountInr * 100);
    const verifiedCurrency = String(successPay.payment_currency || liveOrderData.order_currency || "INR").toUpperCase();

    const fin = await callRpc("internal_finalize_subscription_payment", {
      p_razorpay_order_id: orderId,
      p_razorpay_payment_id: paymentId,
      p_signature: "cashfree_pg_api_verified",
      p_amount_paise: verifiedAmountPaise,
      p_currency: verifiedCurrency,
      p_source: "checkout",
      p_raw_payload: {
        gateway: "cashfree",
        order: liveOrderData,
        payment: successPay,
      },
    });

    const finData = (fin.data || {}) as Record<string, unknown>;
    if (!fin.ok || !finData.ok) {
      return json(
        req,
        { ok: false, error: String(finData.error || "Could not finalize subscription payment.") },
        Number(finData.status || 400),
      );
    }

    return json(req, {
      ...finData,
      paymentId,
      orderId,
      amountPaise: verifiedAmountPaise,
    });
  } catch (err) {
    return json(
      req,
      { ok: false, error: err instanceof Error ? err.message : "Cashfree payment verification failed." },
      500,
    );
  }
});
