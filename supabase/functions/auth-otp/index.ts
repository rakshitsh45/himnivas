import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validateIndianMobile(raw: string): { valid: boolean; clean: string; reason?: string } {
  const clean = (raw || "").replace(/\D/g, "");
  if (!/^[6-9]\d{9}$/.test(clean)) {
    return {
      valid: false,
      clean,
      reason: "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
    };
  }
  if (/(.)\1{4,}/.test(clean)) {
    return { valid: false, clean, reason: "Invalid mobile number (repeated dummy digits detected)." };
  }
  if (/00000$/.test(clean)) {
    return { valid: false, clean, reason: "Invalid mobile number pattern detected." };
  }
  if (new Set(clean.split("")).size < 3) {
    return { valid: false, clean, reason: "Please enter a real active Indian mobile number." };
  }
  const asc = "0123456789";
  const desc = "9876543210";
  for (let i = 0; i <= 3; i++) {
    const sub = clean.slice(i, i + 7);
    if (asc.includes(sub) || desc.includes(sub)) {
      return { valid: false, clean, reason: "Invalid mobile number (sequential dummy pattern detected)." };
    }
  }
  return { valid: true, clean };
}

function getSmsProvider() {
  const fast2sms = Deno.env.get("FAST2SMS_API_KEY")?.trim();
  if (fast2sms) return { type: "fast2sms" as const, key: fast2sms };

  const twoFactor = Deno.env.get("TWOFACTOR_API_KEY")?.trim();
  if (twoFactor) return { type: "twofactor" as const, key: twoFactor };

  const msg91Key = Deno.env.get("MSG91_AUTH_KEY")?.trim();
  const msg91Template = Deno.env.get("MSG91_TEMPLATE_ID")?.trim();
  if (msg91Key && msg91Template) return { type: "msg91" as const, key: msg91Key, templateId: msg91Template };

  const twSid = Deno.env.get("TWILIO_ACCOUNT_SID")?.trim();
  const twToken = Deno.env.get("TWILIO_AUTH_TOKEN")?.trim();
  const twFrom = Deno.env.get("TWILIO_PHONE_NUMBER")?.trim();
  if (twSid && twToken && twFrom) return { type: "twilio" as const, sid: twSid, token: twToken, from: twFrom };

  return null;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function callRpc(fnName: string, args: Record<string, unknown>) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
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
  const text = await res.text();
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error: text };
  }
  return { ok: res.ok, data };
}

