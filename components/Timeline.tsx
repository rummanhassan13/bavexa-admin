import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { timeline } from "@/lib/activity";
import { emailConfigured } from "@/lib/email";
import { dateTime } from "@/lib/format";
import { addNote, sendTemplateEmail } from "@/app/(console)/actions";
import { EmailComposer } from "./EmailComposer";
import { Empty, Section } from "./ui";

const KIND_LABEL: Record<string, string> = { email: "Email", sms: "SMS", note: "Note", status_change: "Status", system: "System" };

export async function Timeline({ subjectType, subjectId, clientId, path, email, vars }: {
  subjectType: "deal" | "client" | "lead"; subjectId: string; clientId?: string | null; path: string;
  email?: string | null; vars?: Record<string, string>;
}) {
  const db = await getDb();
  const [items, templates] = await Promise.all([
    timeline(db, subjectType, subjectId),
    email ? db.select().from(schema.emailTemplates).orderBy(asc(schema.emailTemplates.name)) : Promise.resolve([]),
  ]);
  const hidden = (
    <>
      <input type="hidden" name="subjectType" value={subjectType} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="clientId" value={clientId ?? ""} />
      <input type="hidden" name="path" value={path} />
    </>
  );

  return (
    <Section
      title="Timeline"
      count={items.length}
      action={email ? <EmailComposer to={email} templates={templates.map((t) => ({ id: t.id, name: t.name, subject: t.subject, body: t.body }))} vars={vars ?? {}} configured={emailConfigured} action={sendTemplateEmail} hidden={hidden} /> : undefined}
    >
      <form action={addNote} className="no-print mt-3 mb-4">
        {hidden}
        <label htmlFor={`note-${subjectId}`} className="sr-only">Add a note</label>
        <textarea id={`note-${subjectId}`} className="textarea min-h-[64px]" name="body" placeholder="Add a note…" required />
        <div className="mt-2 flex justify-end">
          <button className="btn btn-sm" type="submit">Add note</button>
        </div>
      </form>
      {items.length === 0 ? <Empty>Nothing yet.</Empty> : (
        <ol className="space-y-0">
          {items.map((a) => (
            <li key={a.id} className="grid grid-cols-[72px_1fr] gap-3 border-t border-line-soft py-2.5 text-[13.5px] first:border-t-0">
              <span className="pt-px text-[12px] text-muted">{KIND_LABEL[a.kind]}</span>
              <div className="min-w-0">
                <p className="whitespace-pre-wrap break-words">{a.body}</p>
                <p className="num mt-0.5 text-[12px] text-muted">{dateTime(a.createdAt)}{a.actor ? ` · ${a.actor}` : ""}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
