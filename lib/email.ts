import "server-only";

export const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends a plain-text email through Resend's HTTP API. */
export async function sendEmail(msg: { to: string; subject: string; text: string; replyTo?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { ok: false, error: "email is not configured (RESEND_API_KEY, EMAIL_FROM)" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, ...(msg.replyTo ? { reply_to: msg.replyTo } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, error: `Resend returned ${res.status}` };
    return { ok: true };
  } catch {
    return { ok: false, error: "could not reach Resend" };
  }
}
