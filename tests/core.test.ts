import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyElevenLabs } from "../lib/signature";
import { currentPeriod } from "../lib/format";

const secret = "wsec_test_secret_value";
const sign = (body: string, t: number) => `t=${t},v0=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

test("accepts a valid ElevenLabs signature", () => {
  const now = 1_780_000_000_000;
  const t = now / 1000;
  assert.equal(verifyElevenLabs(sign('{"a":1}', t), '{"a":1}', secret, now), true);
});

test("rejects a tampered body, wrong secret, stale timestamp and missing header", () => {
  const now = 1_780_000_000_000;
  const t = now / 1000;
  assert.equal(verifyElevenLabs(sign('{"a":1}', t), '{"a":2}', secret, now), false);
  assert.equal(verifyElevenLabs(sign('{"a":1}', t), '{"a":1}', "other", now), false);
  assert.equal(verifyElevenLabs(sign('{"a":1}', t - 3600), '{"a":1}', secret, now), false);
  assert.equal(verifyElevenLabs(null, '{"a":1}', secret, now), false);
  assert.equal(verifyElevenLabs(sign('{"a":1}', t), '{"a":1}', undefined, now), false);
});

test("usage period runs from the contract anniversary day", () => {
  const p = currentPeriod("2026-03-15", new Date("2026-12-02T10:00:00Z"));
  assert.equal(p.start.toISOString().slice(0, 10), "2026-11-15");
  assert.equal(p.end.toISOString().slice(0, 10), "2026-12-15");
});

test("anniversary on the 31st clamps to short months", () => {
  const p = currentPeriod("2026-01-31", new Date("2027-02-28T12:00:00Z"));
  assert.equal(p.start.toISOString().slice(0, 10), "2027-02-28");
  assert.equal(p.end.toISOString().slice(0, 10), "2027-03-31");
});

test("period on the anniversary day itself starts that day", () => {
  const p = currentPeriod("2026-05-02", new Date("2026-12-02T00:00:00Z"));
  assert.equal(p.start.toISOString().slice(0, 10), "2026-12-02");
});
