import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { DealFields } from "@/components/DealForm";
import { PageHeader } from "@/components/ui";
import { createDeal } from "../../actions";

export const metadata = { title: "New deal" };

export default async function NewDealPage() {
  await requireMember();
  const db = await getDb();
  const [plans, team] = await Promise.all([
    db.select().from(schema.plans).orderBy(asc(schema.plans.position)),
    db.select().from(schema.teamMembers).where(eq(schema.teamMembers.active, true)),
  ]);
  return (
    <div className="max-w-2xl">
      <PageHeader title="New deal" meta={<Link className="link" href="/pipeline">← Pipeline</Link>} />
      <form action={createDeal}>
        <DealFields plans={plans} team={team} />
        <div className="mt-6 flex gap-2">
          <button className="btn btn-primary" type="submit">Create deal</button>
          <Link className="btn btn-ghost" href="/pipeline">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
