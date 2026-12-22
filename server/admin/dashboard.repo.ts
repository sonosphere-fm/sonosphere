import * as Sentry from "@sentry/bun";
import { and, count, countDistinct, desc, eq, gte, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "../db/client";
import {
  albums,
  artists,
  dmFlags,
  journals,
  reports,
  scrobbles,
  shouts,
  tracks,
  users,
  wikiLocks,
  wikis,
} from "../db/schema";
import { timeBucket } from "../db/dialect";
import { exclusive, getJson, setJson } from "../kv";
import { fail } from "../http";
import { publicCols } from "../users/repo";
import { withCosmetics } from "../users/appearance";
import { administratorSql, staffSql } from "../access/sql";
import type { Dashboard, DayCount } from "../../shared/admin";

const DAY = 86400;
const SIZES_FRESH_MS = 10 * 60_000;
const ACTIVITY_FRESH_MS = 60 * 60_000;
const KEPT_MS = 7 * DAY * 1000;

type Totals = Dashboard["totals"];
type Activity = Dashboard["series"];
type Sizes = Pick<Totals, "scrobbles" | "importedScrobbles" | "artists" | "albums" | "tracks">;
type Saved<T> = { at: number; value: T };

/** Counting whole tables takes seconds, so staff get the last result while a new one is counted. */
async function saved<T>(key: string, freshMs: number, load: () => Promise<T>): Promise<T> {
  const refresh = () =>
    exclusive(`${key}:load`, 60_000, async () => {
      const current = await getJson<Saved<T>>(key);
      if (current && Date.now() - current.at < freshMs) return current.value;
      const value = await load();
      await setJson(key, { at: Date.now(), value }, KEPT_MS);
      return value;
    });
  for (let waited = 0; waited < 5000; waited += 100) {
    const last = await getJson<Saved<T>>(key);
    if (last) {
      if (Date.now() - last.at >= freshMs) void refresh().catch((error) => Sentry.captureException(error));
      return last.value;
    }
    const first = await refresh();
    if (first !== null) return first;
    await Bun.sleep(100);
  }
  return fail(503, "tooManyRequestsTryAgain");
}

const imported = eq(scrobbles.source, "import");
const counted = (condition: SQL) => sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

async function loadSizes(): Promise<Sizes> {
  const [[plays], artistsTotal, albumsTotal, tracksTotal] = await Promise.all([
    db.select({ total: count(), imported: counted(imported) }).from(scrobbles),
    db.$count(artists),
    db.$count(albums),
    db.$count(tracks),
  ]);
  return {
    scrobbles: plays!.total,
    importedScrobbles: plays!.imported,
    artists: artistsTotal,
    albums: albumsTotal,
    tracks: tracksTotal,
  };
}

export async function totals(t: number): Promise<Totals> {
  const week = t - 7 * DAY;
  const staffOnly = and(staffSql(sql`${users.id}`), eq(users.banned, false));
  const openReport = eq(reports.status, "open");
  const recentReport = gte(reports.createdAt, week);
  const [[listens], [accounts], [reportCounts], openFlags, shouts7, journals7, wikis7, lockedWikis, sizes] =
    await Promise.all([
      db
        .select({ active: countDistinct(scrobbles.userId), plays: count(), imported: counted(imported) })
        .from(scrobbles)
        .where(gte(scrobbles.playedAt, week)),
      db
        .select({
          total: count(),
          new7: counted(gte(users.registeredAt, week)),
          new30: counted(gte(users.registeredAt, t - 30 * DAY)),
          suspended: counted(and(eq(users.suspended, true), eq(users.banned, false))!),
          banned: counted(eq(users.banned, true)),
          admins: counted(and(staffOnly, administratorSql(sql`${users.id}`))!),
          moderators: counted(and(staffOnly, sql`NOT ${administratorSql(sql`${users.id}`)}`)!),
        })
        .from(users),
      db
        .select({ open: counted(openReport), recent: counted(recentReport) })
        .from(reports)
        .where(or(openReport, recentReport)),
      db.$count(dmFlags, isNull(dmFlags.resolvedAt)),
      db.$count(shouts, gte(shouts.createdAt, week)),
      db.$count(journals, gte(journals.createdAt, week)),
      db.$count(wikis, gte(wikis.createdAt, week)),
      db.$count(wikiLocks),
      saved("admin:sizes:v1", SIZES_FRESH_MS, loadSizes),
    ]);
  return {
    users: accounts!.total,
    newUsers7: accounts!.new7,
    newUsers30: accounts!.new30,
    active7: listens!.active,
    importedScrobbles7: listens!.imported,
    scrobbles7: listens!.plays,
    openReports: reportCounts!.open,
    openFlags,
    reports7: reportCounts!.recent,
    suspended: accounts!.suspended,
    banned: accounts!.banned,
    admins: accounts!.admins,
    moderators: accounts!.moderators,
    shouts7,
    journals7,
    wikis7,
    lockedWikis,
    ...sizes,
  };
}

// Keyed by UTC day, "YYYY-MM-DD".
async function perDay(table: PgTable, time: PgColumn, from: number): Promise<Map<string, number>> {
  const day = timeBucket(time, "day");
  const rows = await db.select({ d: day, c: count() }).from(table).where(gte(time, from)).groupBy(sql`1`);
  return new Map(rows.map((r) => [String(r.d), r.c]));
}

function series(from: number, days: number, ...counts: Map<string, number>[]): DayCount[] {
  return Array.from({ length: days }, (_, i) => {
    const ts = from + i * DAY;
    const d = new Date(ts * 1000).toISOString().slice(0, 10);
    return { day: ts, count: counts.reduce((n, m) => n + (m.get(d) ?? 0), 0) };
  });
}

export const activity = (from: number, days: number): Promise<Activity> =>
  saved(`admin:activity:v2:${from}:${days}`, ACTIVITY_FRESH_MS, () => loadActivity(from, days));

async function loadActivity(from: number, days: number): Promise<Activity> {
  const [plays, signups, filedReports, shoutPosts, journalPosts, wikiPosts] = await Promise.all([
    perDay(scrobbles, scrobbles.playedAt, from),
    perDay(users, users.registeredAt, from),
    perDay(reports, reports.createdAt, from),
    perDay(shouts, shouts.createdAt, from),
    perDay(journals, journals.createdAt, from),
    perDay(wikis, wikis.createdAt, from),
  ]);
  return {
    scrobbles: series(from, days, plays),
    signups: series(from, days, signups),
    reports: series(from, days, filedReports),
    posts: series(from, days, shoutPosts, journalPosts, wikiPosts),
  };
}

export const newestUsers = async (limit: number): Promise<Dashboard["recentUsers"]> =>
  withCosmetics(
    await db
      .select({ ...publicCols, registeredAt: users.registeredAt })
      .from(users)
      .orderBy(desc(users.registeredAt), desc(users.id))
      .limit(limit)
  );
