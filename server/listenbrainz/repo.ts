import { and, asc, count, desc, eq, gt, gte, inArray, lt, max, min, sql, type SQL } from "drizzle-orm";
import { db, type Conn } from "../db/client";
import { albums, artists, listenImports, lovedTracks, recordingMbids, scrobbles, tracks, users } from "../db/schema";
import { chartEligible } from "../listening/ranking";
import { available, matchingRecordings, pause } from "../metadata/mbdb";
import { like, norm } from "../util";

export type Listen = {
  playedAt: number;
  trackId: number;
  title: string;
  duration: number;
  artist: string;
  artistMbid: string | null;
  album: string | null;
  albumMbid: string | null;
  recordingMbid: string | null;
};

const listenCols = {
  trackId: tracks.id,
  title: tracks.title,
  duration: tracks.duration,
  artist: artists.name,
  artistMbid: artists.mbid,
  album: albums.title,
  albumMbid: albums.mbid,
};

/** Newest first. Only `min` given pages forward from it, as ListenBrainz does. */
export async function listens(
  userId: number,
  min_: number,
  max_: number,
  limit: number,
  cursor?: ListenCursor
): Promise<{ items: Listen[]; next: ListenCursor | null }> {
  if (limit === 0) return { items: [], next: null };
  const c = [eq(scrobbles.userId, userId)];
  if (min_) c.push(gt(scrobbles.playedAt, min_));
  if (max_) c.push(lt(scrobbles.playedAt, max_));
  const forward = !!min_ && !max_;
  const direction = forward ? sql`ASC` : sql`DESC`;
  if (cursor) {
    const op = forward ? sql`>` : sql`<`;
    c.push(sql`(${scrobbles.playedAt}, ${scrobbles.id}) ${op} (${cursor.playedAt}, ${cursor.id})`);
  }

  const rows = await db.execute<Omit<Listen, "recordingMbid"> & ListenCursor>(sql`
    SELECT ${scrobbles.id} AS id, ${scrobbles.playedAt} AS "playedAt", ${tracks.id} AS "trackId",
      ${tracks.title} AS title, ${tracks.duration} AS duration, ${artists.name} AS artist,
      ${artists.mbid} AS "artistMbid", ${albums.title} AS album, ${albums.mbid} AS "albumMbid"
    FROM ${scrobbles}
    JOIN ${tracks} ON ${tracks.id} = ${scrobbles.trackId}
    JOIN ${artists} ON ${artists.id} = ${tracks.artistId}
    LEFT JOIN ${albums} ON ${albums.id} = ${scrobbles.albumId}
    WHERE ${and(...c)}
    ORDER BY ${scrobbles.playedAt} ${direction}, ${scrobbles.id} ${direction}
    LIMIT ${limit + 1}
  `);
  const page = rows.slice(0, limit);
  const last = rows.length > limit ? page.at(-1) : undefined;
  const known = await recordingsOf([...new Set(page.map((row) => row.trackId))]);
  return {
    items: page.map(({ id: _, ...listen }) => ({ ...listen, recordingMbid: known.get(listen.trackId) ?? null })),
    next: last ? { playedAt: last.playedAt, id: last.id } : null,
  };
}

export type ListenCursor = { playedAt: number; id: number };

export async function listenSpan(userId: number): Promise<{ oldest: number; latest: number }> {
  const [r] = await db
    .select({ oldest: min(scrobbles.playedAt), latest: max(scrobbles.playedAt) })
    .from(scrobbles)
    .where(eq(scrobbles.userId, userId));
  return { oldest: r?.oldest ?? 0, latest: r?.latest ?? 0 };
}

export async function trackListen(trackId: number): Promise<Omit<Listen, "playedAt"> | null> {
  const [row] = await trackListens([trackId]);
  return row ?? null;
}

export async function trackListens(trackIds: number[]): Promise<Omit<Listen, "playedAt">[]> {
  if (!trackIds.length) return [];
  const rows = await db
    .select(listenCols)
    .from(tracks)
    .innerJoin(artists, eq(artists.id, tracks.artistId))
    .leftJoin(albums, eq(albums.id, tracks.albumId))
    .where(inArray(tracks.id, trackIds));
  const known = await recordingsOf([...new Set(trackIds)]);
  return rows.map((row) => ({ ...row, recordingMbid: known.get(row.trackId) ?? null }));
}

export async function scrobbleAt(userId: number, trackId: number, playedAt: number): Promise<number | null> {
  const [r] = await db
    .select({ id: scrobbles.id })
    .from(scrobbles)
    .where(and(eq(scrobbles.userId, userId), eq(scrobbles.trackId, trackId), eq(scrobbles.playedAt, playedAt)));
  return r?.id ?? null;
}

