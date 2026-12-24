import "jsr:@supabase/functions-js/edge-runtime.d.ts";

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

async function insertWebhookEventIfNew(record: Record<string, unknown>) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${supabaseUrl}/rest/v1/payment_webhook_events`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(record),
  });
  if (res.status === 409) return { inserted: false };
  const rows = await res.json().catch(() => []);
  return { inserted: res.ok, row: Array.isArray(rows) ? rows[0] : rows };
}

async function updateWebhookStatus(eventId: string, status: string, note: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  await fetch(`${supabaseUrl}/rest/v1/payment_webhook_events?event_id=eq.${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      processing_status: status,
      processing_note: note,
      processed_at: new Date().toISOString(),
    }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET")?.trim();
    if (!webhookSecret) {
      return new Response(JSON.stringify({ ok: false, error: "Webhook secret not configured" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }

    const signature = req.headers.get("x-razorpay-signature")?.trim() || "";
    const rawBody = await req.text();
    const expectedSig = await hmacSha256Hex(webhookSecret, rawBody);

    if (!timingSafeEqualHex(expectedSig.toLowerCase(), signature.toLowerCase())) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid webhook signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const event = JSON.parse(rawBody);
    const eventName = String(event?.event || "");
    const paymentEntity = event?.payload?.payment?.entity || {};
    const orderEntity = event?.payload?.order?.entity || {};

    const orderId = String(paymentEntity.order_id || orderEntity.id || "").trim();
    const paymentId = String(paymentEntity.id || "").trim();
    const amountPaise = paymentEntity.amount != null ? Number(paymentEntity.amount) : null;
    const currency = String(paymentEntity.currency || orderEntity.currency || "INR").toUpperCase();
    const eventId = req.headers.get("x-razorpay-event-id")?.trim() || `${eventName}:${paymentId || orderId}:${event?.created_at || ""}`;

    // Idempotent webhook log
    const logRes = await insertWebhookEventIfNew({
      event_id: eventId,
      event_type: eventName,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      signature_verified: true,
      processing_status: "received",
      payload: event,
    });

    if (!logRes.inserted) {
      return new Response(JSON.stringify({ ok: true, duplicate: true, eventId }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    let note = "ignored";
    if ((eventName === "payment.captured" || eventName === "order.paid") && orderId && paymentId) {
      const subRes = await callRpc("internal_finalize_subscription_payment", {
        p_razorpay_order_id: orderId,
        p_razorpay_payment_id: paymentId,
        p_signature: signature,
        p_amount_paise: amountPaise,
        p_currency: currency,
        p_source: "webhook",
        p_raw_payload: paymentEntity,
      });
      const subOut = (subRes.data || {}) as Record<string, unknown>;
      if (subOut.ok) {
        note = "subscription_finalized";
      } else {
        // Fallback for legacy listing_payments orders
        await callRpc("internal_complete_razorpay_payment", {
          p_order_id: orderId,
          p_payment_id: paymentId,
          p_signature: signature,
          p_source: "webhook",
        });
        note = "legacy_or_unmatched";
      }
      await updateWebhookStatus(eventId, "processed", note);
    } else if (eventName === "payment.failed" && orderId) {
      const reason = String(paymentEntity.error_description || paymentEntity.error_reason || "Payment failed");
      await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: orderId,
        p_payment_id: paymentId,
        p_reason: reason,
        p_new_status: "failed",
      });
      await callRpc("internal_fail_razorpay_payment", {
        p_order_id: orderId,
        p_payment_id: paymentId,
        p_reason: reason,
      });
      await updateWebhookStatus(eventId, "processed", "payment_failed_recorded");
    } else {
      await updateWebhookStatus(eventId, "ignored", `Unhandled event: ${eventName}`);
    }

    return new Response(JSON.stringify({ ok: true, event: eventName, eventId }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Webhook error" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }
});
