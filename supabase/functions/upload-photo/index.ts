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

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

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
    const listingId = String(body?.listingId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const dataUrl = String(body?.dataUrl || "");

    if (!/^[6-9]\d{9}$/.test(phone) || sessionToken.length < 16) {
      return json(req, { ok: false, error: "Verified mobile login session required to upload photos." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const sessionRes = await fetch(`${supabaseUrl}/rest/v1/rpc/verify_user_session`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_phone: phone, p_session_token: sessionToken }),
    });
    const sessionValid = await sessionRes.json().catch(() => false);
    if (!sessionRes.ok || sessionValid !== true) {
      return json(req, { ok: false, error: "Session expired or invalid. Please sign in again." }, 401);
    }

    const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      return json(req, { ok: false, error: "Only JPG, PNG, or WebP images are supported." }, 400);
    }

    const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    const ext = MIME_TO_EXT[mime];
    if (!ext) {
      return json(req, { ok: false, error: "Unsupported image format." }, 400);
    }

    const binStr = atob(match[2]);
    if (binStr.length === 0 || binStr.length > MAX_IMAGE_BYTES) {
      return json(req, { ok: false, error: "Image must be under 3 MB after optimization." }, 400);
    }

    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    const safePrefix = listingId || `owner-${phone}`;
    const objectPath = `${phone}/${safePrefix}-${crypto.randomUUID()}.${ext}`;
    const bucket = "room-photos";

    const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": mime,
        "x-upsert": "false",
      },
      body: bytes,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => "Upload failed");
      return json(req, { ok: false, error: errText }, 500);
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
    return json(req, { ok: true, url: publicUrl });
  } catch (err) {
    return json(req, { ok: false, error: err instanceof Error ? err.message : "Upload error" }, 500);
  }
});
