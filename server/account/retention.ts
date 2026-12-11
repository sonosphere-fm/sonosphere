import { and, eq, lt } from "drizzle-orm";
import { type Conn, db } from "../db/client";
import { auditLog, erasedAccounts, outbox, reports } from "../db/schema";
import { now } from "../util";

const DAY = 86_400;

// Published in the privacy policy (section 8); change both together.
export const KEEP = {
  auditLog: 730 * DAY,
  resolvedReports: 365 * DAY,
  failedMail: 30 * DAY,
  // backups are kept for about eight weeks, so erasures stay on record a little longer than that
  erasures: 70 * DAY,
};

export async function dropOldRecords(conn: Conn = db) {
  const at = now();
  await conn.delete(auditLog).where(lt(auditLog.createdAt, at - KEEP.auditLog));
  await conn
    .delete(reports)
    .where(and(eq(reports.status, "closed"), lt(reports.resolvedAt, at - KEEP.resolvedReports)));
  await conn.delete(outbox).where(lt(outbox.createdAt, at - KEEP.failedMail));
  await conn.delete(erasedAccounts).where(lt(erasedAccounts.erasedAt, at - KEEP.erasures));
}
