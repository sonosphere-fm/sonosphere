import { beforeEach, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/pg-proxy";

type Query = { sql: string; params: unknown[] };

const state = { rows: [] as unknown[][], queries: [] as Query[] };

const db = drizzle(async (query, params) => {
  state.queries.push({ sql: query, params });
  return { rows: state.rows.shift() ?? [] };
});

mock.module("../db/client", () => ({ db }));

const { listenSpan, listens, lovesOf, loversOf } = await import("./repo");

beforeEach(() => {
  state.rows = [];
  state.queries = [];
});

test("listenSpan reads only the oldest and latest timestamps", async () => {
  state.rows = [[[100, 900]]];

  expect(await listenSpan(7)).toEqual({ oldest: 100, latest: 900 });

  expect(state.queries).toHaveLength(1);
  const [query] = state.queries;
  expect(query!.sql).toContain('min("played_at")');
  expect(query!.sql).toContain('max("played_at")');
  expect(query!.sql).not.toContain("count(");
  expect(query!.params).toEqual([7]);
});

test("listenSpan defaults a listener without plays to zero", async () => {
  expect(await listenSpan(7)).toEqual({ oldest: 0, latest: 0 });
});

test("listens reads each page once and fetches its mbids in one batch", async () => {
  const song = {
    id: 2,
    playedAt: 100,
    trackId: 11,
    title: "Song",
    duration: 200,
    artist: "Artist",
    artistMbid: null,
    album: null,
    albumMbid: null,
  };
  state.rows = [[song, { ...song, id: 1, trackId: 12 }], [[11, "recording-mbid"]]];

  const { id, ...listen } = song;
  expect(await listens(7, 0, 0, 1)).toEqual({
    items: [{ ...listen, recordingMbid: "recording-mbid" }],
    next: { playedAt: 100, id },
  });

  expect(state.queries).toHaveLength(2);
  const [query, mbids] = state.queries;
  expect(query!.sql).toContain('"scrobbles"."played_at" DESC, "scrobbles"."id" DESC');
  expect(query!.sql).toContain("LIMIT $2");
  expect(query!.sql.toLowerCase()).not.toContain("with ties");
  expect(query!.sql.toLowerCase()).not.toContain("offset");
  expect(query!.sql.toLowerCase()).not.toContain("recording_mbids");
  expect(query!.params).toEqual([7, 2]);
  expect(mbids!.sql).toContain('from "recording_mbids"');
  expect(mbids!.params).toEqual([11, true]);
});

test("listens pages forward and backward from the timestamp bound", async () => {
  state.rows = [[]];
  await listens(7, 100, 0, 5, { playedAt: 101, id: 2 });

  const [forward] = state.queries;
  expect(forward!.sql).toContain('"played_at" > $2');
  expect(forward!.sql).toContain('("scrobbles"."played_at", "scrobbles"."id") > ($3, $4)');
  expect(forward!.sql).toContain('"scrobbles"."played_at" ASC, "scrobbles"."id" ASC');

  state.queries = [];
  state.rows = [[]];
  await listens(7, 0, 0, 5, { playedAt: 101, id: 2 });
  expect(state.queries[0]!.sql).toContain('("scrobbles"."played_at", "scrobbles"."id") < ($2, $3)');
});

test("lovesOf takes the total along with its page", async () => {
  state.rows = [[[11, 100, 7, "edi", 42]]];

  expect(await lovesOf(7, 10, 0)).toEqual({
    items: [{ trackId: 11, at: 100, userId: 7, username: "edi" }],
    total: 42,
  });

  expect(state.queries).toHaveLength(1);
  expect(state.queries[0]!.sql.toLowerCase()).toContain("count(*) over ()");
});

test("love pages past the end still report the full total", async () => {
  state.rows = [[[42]], []];

  expect(await lovesOf(7, 10, 20)).toMatchObject({ items: [], total: 42 });
  expect(state.queries).toHaveLength(2);
  expect(state.queries.some((q) => q.sql.includes("count(*)"))).toBe(true);
});

test("loversOf filters open listeners once for the page and its total", async () => {
  state.rows = [[[12, 200, 8, "ada", 3]]];

  expect(await loversOf(5, 10, 0)).toEqual({
    items: [{ trackId: 12, at: 200, userId: 8, username: "ada" }],
    total: 3,
  });

  expect(state.queries).toHaveLength(1);
  const [query] = state.queries;
  expect(query!.sql.toLowerCase()).toContain("count(*) over ()");
  expect(query!.sql).toContain('"users"."private_listening" = $');
  expect(query!.params).toContain(false);
});
