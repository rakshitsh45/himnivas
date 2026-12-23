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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json(req, { ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "verify");
    const phone = String(body?.phone || "").replace(/\D/g, "");
    const sessionToken = String(body?.sessionToken || "").trim();
    const orderId = String(body?.orderId || body?.razorpay_order_id || "").trim();
    const paymentId = String(body?.paymentId || body?.razorpay_payment_id || "").trim();
    const signature = String(body?.signature || body?.razorpay_signature || "").trim();

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required." }, 401);
    }

    const sessionRes = await callRpc("verify_user_session", {
      p_phone: phone,
      p_session_token: sessionToken,
    });
    if (!sessionRes.ok || sessionRes.data !== true) {
      return json(req, { ok: false, error: "Session expired. Please sign in again." }, 401);
    }

    if (action === "fail") {
      if (orderId) {
        await callRpc("internal_fail_razorpay_payment", {
          p_order_id: orderId,
          p_payment_id: paymentId,
          p_reason: String(body?.reason || "Payment failed in Razorpay Checkout"),
        });
      }
      return json(req, { ok: true });
    }

    if (!orderId || !paymentId || !signature) {
      return json(req, { ok: false, error: "Missing Razorpay order, payment ID, or signature." }, 400);
    }

    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
    if (!keySecret) {
      return json(req, { ok: false, error: "Razorpay server secret is not configured." }, 503);
    }

    const expectedSig = await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`);
    if (!timingSafeEqualHex(expectedSig.toLowerCase(), signature.toLowerCase())) {
      await callRpc("internal_fail_razorpay_payment", {
        p_order_id: orderId,
        p_payment_id: paymentId,
        p_reason: "Invalid Razorpay payment signature",
      });
      return json(req, { ok: false, error: "Payment signature verification failed." }, 400);
    }

    const out = await callRpc("internal_complete_razorpay_payment", {
      p_order_id: orderId,
      p_payment_id: paymentId,
      p_signature: signature,
      p_source: "checkout",
    });

    const outData = (out.data || {}) as Record<string, unknown>;
    if (!out.ok || !outData.ok) {
      return json(req, { ok: false, error: String(outData.error || "Could not finalize verified payment.") }, 400);
    }

    return json(req, outData);
  } catch (err) {
    return json(req, { ok: false, error: err instanceof Error ? err.message : "Verification error" }, 500);
  }
});
