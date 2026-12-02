import { getDb } from "@/lib/db";
import { handleEvent } from "@/lib/events";
import { ingestElevenLabs, type ElevenLabsPostCall } from "@/lib/ingest";
import { json, readRawBody, verifyElevenLabs } from "@/lib/webhooks";

/** ElevenLabs post-call webhook (workspace setting → Webhooks → Post-call, transcription). */
export async function POST(request: Request) {
  const raw = await readRawBody(request);
  if (raw === null) return json({ error: "too large" }, 413);
  if (!verifyElevenLabs(request.headers.get("elevenlabs-signature"), raw, process.env.ELEVENLABS_WEBHOOK_SECRET)) {
    return json({ error: "invalid signature" }, 401);
  }
  let payload: ElevenLabsPostCall;
  try {
    payload = JSON.parse(raw);
    if (!payload?.data?.conversation_id || !payload.data.agent_id) throw new Error();
  } catch {
    return json({ error: "invalid payload" }, 400);
  }
  const db = await getDb();
  const result = await handleEvent(db, "elevenlabs", `${payload.type}:${payload.data.conversation_id}`, payload, () => ingestElevenLabs(db, payload));
  return json({ ok: true, ...result });
}
