// After restoring a backup, delete the accounts that were erased since it was taken so a restore never brings them back.
// Usage: CONFIRM_RESTORE=1 DATABASE_URL=... bun scripts/reapply-erasures.ts 12 57 301
// Take the ids from `select user_id from erased_accounts` on the live database before the restore, or from the
// "Account erased" lines in the application logs, which are kept longer than the backups.
import { inArray } from "drizzle-orm";

if (process.env.CONFIRM_RESTORE !== "1")
  throw new Error("Set CONFIRM_RESTORE=1 to run this against a restored database");

const ids = process.argv.slice(2).map(Number);
if (!ids.length || ids.some((id) => !Number.isInteger(id) || id < 1)) throw new Error("Pass the account ids to erase");

const { db, pg } = await import("../server/db/client");
const { users } = await import("../server/db/schema");
const { deleteLockedAccountsTx } = await import("../server/account/repo");

const erased = await db.transaction(async (tx) => {
  const rows = await tx.select({ id: users.id }).from(users).where(inArray(users.id, ids)).for("update");
  await deleteLockedAccountsTx(
    tx,
    rows.map((row) => row.id)
  );
  return rows.length;
});
console.log(`Erased ${erased} of ${ids.length} accounts; the rest were already gone.`);
await pg.end();
