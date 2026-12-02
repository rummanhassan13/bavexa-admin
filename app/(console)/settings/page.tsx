import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { supabaseConfigured } from "@/lib/supabase";
import { shortDate } from "@/lib/format";
import { Field, Section, Status } from "@/components/ui";
import { inviteMember, updateMember } from "../actions";
import { AdminOnly, SettingsHeader } from "./nav";

export const metadata = { title: "Team" };

export default async function TeamSettings({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMember();
  const { error } = await searchParams;
  const db = await getDb();
  const team = await db.select().from(schema.teamMembers).orderBy(asc(schema.teamMembers.name));
  const admin = me.role === "admin";

  return (
    <>
      <SettingsHeader current="/settings" error={error} />
      {!admin && <AdminOnly />}
      <Section title="Team" count={team.length}>
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Added</th>{admin && <th className="text-right">Access</th>}</tr></thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id}>
                <td className="font-medium">{m.name}{m.id === me.id && <span className="font-normal text-muted"> (you)</span>}</td>
                <td className="text-muted">{m.email}</td>
                <td>{!m.active ? <Status>Disabled</Status> : m.userId || m.email === "dev@localhost" ? <Status tone="green">Active</Status> : <Status tone="blue">Invited</Status>}</td>
                <td className="num text-muted">{shortDate(m.createdAt)}</td>
                {admin && (
                  <td className="text-right">
                    <form action={updateMember} className="inline-flex items-center gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <label><span className="sr-only">Role for {m.name}</span>
                        <select className="select h-7 w-28 py-0 text-[12.5px]" name="role" defaultValue={m.role}>
                          <option value="operator">Operator</option><option value="admin">Admin</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
                        <input type="checkbox" name="active" defaultChecked={m.active} className="accent-[var(--color-ink)]" /> Active
                      </label>
                      <button className="btn btn-sm" type="submit">Save</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {admin && (
        <Section title="Invite a team member">
          <p className="mt-2 mb-4 text-[13px] text-muted">
            {supabaseConfigured ? "They’ll get an email to set their password." : "Supabase isn’t connected locally, so no invite email is sent. The member is still added."}
            {" "}Operators can work leads, deals, clients and onboarding. Admins can also change settings.
          </p>
          <form action={inviteMember} className="grid max-w-3xl gap-3 sm:grid-cols-[1fr_1fr_140px_auto] sm:items-end">
            <Field label="Name"><input className="input" name="name" required /></Field>
            <Field label="Work email"><input className="input" type="email" name="email" required /></Field>
            <Field label="Role">
              <select className="select" name="role" defaultValue="operator"><option value="operator">Operator</option><option value="admin">Admin</option></select>
            </Field>
            <button className="btn btn-primary" type="submit">Send invite</button>
          </form>
        </Section>
      )}
    </>
  );
}
