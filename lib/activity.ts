import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "./db";
import { schema } from "./db";

type Subject = "deal" | "client" | "lead";
type Kind = "email" | "sms" | "note" | "status_change" | "system";

export async function logActivity(db: Db, a: {
  subjectType: Subject; subjectId: string; clientId?: string | null; kind: Kind; body: string; actorId?: string | null;
}) {
  await db.insert(schema.activities).values({ ...a, clientId: a.clientId ?? null, actorId: a.actorId ?? null });
}

export async function audit(db: Db, actorId: string | null, action: string, entity: string, entityId?: string, detail?: unknown) {
  await db.insert(schema.auditLog).values({ actorId, action, entity, entityId, detail: detail ?? null });
}

export async function timeline(db: Db, subjectType: Subject, subjectId: string) {
  return db
    .select({
      id: schema.activities.id, kind: schema.activities.kind, body: schema.activities.body,
      createdAt: schema.activities.createdAt, actor: schema.teamMembers.name,
    })
    .from(schema.activities)
    .leftJoin(schema.teamMembers, eq(schema.activities.actorId, schema.teamMembers.id))
    .where(and(eq(schema.activities.subjectType, subjectType), eq(schema.activities.subjectId, subjectId)))
    .orderBy(desc(schema.activities.createdAt))
    .limit(100);
}