export async function saveVerifiedRecordingMbids(pairs: { mbid: string; trackId: number }[]): Promise<void> {
  const unique = new Map(pairs.map((pair) => [pair.mbid, { ...pair, verified: true }]));
  if (!unique.size) return;
  await db
    .insert(recordingMbids)
    .values([...unique.values()])
    .onConflictDoUpdate({
      target: recordingMbids.mbid,
      set: { trackId: sql`excluded.track_id`, verified: true },
      setWhere: eq(recordingMbids.verified, false),
    });
}

export async function verifyRecordingMbids(pairs: { mbid: string; trackId: number }[]): Promise<void> {
  if (!pairs.length || !available()) return;
  const known = await tracksOfRecordings(pairs.map((pair) => pair.mbid));
  const unchecked = pairs.filter((pair) => !known.has(pair.mbid));
  if (!unchecked.length) return;
  const names = await db
    .select({ id: tracks.id, title: tracks.title, artist: artists.name })
    .from(tracks)
    .innerJoin(artists, eq(artists.id, tracks.artistId))
    .where(inArray(tracks.id, [...new Set(unchecked.map((pair) => pair.trackId))]));
  const byTrack = new Map(names.map((track) => [track.id, track]));
  const candidates = unchecked.flatMap((pair) => {
    const track = byTrack.get(pair.trackId);
    return track ? [{ ...pair, artist: track.artist, title: track.title }] : [];
  });
  const verified = await matchingRecordings(candidates).catch((error) => {
    pause(error);
    return [];
  });
  await saveVerifiedRecordingMbids(verified);
}

export async function trackOfRecording(mbid: string): Promise<number | null> {
  const [r] = await db
    .select({ trackId: recordingMbids.trackId })
    .from(recordingMbids)
    .where(and(eq(recordingMbids.mbid, mbid), eq(recordingMbids.verified, true)));
  return r?.trackId ?? null;
}

export async function recordingsOf(trackIds: number[]): Promise<Map<number, string>> {
  if (!trackIds.length) return new Map();
  const rows = await db
    .select({ trackId: recordingMbids.trackId, mbid: recordingMbids.mbid })
    .from(recordingMbids)
    .where(and(inArray(recordingMbids.trackId, trackIds), eq(recordingMbids.verified, true)));
  return new Map(rows.map((r) => [r.trackId, r.mbid]));
}

export async function tracksOfRecordings(mbids: string[]): Promise<Map<string, number>> {
  if (!mbids.length) return new Map();
  const rows = await db
    .select({ mbid: recordingMbids.mbid, trackId: recordingMbids.trackId })
    .from(recordingMbids)
    .where(and(inArray(recordingMbids.mbid, [...new Set(mbids)]), eq(recordingMbids.verified, true)));
  return new Map(rows.map((r) => [r.mbid, r.trackId]));
}

export async function mbidsOf(table: typeof artists | typeof albums, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  const rows = await db.select({ id: table.id, mbid: table.mbid }).from(table).where(inArray(table.id, ids));
  return new Map(rows.filter((r) => r.mbid).map((r) => [r.id, r.mbid!]));
}

export async function artistMbidsOf(table: typeof albums | typeof tracks, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select({ id: table.id, mbid: artists.mbid })
    .from(table)
    .innerJoin(artists, eq(artists.id, table.artistId))
    .where(inArray(table.id, ids));
  return new Map(rows.filter((r) => r.mbid).map((r) => [r.id, r.mbid!]));
}

export type Love = { trackId: number; at: number; userId: number; username: string };

const loveCols = {
  trackId: lovedTracks.trackId,
  at: lovedTracks.createdAt,
  userId: users.id,
  username: users.username,
};

const countLoves = async (w: SQL) => (await db.select({ c: count() }).from(lovedTracks).where(w))[0]?.c ?? 0;

export async function lovesOf(
  userId: number,
  limit: number,
  offset: number
): Promise<{ items: Love[]; total: number }> {
  const w = eq(lovedTracks.userId, userId);
  // A page past the end carries no window count, so that count runs alongside the page rather than after it.
  const [rows, counted] = await Promise.all([
    db
      .select({ ...loveCols, total: sql<number>`count(*) OVER ()::int` })
      .from(lovedTracks)
      .innerJoin(users, eq(users.id, lovedTracks.userId))
      .where(w)
      .orderBy(desc(lovedTracks.createdAt))
      .limit(limit)
      .offset(offset),
    offset ? countLoves(w) : 0,
  ]);
  const total = rows[0]?.total ?? counted;
  return { items: rows.map(({ total: _, ...item }) => item), total };
}

export const lovesAmong = (userId: number, trackIds: number[]): Promise<Love[]> =>
  trackIds.length
    ? db
        .select(loveCols)
        .from(lovedTracks)
        .innerJoin(users, eq(users.id, lovedTracks.userId))
        .where(and(eq(lovedTracks.userId, userId), inArray(lovedTracks.trackId, trackIds)))
    : Promise.resolve([]);

const openLover = and(eq(users.privateListening, false), eq(users.banned, false));

