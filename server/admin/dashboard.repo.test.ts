import { beforeEach, expect, mock, spyOn, test } from "bun:test";
import { drizzle } from "drizzle-orm/pg-proxy";
import { users } from "../db/schema";
import type { Tx } from "../db/client";

type Query = { sql: string; params: unknown[] };

const publicCols = {
  showCosmetics: users.showCosmetics,
  usernameFont: users.usernameFont,
  profileAccent: users.profileAccent,
  profileAccentEnd: users.profileAccentEnd,
  id: users.id,
  username: users.username,
  realname: users.realname,
  country: users.country,
  image: users.imageId,
};

const state = {
  rows: [] as unknown[][],
  activityRows: {} as Record<string, unknown[][]>,
  queries: [] as Query[],
  counts: 0,
  fail: false,
};

const tx = drizzle(async (query, params) => {
  state.queries.push({ sql: query, params });
  if (state.fail) {
    state.fail = false;
    throw new Error("database unavailable");
  }
  if (query.startsWith("select count(*) as count")) return { rows: [{ count: ++state.counts }] };
  if (query.includes("count(distinct") && query.includes('from "scrobbles"')) return { rows: [[100, 500, 50]] };
  if (query.includes("filter (where") && query.includes('from "scrobbles"')) return { rows: [[1000, 100]] };
  if (query.includes("filter (where") && query.includes('from "users"')) return { rows: [[1, 2, 3, 9, 10, 11, 12]] };
  if (query.includes("filter (where") && query.includes('from "reports"')) return { rows: [[6, 8]] };
  if (query.includes("to_char")) {
    for (const [table, rows] of Object.entries(state.activityRows)) {
      if (query.includes(`"${table}"`)) return { rows };
    }
    return { rows: [] };
  }
  const rows = state.rows;
  state.rows = [];
  return { rows };
});

mock.module("../db/client", () => ({
  db: tx,
  transact: async <T>(fn: (connection: Tx) => Promise<T>): Promise<T> => fn(tx as unknown as Tx),
}));
mock.module("../users/repo", () => ({ publicCols }));
mock.module("../users/appearance", () => ({ withCosmetics: (rows: unknown[]) => rows }));
mock.module("../http", () => ({
  fail: (_status: number, key: string) => {
    throw new Error(key);
  },
}));

const repo = await import("./dashboard.repo");

beforeEach(() => {
  state.rows = [];
  state.activityRows = {};
  state.queries = [];
  state.counts = 0;
  state.fail = false;
});

test("totals map every count query onto the dashboard fields", async () => {
  state.rows = [[100]];

  const totals = await repo.totals(1_000);

  expect(totals).toEqual({
    users: 1,
    newUsers7: 2,
    newUsers30: 3,
    active7: 100,
    scrobbles: 1000,
    importedScrobbles: 100,
    importedScrobbles7: 50,
    scrobbles7: 500,
    openReports: 6,
    openFlags: 1,
    reports7: 8,
    suspended: 9,
    banned: 10,
    admins: 11,
    moderators: 12,
    shouts7: 2,
    journals7: 3,
    wikis7: 4,
    lockedWikis: 5,
    artists: 6,
    albums: 7,
    tracks: 8,
  });
  expect(state.queries).toHaveLength(12);
  expect(state.queries[0]!.sql).toContain("count(distinct");
  expect(state.queries[0]!.params).toEqual(["import", 1_000 - 7 * 86400]);
  expect(state.queries[1]!.sql).toContain('from "users"');
  expect(state.queries[1]!.sql).toContain("access_user_permissions");
  expect(state.queries[1]!.sql).toContain("system = 'admin'");
});

test("open work is counted on every load while whole-table counts are reused", async () => {
  await repo.totals(2_000);
  await repo.totals(2_001);

  expect(state.queries).toHaveLength(16);
  expect(state.queries.filter(({ sql }) => sql.includes('from "reports"'))).toHaveLength(2);
  expect(state.queries.some(({ sql }) => /from "(artists|albums|tracks)"/.test(sql))).toBe(false);
});

test("old whole-table counts are served at once while new ones are counted", async () => {
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now + 11 * 60_000);
  try {
    state.counts = 50;
    const stale = await repo.totals(2_000);
    expect(stale.artists).toBe(6);
    await Bun.sleep(20);
    expect(state.queries.filter(({ sql }) => sql.includes('from "artists"'))).toHaveLength(1);

    const fresh = await repo.totals(2_001);
    expect(fresh.artists).toBeGreaterThan(50);
  } finally {
    clock.mockRestore();
  }
});

test("a failed first load is not kept", async () => {
  const from = 20 * 86400;
  state.fail = true;
  await expect(repo.activity(from, 2)).rejects.toThrow();
  expect((await repo.activity(from, 2)).scrobbles).toHaveLength(2);
});

test("activity builds one bucket per day and adds all post kinds", async () => {
  state.activityRows = {
    scrobbles: [
      ["1970-01-01", 2],
      ["1970-01-02", 1],
    ],
    users: [["1970-01-01", 3]],
    reports: [],
    shouts: [["1970-01-01", 4]],
    journals: [["1970-01-02", 5]],
    wikis: [["1970-01-01", 6]],
  };

  const activity = await repo.activity(0, 2);

  expect(activity).toEqual({
    scrobbles: [
      { day: 0, count: 2 },
      { day: 86400, count: 1 },
    ],
    signups: [
      { day: 0, count: 3 },
      { day: 86400, count: 0 },
    ],
    reports: [
      { day: 0, count: 0 },
      { day: 86400, count: 0 },
    ],
    posts: [
      { day: 0, count: 10 },
      { day: 86400, count: 5 },
    ],
  });
  expect(state.queries).toHaveLength(6);
  expect(state.queries.every((query) => query.sql.includes("to_char"))).toBe(true);
  expect(state.queries[0]!.params).toEqual([0, 0]);
});

test("activity is cached per range and reloaded for a different one", async () => {
  const from = 10 * 86400;
  await repo.activity(from, 2);
  const queries = state.queries.length;

  await repo.activity(from, 2);
  expect(state.queries).toHaveLength(queries);

  await repo.activity(from + 86400, 2);
  expect(state.queries).toHaveLength(queries + 6);
  expect(state.queries[state.queries.length - 1]!.params).toEqual([0, from + 86400]);
});

test("newest users are ordered newest first and carry appearance columns", async () => {
  state.rows = [
    [true, "default", "rose", null, 9, "alice", "Alice", "FR", "img-a", 100],
    [false, "default", null, null, 8, "bob", "Bob", "US", null, 90],
  ];

  expect(await repo.newestUsers(2)).toEqual([
    {
      showCosmetics: true,
      usernameFont: "default",
      profileAccent: "rose",
      profileAccentEnd: null,
      id: 9,
      username: "alice",
      realname: "Alice",
      country: "FR",
      image: "img-a",
      registeredAt: 100,
    },
    {
      showCosmetics: false,
      usernameFont: "default",
      profileAccent: null,
      profileAccentEnd: null,
      id: 8,
      username: "bob",
      realname: "Bob",
      country: "US",
      image: null,
      registeredAt: 90,
    },
  ]);
  const query = state.queries[0]!;
  expect(query.sql).toContain('order by "users"."registered_at" desc, "users"."id" desc');
  expect(query.params).toEqual([2]);
});

test("newest users returns an empty list when the query has no rows", async () => {
  expect(await repo.newestUsers(8)).toEqual([]);
});
