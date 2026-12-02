import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { Field, Section } from "@/components/ui";
import { updateTemplate } from "../../actions";
import { AdminOnly, SettingsHeader } from "../nav";

export const metadata = { title: "Email templates" };

export default async function TemplateSettings() {
  const me = await requireMember();
  const db = await getDb();
  const templates = await db.select().from(schema.emailTemplates).orderBy(asc(schema.emailTemplates.name));
  const admin = me.role === "admin";

  return (
    <>
      <SettingsHeader current="/settings/templates" />
      {!admin && <AdminOnly />}
      <p className="mb-6 text-[13px] text-muted">
        Placeholders: <code className="num">{"{{first_name}}"}</code>, <code className="num">{"{{company}}"}</code>, <code className="num">{"{{sender_name}}"}</code> fill in automatically. Others must be replaced before sending.
      </p>
      {templates.map((t) => (
        <Section key={t.id} title={t.name}>
          <form action={updateTemplate} className="mt-3 max-w-3xl space-y-3">
            <input type="hidden" name="id" value={t.id} />
            <Field label="Subject"><input className="input" name="subject" defaultValue={t.subject} disabled={!admin} required /></Field>
            <Field label="Message"><textarea className="textarea min-h-[150px]" name="body" defaultValue={t.body} disabled={!admin} required /></Field>
            {admin && <button className="btn" type="submit">Save template</button>}
          </form>
        </Section>
      ))}
    </>
  );
}
