import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ClientFields } from "@/components/ClientForm";
import { PageHeader } from "@/components/ui";
import { createClient } from "../../actions";

export const metadata = { title: "New client" };

export default async function NewClientPage() {
  await requireMember();
  const db = await getDb();
  const plans = await db.select().from(schema.plans).orderBy(asc(schema.plans.position));
  return (
    <div className="max-w-2xl">
      <PageHeader title="New client" meta={<>Usually clients come from a won deal. <Link className="link" href="/clients">← Clients</Link></>} />
      <form action={createClient}>
        <ClientFields plans={plans} />
        <div className="mt-6 flex gap-2">
          <button className="btn btn-primary" type="submit">Create client</button>
          <Link className="btn btn-ghost" href="/clients">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
