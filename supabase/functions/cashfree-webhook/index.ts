import "jsr:@supabase/functions-js/edge-runtime.d.ts";

async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  let binary = "";
  for (const byte of new Uint8Array(sig)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function timingSafeEqualStr(a: string, b: string): boolean {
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

async function recordWebhookEvent(record: Record<string, unknown>) {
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
  if (res.ok) return { needsProcessing: true };
  if (res.status !== 409) throw new Error(`Could not record webhook event (${res.status})`);

  // Seen before. Skip it only if that attempt finished, otherwise process it again.
  const prevRes = await fetch(
    `${supabaseUrl}/rest/v1/payment_webhook_events?select=processing_status&event_id=eq.${encodeURIComponent(String(record.event_id))}`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } },
  );
  if (!prevRes.ok) throw new Error(`Could not read earlier webhook event (${prevRes.status})`);
  const rows = await prevRes.json();
  const previous = Array.isArray(rows) ? String(rows[0]?.processing_status || "") : "";
  return { needsProcessing: previous !== "processed" && previous !== "ignored" };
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
    const signingSecret = (Deno.env.get("CASHFREE_WEBHOOK_SECRET") || Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    if (!signingSecret) {
      return new Response(JSON.stringify({ ok: false, error: "Cashfree webhook secret not configured" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }

    const signature = req.headers.get("x-webhook-signature")?.trim() || "";
    const timestamp = req.headers.get("x-webhook-timestamp")?.trim() || "";
    const rawBody = await req.text();

    if (!signature || !timestamp) {
      return new Response(JSON.stringify({ ok: false, error: "Missing Cashfree webhook signature headers" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Reject obvious replays older than 15 minutes
    const tsNum = Number(timestamp);
    if (Number.isFinite(tsNum) && tsNum > 0) {
      const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
      if (Math.abs(Date.now() - tsMs) > 15 * 60 * 1000) {
        return new Response(JSON.stringify({ ok: false, error: "Stale webhook timestamp" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    const expectedSig = await hmacSha256Base64(signingSecret, `${timestamp}${rawBody}`);
    if (!timingSafeEqualStr(expectedSig, signature)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid Cashfree webhook signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const event = JSON.parse(rawBody) as Record<string, unknown>;
    const eventType = String(event?.type || "").toUpperCase();
    const data = (event?.data || {}) as Record<string, unknown>;
    const orderEntity = (data.order || {}) as Record<string, unknown>;
    const paymentEntity = (data.payment || {}) as Record<string, unknown>;
    const errorDetails = (data.error_details || {}) as Record<string, unknown>;

    const orderId = String(orderEntity.order_id || "").trim();
    const paymentId = String(paymentEntity.cf_payment_id || "").trim();
    const amountInr = Number(paymentEntity.payment_amount ?? orderEntity.order_amount ?? 0);
    const amountPaise = Number.isFinite(amountInr) && amountInr > 0 ? Math.round(amountInr * 100) : null;
    const currency = String(paymentEntity.payment_currency || orderEntity.order_currency || "INR").toUpperCase();
    const eventId = `cf:${eventType}:${paymentId || orderId}:${String(event?.event_time || timestamp)}`;

    const logRes = await recordWebhookEvent({
      event_id: eventId,
      event_type: eventType,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      signature_verified: true,
      processing_status: "received",
      payload: event,
    });

    if (!logRes.needsProcessing) {
      return new Response(JSON.stringify({ ok: true, duplicate: true, eventId }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    let note = "ignored";
    if (eventType === "PAYMENT_SUCCESS_WEBHOOK" && orderId && paymentId) {
      const subRes = await callRpc("internal_finalize_subscription_payment", {
        p_razorpay_order_id: orderId,
        p_razorpay_payment_id: paymentId,
        p_signature: signature,
        p_amount_paise: amountPaise,
        p_currency: currency,
        p_source: "webhook",
        p_raw_payload: event,
      });
      if (!subRes.ok) {
        // A database error, not a decision. Answer 500 so that Cashfree sends the event again.
        await updateWebhookStatus(eventId, "failed", "finalize_request_failed");
        throw new Error("Could not finalize subscription payment");
      }
      const subOut = (subRes.data || {}) as Record<string, unknown>;
      note = subOut.ok ? "subscription_finalized" : String(subOut.error || "unmatched_order");
      await updateWebhookStatus(eventId, subOut.ok ? "processed" : "failed", note);
    } else if ((eventType === "PAYMENT_FAILED_WEBHOOK" || eventType === "PAYMENT_USER_DROPPED_WEBHOOK") && orderId) {
      const reason = String(
        errorDetails.error_description || paymentEntity.payment_message || (eventType === "PAYMENT_USER_DROPPED_WEBHOOK" ? "Customer dropped payment" : "Payment failed"),
      );
      const failRes = await callRpc("internal_fail_subscription_payment", {
        p_razorpay_order_id: orderId,
        p_payment_id: paymentId,
        p_reason: reason,
        p_new_status: eventType === "PAYMENT_USER_DROPPED_WEBHOOK" ? "cancelled" : "failed",
      });
      if (!failRes.ok) {
        await updateWebhookStatus(eventId, "failed", "failure_record_request_failed");
        throw new Error("Could not record failed payment");
      }
      await updateWebhookStatus(eventId, "processed", "payment_failed_recorded");
    } else {
      await updateWebhookStatus(eventId, "ignored", `Unhandled event: ${eventType}`);
    }

    return new Response(JSON.stringify({ ok: true, eventType, eventId }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Webhook error" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
