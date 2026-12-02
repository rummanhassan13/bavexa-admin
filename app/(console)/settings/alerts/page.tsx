import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { Empty, Field, Section } from "@/components/ui";
import { addAlertRule, removeAlertRule } from "../../actions";
import { AdminOnly, SettingsHeader } from "../nav";

export const metadata = { title: "Alerts" };

const EVENTS = [
  ["tool_failure", "A booking, CRM or SMS step fails"],
  ["urgent_lead", "An urgent or emergency lead comes in"],
  ["usage_threshold", "A client reaches 70 / 90 / 100% of minutes"],
  ["new_deal", "A new demo request arrives"],
  ["webhook_failure", "An incoming webhook can’t be processed"],
] as const;

export default async function AlertSettings({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMember();
  const { error } = await searchParams;
  const db = await getDb();
  const rules = await db.select().from(schema.alertRules).orderBy(asc(schema.alertRules.event));
  const admin = me.role === "admin";
  const message = error === "slack" ? "Slack destinations must be an incoming webhook URL (https://hooks.slack.com/…)." : error === "email" ? "Enter a valid email address." : undefined;

  return (
    <>
      <SettingsHeader current="/settings/alerts" error={message} />
      {!admin && <AdminOnly />}
      <Section title="Where alerts go" count={rules.length}>
        {rules.length === 0 ? <Empty>No alerts set up. Failures still show on Today.</Empty> : (
          <table className="table">
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td>{EVENTS.find(([k]) => k === r.event)?.[1] ?? r.event}</td>
                  <td className="capitalize text-muted">{r.channel}</td>
                  <td className="max-w-[280px] truncate text-muted">{r.channel === "slack" ? "Slack webhook ••••" + r.destination.slice(-6) : r.destination}</td>
                  {admin && (
                    <td className="text-right">
                      <form action={removeAlertRule}><input type="hidden" name="id" value={r.id} />
                        <button className="text-[12px] text-muted hover:text-danger" type="submit">Remove</button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      {admin && (
        <Section title="Add an alert">
          <form action={addAlertRule} className="mt-3 grid max-w-3xl gap-3 sm:grid-cols-[1.4fr_110px_1.4fr_auto] sm:items-end">
            <Field label="When">
              <select className="select" name="event">{EVENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </Field>
            <Field label="Send to">
              <select className="select" name="channel"><option value="slack">Slack</option><option value="email">Email</option></select>
            </Field>
            <Field label="Webhook URL or email"><input className="input" name="destination" required /></Field>
            <button className="btn btn-primary" type="submit">Add</button>
          </form>
        </Section>
      )}
    </>
  );
}
