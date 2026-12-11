import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { is, sql } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "../db/schema";
import { now } from "../util";

const testUrl = process.env.SONOSPHERE_GDPR_TEST_URL;
let database: typeof import("../db/client") | undefined;

async function user(name: string) {
  const [row] = await database!.db
    .insert(schema.users)
    .values({
      username: name,
      usernameNorm: name,
      email: `${name}@example.test`,
      passwordHash: "unused",
      registeredAt: now(),
      emailVerifiedAt: now(),
    })
    .returning({ id: schema.users.id, email: schema.users.email });
  return row!;
}

async function seed() {
  const { db } = database!;
  const me = await user(`gdpr${crypto.randomUUID().slice(0, 8)}`);
  const other = await user(`other${crypto.randomUUID().slice(0, 8)}`);
  const at = now();
  const [artist] = await db
    .insert(schema.artists)
    .values({ name: "Artist", nameNorm: `artist${me.id}`, createdAt: at })
    .returning({ id: schema.artists.id });
  const [track] = await db
    .insert(schema.tracks)
    .values({ artistId: artist!.id, title: "Track", titleNorm: "track", createdAt: at })
    .returning({ id: schema.tracks.id });
  await db
    .insert(schema.scrobbles)
    .values({ userId: me.id, trackId: track!.id, artistId: artist!.id, playedAt: at - 60 });
  await db.insert(schema.lovedTracks).values({ userId: me.id, trackId: track!.id, createdAt: at });
  await db.insert(schema.sessions).values({ userId: me.id, token: `token${me.id}`, ip: "203.0.113.9", createdAt: at });
  await db.insert(schema.userIps).values({ userId: me.id, ip: "203.0.113.9", firstAt: at, lastAt: at });
  await db.insert(schema.follows).values([
    { followerId: me.id, followeeId: other.id, createdAt: at },
    { followerId: other.id, followeeId: me.id, createdAt: at },
  ]);
  await db.insert(schema.blocks).values({ blockerId: me.id, blockedId: other.id, createdAt: at });
  await db
    .insert(schema.journals)
    .values({ userId: me.id, title: "Diary", body: "Secret", createdAt: at, updatedAt: at });
  await db.insert(schema.shouts).values({
    authorId: me.id,
    targetType: "user",
    targetId: other.id,
    body: "hello",
    createdAt: at,
  });
  await db.insert(schema.mailLog).values({ token: `mail${me.id}`, to: me.email, subject: "Welcome", queuedAt: at });
  await db.insert(schema.outbox).values({
    to: me.email,
    subject: "Queued",
    text: "",
    html: "",
    nextAt: at,
    createdAt: at,
  });
  return { me, other };
}

describe.skipIf(!testUrl)("personal data", () => {
  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (
      url.protocol !== "postgres:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/sonosphere_gdpr_test" ||
      url.search
    ) {
      throw new Error("Use an empty local PostgreSQL database named sonosphere_gdpr_test");
    }
    const connection = postgres(url.href, { max: 1 });
    try {
      const [{ tables }] = await connection`select count(*)::int as tables from information_schema.tables
        where table_schema not in ('pg_catalog', 'information_schema')`;
      if (tables) throw new Error("The personal data suite requires an empty database");
    } finally {
      await connection.end();
    }
    process.env.DATABASE_URL = url.href;
    process.env.NODE_ENV = "production";
    process.env.VALKEY_URL = "";
    process.env.MIGRATIONS = "";
    database = await import("../db/client");
  });

  afterAll(async () => {
    await database?.pg.end({ timeout: 1 });
  });

  test("the archive holds the person's records and no credentials", async () => {
    const { me, other } = await seed();
    const { accountArchive } = await import("./archive");
    const archive = await accountArchive(me.id);

    expect(archive.account.email).toBe(me.email);
    expect(archive.journals.map((j) => j.body)).toEqual(["Secret"]);
    expect(archive.records.sessions).toHaveLength(1);
    expect(archive.records.sessions![0]).not.toHaveProperty("token");
    expect(archive.records.user_ips).toHaveLength(1);
    expect(archive.records.follows).toHaveLength(2);
    expect(archive.records.blocks).toHaveLength(1);
    expect(archive.records.shouts![0]!.body).toBe("hello");
    expect(archive.records.mail_log!.map((m) => m.subject)).toEqual(["Welcome"]);
    expect(archive.records.loved_tracks).toHaveLength(1);
    expect(JSON.stringify(archive)).not.toContain("unused");
    expect(JSON.stringify(archive)).not.toContain(other.email);
  });

  test("deleting the account leaves nothing that points at the person", async () => {
    const { me } = await seed();
    const { deleteAccount } = await import("./repo");
    const { pg } = database!;

    expect(await deleteAccount(me.id)).toBe(true);

    const linked = Object.values(schema as Record<string, unknown>)
      .filter((value): value is PgTable => is(value, PgTable))
      .map((table) => getTableConfig(table))
      .flatMap((table) => {
        const columns = new Set<string>();
        for (const key of table.foreignKeys) {
          const reference = key.reference();
          if (getTableConfig(reference.foreignTable).name === "users")
            for (const column of reference.columns) columns.add(column.name);
        }
        if (table.name !== "ban_marks" && table.columns.some((c) => c.name === "user_id")) columns.add("user_id");
        return [...columns].map((column) => ({ table: table.name, column }));
      })
      .filter(({ table }) => table !== "users" && table !== "erased_accounts");

    const leftovers: string[] = [];
    for (const { table, column } of linked) {
      const [{ n }] = await pg.unsafe(`select count(*)::int as n from "${table}" where "${column}" = ${me.id}`);
      if (n) leftovers.push(`${table}.${column}`);
    }
    expect(leftovers).toEqual([]);

    expect(await pg`select 1 from mail_log where "to" = ${me.email}`).toHaveLength(0);
    expect(await pg`select 1 from outbox where "to" = ${me.email}`).toHaveLength(0);
    expect(await pg`select 1 from erased_accounts where user_id = ${me.id}`).toHaveLength(1);
    expect(await database!.db.execute(sql`select 1 from users where id = ${me.id}`)).toHaveLength(0);
  });

  test("old records are dropped and recent ones stay", async () => {
    const { db } = database!;
    const { dropOldRecords, KEEP } = await import("./retention");
    const at = now();
    await db.insert(schema.auditLog).values([
      { action: "old", createdAt: at - KEEP.auditLog - 60 },
      { action: "recent", createdAt: at - 60 },
    ]);
    await db.insert(schema.erasedAccounts).values([
      { userId: 900_001, erasedAt: at - KEEP.erasures - 60 },
      { userId: 900_002, erasedAt: at - 60 },
    ]);

    await dropOldRecords(db);

    const actions = (await db.select({ action: schema.auditLog.action }).from(schema.auditLog)).map((r) => r.action);
    expect(actions).not.toContain("old");
    expect(actions).toContain("recent");
    const erased = (await db.select({ id: schema.erasedAccounts.userId }).from(schema.erasedAccounts)).map((r) => r.id);
    expect(erased).not.toContain(900_001);
    expect(erased).toContain(900_002);
  });
});