async function dispatchSms(provider: NonNullable<ReturnType<typeof getSmsProvider>>, phone: string, otp: string) {
  if (provider.type === "fast2sms") {
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: provider.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "otp",
        variables_values: otp,
        numbers: phone,
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (res.ok && out?.return !== false) {
      return;
    }

    // Fallback to Quick SMS ("q") route if OTP/DLT route requires recharge or verification
    const qRes = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: provider.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "q",
        message: `Your HimNivas login OTP is ${otp}. Valid for 5 minutes.`,
        language: "english",
        flash: 0,
        numbers: phone,
      }),
    });
    const qOut = await qRes.json().catch(() => ({}));
    if (!qRes.ok || qOut?.return === false) {
      const msg = Array.isArray(qOut?.message) ? qOut.message[0] : (qOut?.message || out?.message?.[0]);
      throw new Error(String(msg || "Fast2SMS delivery failed"));
    }
    return;
  }

  if (provider.type === "twofactor") {
    const url = `https://2factor.in/API/V1/${encodeURIComponent(provider.key)}/SMS/+91${phone}/${otp}/HimNivas`;
    const res = await fetch(url);
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out?.Status !== "Success") {
      throw new Error(out?.Details || "2Factor SMS delivery failed");
    }
    return;
  }

  if (provider.type === "msg91") {
    const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(provider.templateId)}&mobile=91${phone}&otp=${otp}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { authkey: provider.key, "Content-Type": "application/json" },
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out?.type === "error") {
      throw new Error(out?.message || "MSG91 SMS delivery failed");
    }
    return;
  }

  if (provider.type === "twilio") {
    const creds = btoa(`${provider.sid}:${provider.token}`);
    const body = new URLSearchParams({
      To: `+91${phone}`,
      From: provider.from,
      Body: `Your HimNivas login OTP is ${otp}. Valid for 5 minutes. Do not share it with anyone.`,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${provider.sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${creds}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || "Twilio SMS delivery failed");
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");
    const provider = getSmsProvider();
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const pepper = serviceKey.slice(0, 24);

    if (action === "status") {
      return json({
        ok: true,
        smsConfigured: Boolean(provider),
        provider: provider ? provider.type : null,
      });
    }

    if (action === "send") {
      const name = String(body?.name || "").trim();
      const phoneCheck = validateIndianMobile(String(body?.phone || ""));
      if (name.length < 2) {
        return json({ ok: false, error: "Please enter your full name (minimum 2 characters)." });
      }
      if (!phoneCheck.valid) {
        return json({ ok: false, code: "INVALID_MOBILE", error: phoneCheck.reason });
      }
      if (!provider) {
        return json({
          ok: false,
          smsConfigured: false,
          code: "SMS_PROVIDER_REQUIRED",
          error: "SMS OTP gateway is not connected yet. Add FAST2SMS_API_KEY, TWOFACTOR_API_KEY, MSG91_AUTH_KEY, or TWILIO credentials in Supabase Edge Function Secrets to enable real SMS OTPs.",
        });
      }

      const otp = generateSixDigitOtp();
      const otpHash = await sha256Hex(`${phoneCheck.clean}:${otp}:${pepper}`);
      const rpc = await callRpc("create_server_otp_challenge", {
        p_name: name,
        p_phone: phoneCheck.clean,
        p_otp_hash: otpHash,
      });

      const rpcData = (rpc.data || {}) as Record<string, unknown>;
      if (!rpc.ok || !rpcData.ok) {
        return json({
          ok: false,
          error: String(rpcData.error || "Could not create OTP challenge."),
          retryAfter: rpcData.retryAfter,
        });
      }

      try {
        await dispatchSms(provider, phoneCheck.clean, otp);
      } catch (smsErr) {
        const msg = smsErr instanceof Error ? smsErr.message : String(smsErr);
        // Temporary founder QA mode ONLY for 8219672400 while Fast2SMS 100 INR API activation is pending
        if (phoneCheck.clean === "8219672400" && /100\s*INR/i.test(msg)) {
          return json({
            ok: true,
            smsConfigured: true,
            mode: "test_preview",
            testOtp: otp,
            maskedPhone: "+91 ******2400",
            expiresInSec: 300,
            cooldownSec: 30,
          });
        }
        throw smsErr;
      }

      return json({
        ok: true,
        smsConfigured: true,
        mode: "sms",
        maskedPhone: `+91 ******${phoneCheck.clean.slice(-4)}`,
        expiresInSec: 300,
        cooldownSec: 30,
      });
    }

    if (action === "verify") {
      const phoneCheck = validateIndianMobile(String(body?.phone || ""));
      const otp = String(body?.otp || "").replace(/\D/g, "");
      if (!phoneCheck.valid) {
        return json({ verified: false, error: phoneCheck.reason });
      }
      if (!/^\d{6}$/.test(otp)) {
        return json({ verified: false, error: "Please enter the valid 6-digit OTP." });
      }

      const otpHash = await sha256Hex(`${phoneCheck.clean}:${otp}:${pepper}`);
      const sessionToken = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
      const rpc = await callRpc("verify_server_otp_challenge", {
        p_phone: phoneCheck.clean,
        p_otp_hash: otpHash,
        p_session_token: sessionToken,
      });

      const rpcData = (rpc.data || {}) as Record<string, unknown>;
      return json(rpcData);
    }

    return json({ ok: false, error: "Unsupported action" }, 400);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Server error" }, 500);
  }
});