export async function loversOf(
  trackId: number,
  limit: number,
  offset: number
): Promise<{ items: Love[]; total: number }> {
  const w = and(eq(lovedTracks.trackId, trackId), openLover);
  const [rows, counted] = await Promise.all([
    db
      .select({ ...loveCols, total: sql<number>`count(*) OVER ()::int` })
      .from(lovedTracks)
      .innerJoin(users, eq(users.id, lovedTracks.userId))
      .where(w)
      .orderBy(desc(lovedTracks.createdAt))
      .limit(limit)
      .offset(offset),
    offset
      ? db
          .select({ c: count() })
          .from(lovedTracks)
          .innerJoin(users, eq(users.id, lovedTracks.userId))
          .where(w)
          .then((r) => r[0]?.c ?? 0)
      : 0,
  ]);
  const total = rows[0]?.total ?? counted;
  return { items: rows.map(({ total: _, ...item }) => item), total };
}

export async function latestImport(userId: number, service: string): Promise<number> {
  const [r] = await db
    .select({ ts: listenImports.ts })
    .from(listenImports)
    .where(and(eq(listenImports.userId, userId), eq(listenImports.service, service)));
  return r?.ts ?? 0;
}

export async function setLatestImport(userId: number, service: string, ts: number): Promise<void> {
  await db
    .insert(listenImports)
    .values({ userId, service, ts })
    .onConflictDoUpdate({ target: [listenImports.userId, listenImports.service], set: { ts } });
}

/** Moves an import cursor forward; a reply from an older run can never move it back. */
export async function advanceLatestImport(userId: number, service: string, ts: number, conn: Conn = db): Promise<void> {
  await conn
    .insert(listenImports)
    .values({ userId, service, ts })
    .onConflictDoUpdate({
      target: [listenImports.userId, listenImports.service],
      set: { ts: sql`greatest(${listenImports.ts}, ${ts})` },
    });
}

export const searchUsers = (term: string): Promise<{ username: string }[]> =>
  db
    .select({ username: users.username })
    .from(users)
    .where(and(sql`${users.usernameNorm} LIKE ${like(norm(term))}`, eq(users.banned, false)))
    .orderBy(sql`length(${users.usernameNorm})`, asc(users.usernameNorm))
    .limit(10);

export async function byMbid(table: typeof artists | typeof albums, mbid: string) {
  const name = table === artists ? artists.name : albums.title;
  const [r] = await db.select({ id: table.id, name }).from(table).where(eq(table.mbid, mbid)).limit(1);
  return r ?? null;
}

/** The people who played the artist or album most, leaving out anyone who keeps their listening private. */
export async function topListeners(where: SQL, from: number, to: number, limit: number) {
  const w = and(
    where,
    gte(scrobbles.playedAt, from),
    lt(scrobbles.playedAt, to),
    eq(users.privateListening, false),
    chartEligible()
  );
  const plays = count().as("plays");
  const [items, [t]] = await Promise.all([
    db
      .select({ username: users.username, plays })
      .from(scrobbles)
      .innerJoin(users, eq(users.id, scrobbles.userId))
      .where(w)
      .groupBy(users.id)
      .orderBy(desc(plays))
      .limit(limit),
    db
      .select({ plays: count(), people: sql<number>`count(DISTINCT ${scrobbles.userId})::int` })
      .from(scrobbles)
      .innerJoin(users, eq(users.id, scrobbles.userId))
      .where(w),
  ]);
  return { items, plays: t?.plays ?? 0, people: t?.people ?? 0 };
}

export type Bucket = "day" | "month" | "year";

export const activity = (userId: number, bucket: Bucket, from: number | undefined, to: number) =>
  db.execute<{ start: number; plays: number }>(sql`
    SELECT extract(epoch FROM date_trunc(${bucket}, to_timestamp(${scrobbles.playedAt}) AT TIME ZONE 'UTC'))::int AS start,
      count(*)::int AS plays
    FROM ${scrobbles}
    WHERE ${scrobbles.userId} = ${userId} AND ${scrobbles.playedAt} < ${to}
      ${from === undefined ? sql.empty() : sql`AND ${scrobbles.playedAt} >= ${from}`}
    GROUP BY 1`);

export const hourly = (userId: number, from: number, to: number) =>
  db.execute<{ dow: number; hour: number; plays: number }>(sql`
    SELECT extract(isodow FROM to_timestamp(${scrobbles.playedAt}) AT TIME ZONE 'UTC')::int AS dow,
      extract(hour FROM to_timestamp(${scrobbles.playedAt}) AT TIME ZONE 'UTC')::int AS hour,
      count(*)::int AS plays
    FROM ${scrobbles}
    WHERE ${scrobbles.userId} = ${userId} AND ${scrobbles.playedAt} >= ${from} AND ${scrobbles.playedAt} < ${to}
    GROUP BY 1, 2`);
