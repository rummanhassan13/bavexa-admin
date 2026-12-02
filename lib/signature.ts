import { createHmac, timingSafeEqual } from "node:crypto";

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * ElevenLabs webhook signature: header `ElevenLabs-Signature: t=<unix>,v0=<hex hmac>`,
 * where the HMAC-SHA256 is over `${t}.${rawBody}` with the webhook secret.
 */
export function verifyElevenLabs(signatureHeader: string | null, rawBody: string, secret: string | undefined, now = Date.now(), toleranceSecs = 30 * 60) {
  if (!secret || !signatureHeader) return false;
  const parts = Object.fromEntries(signatureHeader.split(",").map((p) => {
    const i = p.indexOf("=");
    return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  const t = Number(parts.t);
  const v0 = parts.v0;
  if (!Number.isFinite(t) || !v0) return false;
  if (Math.abs(now / 1000 - t) > toleranceSecs) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return safeEqual(v0, expected);
}
