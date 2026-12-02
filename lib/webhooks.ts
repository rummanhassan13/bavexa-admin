import "server-only";
import { NextResponse } from "next/server";
import { safeEqual } from "./signature";

export { verifyElevenLabs } from "./signature";

export const MAX_WEBHOOK_BYTES = 2_000_000;

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Reads the raw body with a size cap. Returns null if it is too large. */
export async function readRawBody(request: Request, max = MAX_WEBHOOK_BYTES): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > max) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Shared-secret header check for our own senders (n8n, the marketing site). */
export function verifySharedSecret(request: Request, secret: string | undefined, header = "x-bavexa-webhook-secret") {
  if (!secret || secret.length < 32) return false;
  return safeEqual(request.headers.get(header) ?? "", secret);
}
