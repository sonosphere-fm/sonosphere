import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { IMPORT_CHUNK, type ImportHistory, type ImportRejection, type ImportState } from "../../shared/imports";
import { parseImportFile } from "../../src/file-import";
import type { ScrobbleResult } from "../../shared/listening";
import {
  importChunks,
  importFeedback,
  importJobs,
  importRecordings,
  listeningSuspicion,
  lovedTracks,
  nowPlaying,
  recordingMbids,
  relayMirrors,
  scrobbles,
  albumReleases,
  albums,
  artists,
  sessions,
  suspicionQueue,
  trackArtists,
  tracks,
  userAlbums,
  userArtists,
  users,
  userTracks,
} from "../db/schema";
import { digest, now } from "../util";

const testUrl = process.env.LISTENING_TEST_DATABASE_URL;
const AT = 1_704_110_400;
const runId = randomBytes(6).toString("hex");
const song = { artist: `Étude ${runId}`, album: 'Live, "Encore"', track: 'Part "One", reprise' };

let db: typeof import("../db/client").db;
let pg: typeof import("../db/client").pg;
let importPg: typeof import("../db/client").importPg;
let repo: typeof import("./repo");
let service: typeof import("./service");
let runImportRound: typeof import("./imports").runImportRound;
let router: InstanceType<typeof import("../http").Router>;

async function listener(label: string, fields: Partial<typeof users.$inferInsert> = {}) {
  const username = `test-${label}-${runId}`;
  const [user] = await db
    .insert(users)
    .values({
      username,
      usernameNorm: username,
      email: `${username}@example.test`,
      passwordHash: "unused",
      registeredAt: AT,
      emailVerifiedAt: AT,
      ...fields,
    })
    .returning({ id: users.id });
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ token: digest(token), userId: user!.id, createdAt: now(), lastSeenAt: now() });
  return {
    id: user!.id,
    request(path: string, method = "GET", body?: unknown) {
      return router.handle(
        new Request(`http://localhost${path}`, {
          method,
          headers:
            body === undefined
              ? { cookie: `sid=${token}` }
              : {
                  cookie: `sid=${token}`,
                  "content-type": "application/json",
                },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
      );
    },
  };
}

async function json<T>(response: Response, status = 200): Promise<T> {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body as T;
}

async function tallies(userId: number) {
  const [artist, album, track] = await Promise.all([
    db
      .select({ id: userArtists.artistId, plays: userArtists.plays })
      .from(userArtists)
      .where(eq(userArtists.userId, userId)),
    db
      .select({ id: userAlbums.albumId, plays: userAlbums.plays })
      .from(userAlbums)
      .where(eq(userAlbums.userId, userId)),
    db
      .select({ id: userTracks.trackId, plays: userTracks.plays })
      .from(userTracks)
      .where(eq(userTracks.userId, userId)),
  ]);
  return { artist, album, track };
}

describe.skipIf(!testUrl)("listening regressions with migrated PostgreSQL", () => {
  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/sonosphere_listening_test") {
      throw new Error("Use a disposable local PostgreSQL database named sonosphere_listening_test");
    }
    process.env.DATABASE_URL = url.href;
    process.env.MBDB_URL = "";
    process.env.VALKEY_URL = "";
    const client = await import("../db/client");
    expect(client.databaseUrl).toBe(url.href);
    ({ db, pg, importPg } = client);
    const { Router } = await import("../http");
    const imports = await import("./imports");
    const listening = await import("./routes");
    const account = await import("../account/routes");
    repo = await import("./repo");
    service = await import("./service");
    runImportRound = imports.runImportRound;
    router = new Router();
    router.include(imports.router, listening.router, account.router);
  }, 30_000);

  afterAll(async () => {
    await Promise.all([pg?.end(), importPg?.end()]);
  });

  test.each([
    ["America/New_York", "2024-03-10", ["04:59", "05:00", "07:00", "08:00", "08:01"], [{ k: "2024-03-10", c: 3 }]],
    [
      "America/Goose_Bay",
      "2006-10-29",
      ["02:59", "03:00", "03:01", "04:00", "04:01"],
      [
        { k: "2006-10-28", c: 1 },
        { k: "2006-10-29", c: 2 },
      ],
    ],
  ] as const)("daily series clips partial buckets in %s", async (zone, day, times, expected) => {
    const user = await listener(`series-${day}`);
    const at = (time: string) => Date.parse(`${day}T${time}:00Z`) / 1000;
    await service.scrobbleMany(
      user.id,
      times.map((time) => ({ ...song, timestamp: at(time) })),
      "import"
    );
    expect(await repo.series({ userId: user.id, from: at(times[1]), to: at(times[4]) }, "day", zone)).toEqual([
      ...expected,
    ]);
  });

  test("validates and deduplicates ingested plays per user, track and second", async () => {
    const user = await listener("ingest");
    const other = await listener("ingest-other");
    const play = { ...song, timestamp: AT };
    const tracks = [
      { ...play, artist: "" },
      { ...play, timestamp: service.OLDEST - 1 },
      { ...play, timestamp: now() + 7200 },
      play,
      { ...play, timestamp: AT + 0.9 },
      { ...play, timestamp: AT + 1 },
      { ...play, track: "Another track" },
    ];
    const response = await json(await user.request("/api/scrobble", "POST", { tracks }));
    expect(response).toMatchObject({ accepted: 3, ignored: 4 });
    const independently = await Promise.all([user, other].map((u) => u.request("/api/scrobble", "POST", play)));
    expect(await json(independently[0]!)).toMatchObject({ accepted: 0, ignored: 1 });
    expect(await json(independently[1]!)).toMatchObject({ accepted: 1, ignored: 0 });
    expect((await tallies(user.id)).track.map((row) => row.plays).sort()).toEqual([1, 2]);
  });

  test("listening write and import upload require a verified account", async () => {
    const user = await listener("unverified", { emailVerifiedAt: null });
    expect((await user.request("/api/scrobble", "POST", { ...song, timestamp: AT })).status).toBe(403);
    expect((await user.request("/api/import", "POST", { total: 1 })).status).toBe(403);
    expect((await service.scrobbleMany(user.id, [{ ...song, timestamp: AT }], "lb:fixture"))[0]?.accepted).toBe(false);
    expect(await service.setNowPlaying(user.id, song)).toBeNull();
    expect(await tallies(user.id)).toEqual({ artist: [], album: [], track: [] });
  });

  test("scrobbling and now playing only use verified submitted artist MBIDs", async () => {
    const user = await listener("artist-mbid");
    const mbdb = await import("../metadata/mbdb");
    const available = spyOn(mbdb, "available").mockReturnValue(true);
    const verify = spyOn(mbdb, "recordingCreditsArtist").mockResolvedValue(false);
    const comment = spyOn(mbdb, "artistComment").mockResolvedValue("Second artist");
    const artist = `MBID regression ${runId}`;
    const oldMbid = crypto.randomUUID();
    const newMbid = crypto.randomUUID();
    const [existing] = await db
      .insert(artists)
      .values({ name: artist, nameNorm: artist.toLowerCase(), mbid: oldMbid, createdAt: AT })
      .returning({ id: artists.id });
    const play = { artist, track: "One", timestamp: AT };
    try {
      expect(await service.setNowPlaying(user.id, { ...play, artistMbid: "invalid" })).toMatchObject({
        artistId: existing!.id,
      });
      expect(verify).not.toHaveBeenCalled();
      expect(await service.setNowPlaying(user.id, { ...play, artistMbid: newMbid })).toMatchObject({
        artistId: existing!.id,
      });
      expect(verify).toHaveBeenCalledWith(newMbid, artist, "One");

      verify.mockResolvedValue(true);
      const [result] = await service.scrobbleMany(user.id, [{ ...play, track: "Two", artistMbid: newMbid }]);
      expect(result?.accepted).toBe(true);
      const [original] = await db.select({ mbid: artists.mbid }).from(artists).where(eq(artists.id, existing!.id));
      const [second] = await db.select({ id: artists.id }).from(artists).where(eq(artists.mbid, newMbid));
      expect(original?.mbid).toBe(oldMbid);
      expect(second).toBeDefined();
      expect(result).toMatchObject({ artistId: second!.id });
    } finally {
      available.mockRestore();
      verify.mockRestore();
      comment.mockRestore();
    }
  });

  test("a release id files its tracks under the release's artist when no album artist was sent", async () => {
    const user = await listener("release-artist");
    const mbdb = await import("../metadata/mbdb");
    const available = spyOn(mbdb, "available").mockReturnValue(true);
    const lookup = spyOn(mbdb, "releaseArtist").mockResolvedValue(`Compiler ${runId}`);
    const releaseMbid = crypto.randomUUID();
    const album = `Compilation ${runId}`;
    const plays = ["One", "Two", "Three"].map((name, i) => ({
      artist: `Release guest ${name} ${runId}`,
      track: name,
      album,
      releaseMbid,
      timestamp: AT + i,
    }));
    try {
      const results = await service.scrobbleMany(user.id, plays.slice(0, 2), "lb:fixture");
      expect(results.every((result) => result?.accepted)).toBe(true);
      await service.scrobbleMany(user.id, [plays[2]!], "lb:fixture");
      const rows = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id));
      expect(rows).toHaveLength(3);
      expect(new Set(rows.map((row) => row.albumId)).size).toBe(1);
      expect(new Set(rows.map((row) => row.artistId)).size).toBe(3);
      expect(lookup).toHaveBeenCalledWith(releaseMbid, album, plays[0]!.artist);

      lookup.mockClear();
      await service.names({ ...plays[0]!, albumArtist: "Sent artist" });
      await service.names({ ...plays[0]!, releaseMbid: undefined });
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      available.mockRestore();
      lookup.mockRestore();
    }
  });

  test("artists listed separately by the client are credited on the track", async () => {
    const user = await listener("listed-guests");
    const lead = `Listed lead ${runId}`;
    const guests = [`Listed second ${runId}`, `Listed third ${runId}`];
    const [result] = await service.scrobbleMany(
      user.id,
      [{ artist: lead, track: "Shared", timestamp: AT, guests: [...guests, lead, guests[0], 7, ""] }],
      "lb:fixture"
    );
    expect(result?.accepted).toBe(true);
    const credits = await db
      .select({ name: artists.name })
      .from(trackArtists)
      .innerJoin(artists, eq(artists.id, trackArtists.artistId))
      .where(eq(trackArtists.trackId, (result as { trackId: number }).trackId))
      .orderBy(trackArtists.position);
    expect(credits.map((credit) => credit.name)).toEqual(guests);
    expect((await service.names({ artist: lead, track: "Shared", guests: "Listed second" }))?.guests).toEqual([]);
  });

  test("staged import bytes are charged once and an over-quota chunk is not stored", async () => {
    const user = await listener("import-byte-limit");
    const { job } = await json<ImportState>(await user.request("/api/import", "POST", { total: IMPORT_CHUNK + 1 }));
    const path = `/api/import/${job!.id}/chunk`;
    const first = { n: 0, rows: Array.from({ length: IMPORT_CHUNK }, () => ({ ...song, timestamp: AT })) };
    const readBytes = async () => {
      const [saved] = await db
        .select({ bytes: importJobs.uploadBytes })
        .from(importJobs)
        .where(eq(importJobs.id, job!.id));
      return saved!.bytes;
    };
    expect((await user.request(path, "POST", first)).status).toBe(200);
    const bytes = await readBytes();
    expect(bytes).toBeGreaterThan(0);
    expect((await user.request(path, "POST", first)).status).toBe(200);
    expect(await readBytes()).toBe(bytes);

    await db
      .update(importJobs)
      .set({ uploadBytes: 512 * 1024 * 1024 })
      .where(eq(importJobs.id, job!.id));
    const second = { n: 1, rows: [{ ...song, timestamp: AT + 1 }] };
    expect((await user.request(path, "POST", second)).status).toBe(413);
    const staged = await db.select({ n: importChunks.n }).from(importChunks).where(eq(importChunks.jobId, job!.id));
    expect(staged).toEqual([{ n: 0 }]);
    expect((await user.request(`/api/import/${job!.id}`, "DELETE")).status).toBe(200);
  });

  test("soundtracks share an album across performers and album corrections preserve their credits", async () => {
    const user = await listener("soundtrack");
    const albumArtist = `Composer ${runId}`;
    const inputs = ["Singer A", "Singer B"].map((name, index) => ({
      artist: `${name} ${runId}`,
      track: `Theme ${index}`,
      album: `Soundtrack ${runId}`,
      albumArtist,
      timestamp: AT + index,
      duration: 180,
    }));
    const results = await service.scrobbleMany(user.id, inputs, "import");
    expect(results.every((result) => result.accepted)).toBe(true);
    const filed = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    expect(filed[0]!.albumId).toBe(filed[1]!.albumId);
    expect(filed[0]!.artistId).not.toBe(filed[1]!.artistId);
    expect(filed.map((row) => row.sentAlbumArtist)).toEqual([albumArtist, albumArtist]);
    const connector = await listener("missing-album-credit");
    const [same, edition] = await service.scrobbleMany(
      connector.id,
      [
        { ...inputs[0], albumArtist: undefined },
        { ...inputs[0], albumArtist: undefined, album: `${inputs[0]!.album} (Jhankar)`, timestamp: AT + 1 },
      ],
      "import"
    );
    expect(same).toMatchObject({ accepted: true, albumId: filed[0]!.albumId });
    expect(edition).toMatchObject({ accepted: true });
    expect(edition?.accepted && edition.albumId).not.toBe(filed[0]!.albumId);
    const catalog = await import("../catalog/repo");
    const album = await catalog.findItem("album", filed[0]!.albumId!);
    const composer = await catalog.findArtist(albumArtist);
    expect(album!.artistId).toBe(composer!.id);
    expect((await catalog.trackList(album!.id, user.id)).map((row) => row.artist)).toEqual(
      inputs.map((row) => row.artist)
    );
    const source = await repo.findScrobble(user.id, filed[0]!.id);
    await service.editScrobble(source!, { ...inputs[0], albumArtist: undefined, track: "Corrected theme" });
    expect((await repo.findScrobble(user.id, source!.id))?.albumId).toBe(album!.id);
    const updated = await repo.findScrobble(user.id, source!.id);
    await service.editScrobbles(updated!, "album", { artist: inputs[0]!.artist, album: `Corrected ${runId}` });
    const edited = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    expect(edited.map((row) => row.artistId)).toEqual(filed.map((row) => row.artistId));
    expect(edited[0]!.albumId).toBe(edited[1]!.albumId);
    expect(edited[0]!.albumId).not.toBe(filed[0]!.albumId);
    expect((await catalog.findItem("album", edited[0]!.albumId!))!.artistId).toBe(composer!.id);
  });

  test("changing the artist of a whole album files every play under it", async () => {
    const user = await listener("album-artist");
    const tag = randomBytes(6).toString("hex");
    const inputs = ["Main", "Main & Guest"].map((name, index) => ({
      artist: `${name} ${tag}`,
      track: `Uniform ${index}`,
      album: `Uniform ${tag}`,
      albumArtist: `Main ${tag}`,
      timestamp: AT + index,
      duration: 180,
    }));
    await service.scrobbleMany(user.id, inputs, "import");
    const plays = () => db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    const [source] = await plays();
    const artist = `Renamed ${tag}`;
    const path = `/api/scrobble/${source!.id}`;
    const result = await json(await user.request(path, "PATCH", { scope: "album", artist, album: inputs[0]!.album }));
    expect(result).toMatchObject({ changed: 2 });

    const catalog = await import("../catalog/repo");
    const renamed = await catalog.findArtist(artist);
    const edited = await plays();
    expect(edited.map((play) => play.artistId)).toEqual([renamed!.id, renamed!.id]);
    expect(edited[0]!.albumId).toBe(edited[1]!.albumId);
    expect((await catalog.findItem("album", edited[0]!.albumId!))!.artistId).toBe(renamed!.id);
    expect((await tallies(user.id)).artist).toEqual([{ id: renamed!.id, plays: 2 }]);
  });

  test("JSON round trips keep corrected album owners and explicit album removals", async () => {
    const user = await listener("corrected-export");
    const target = await listener("corrected-reimport");
    const releaseMbid = crypto.randomUUID();
    const albumArtist = `Export composer ${runId}`;
    const input = { ...song, albumArtist, releaseMbid, timestamp: AT };
    await service.scrobbleMany(user.id, [input, { ...input, timestamp: AT + 1 }], "import");
    const plays = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    await db.insert(albumReleases).values({ mbid: releaseMbid, albumId: plays[0]!.albumId!, createdAt: now() });
    await service.editScrobble(plays[0]!, { ...song, album: "Corrected release" });
    await service.editScrobble(plays[1]!, { ...song, album: "" });
    const response = await user.request("/api/me/export?format=json");
    const { rows } = await parseImportFile(new File([await response.text()], "scrobbles.json"));
    expect(rows[0]).toMatchObject({ album: "", noAlbum: true });
    expect(rows[1]).toMatchObject({ album: "Corrected release", albumArtist });
    expect(rows.every((row) => row.releaseMbid === undefined)).toBe(true);
    await service.scrobbleMany(target.id, rows, "import");
    const reimported = await db
      .select()
      .from(scrobbles)
      .where(eq(scrobbles.userId, target.id))
      .orderBy(scrobbles.playedAt);
    const corrected = await repo.findScrobble(user.id, plays[0]!.id);
    expect(reimported.map((play) => play.albumId)).toEqual([corrected!.albumId, null]);
  });

  test("verified releases reconcile history but leave personal album corrections alone", async () => {
    const user = await listener("release-reconcile");
    const releaseMbid = crypto.randomUUID();
    const input = {
      artist: `Release singer ${runId}`,
      track: "Theme",
      album: `Wrong ${runId}`,
      releaseMbid,
      timestamp: AT,
    };
    await service.scrobbleMany(user.id, [input], "import");
    const [original] = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id));
    expect(original!.sentReleaseMbid).toBe(releaseMbid);
    const catalog = await import("../catalog/repo");
    const target = await catalog.resolveTrack({
      artist: input.artist,
      track: "Another theme",
      album: `Verified ${runId}`,
    });
    await db.insert(albumReleases).values({ mbid: releaseMbid, albumId: target.albumId!, createdAt: now() });
    const admin = await import("../admin/catalogue.repo");
    const actor = { id: user.id, username: "release-test" };
    expect(
      await admin.reconcileAlbum(original!.albumId!, target.albumId!, actor, { action: "catalogue.reconcile" })
    ).toBe(1);
    const [moved] = await db.select().from(scrobbles).where(eq(scrobbles.id, original!.id));
    expect(moved!.albumId).toBe(target.albumId);
    expect(moved!.artistId).toBe(original!.artistId);
    expect(moved!.sentReleaseMbid).toBe(releaseMbid);
    await repo.refileScrobble(original!, {
      artistId: original!.artistId,
      trackId: original!.trackId,
      albumId: original!.albumId,
    });
    expect(
      await admin.reconcileAlbum(original!.albumId!, target.albumId!, actor, { action: "catalogue.reconcile" })
    ).toBe(0);
    expect(
      (await catalog.resolveTrack({ artist: input.artist, track: "Third theme", album: "Wrong again", releaseMbid }))
        .albumId
    ).toBe(target.albumId);
  });

  test("staff track merges deduplicate overlapping plays and keep distinct plays", async () => {
    const user = await listener("track-merge");
    const admin = await import("../admin/catalogue.repo");
    const input = { artist: song.artist, album: song.album, timestamp: AT };
    const [target, source] = await service.scrobbleMany(
      user.id,
      [
        { ...input, track: "Merge target (feat. Guest)" },
        { ...input, track: "Merge source (feat. Guest)" },
        { ...input, track: "Merge source (feat. Guest)", timestamp: AT + 1 },
      ],
      "import"
    );
    if (!target?.accepted || !source?.accepted) throw new Error("Could not create merge fixtures");
    const before = await tallies(user.id);
    await admin.merge("track", source.trackId, target.trackId, { id: user.id, username: "staff" }, () => ({
      action: "catalogue.merge",
    }));
    const plays = await db
      .select({ trackId: scrobbles.trackId, at: scrobbles.playedAt })
      .from(scrobbles)
      .where(eq(scrobbles.userId, user.id))
      .orderBy(scrobbles.playedAt);
    expect(plays).toEqual([
      { trackId: target.trackId, at: AT },
      { trackId: target.trackId, at: AT + 1 },
    ]);
    expect(await tallies(user.id)).toEqual({
      artist: before.artist.map((row) => ({ ...row, plays: 2 })),
      album: before.album.map((row) => ({ ...row, plays: 2 })),
      track: [{ id: target.trackId, plays: 2 }],
    });
  });

  test("staff can merge same-title albums under a new owner without changing performers", async () => {
    const user = await listener("album-queue");
    const admin = await import("../admin/catalogue.repo");
    const catalog = await import("../catalog/repo");
    const title = `Review ${runId}`;
    const inputs = [0, 1, 2].map((index) => ({
      artist: `Performer ${index} ${runId}`,
      track: "Theme",
      album: index === 2 ? `${title} (Jhankar)` : title,
      timestamp: AT + index,
    }));
    await service.scrobbleMany(user.id, inputs, "import");
    const before = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    const [target, source, edition] = before.map((play) => play.albumId!);
    const composer = await catalog.resolveTrack({ artist: `Composer ${runId}`, track: "Score" });
    const actor = { id: user.id, username: "review" };
    const groups = await admin.duplicateAlbumGroups(`%${runId}%`, { limit: 20, offset: 0 });
    expect(groups.map((group) => group.albums.map((album) => album.id))).toEqual([
      [target!, source!].sort((a, b) => a - b),
    ]);
    await expect(
      admin.mergeAlbumGroup(target!, [edition!], composer.artistId, actor, "Verified credits")
    ).rejects.toMatchObject({ status: 409 });
    expect(await admin.mergeAlbumGroup(target!, [source!], composer.artistId, actor, "Verified credits")).toEqual({
      merged: 1,
    });
    const after = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    expect(after.map((play) => play.albumId)).toEqual([target, target, edition]);
    expect(after.map((play) => play.artistId)).toEqual(before.map((play) => play.artistId));
    expect((await catalog.findItem("album", target!))?.artistId).toBe(composer.artistId);
    expect((await catalog.resolveTrack(inputs[0]!)).albumId).toBe(target);
    expect((await catalog.resolveTrack(inputs[1]!)).albumId).toBe(target);
    expect(await admin.duplicateAlbumGroups(`%${runId}%`, { limit: 20, offset: 0 })).toHaveLength(0);

    const oldMergeTitle = `${title} legacy`;
    const legacy = await Promise.all(
      inputs.slice(0, 2).map((input) => catalog.resolveTrack({ ...input, album: oldMergeTitle }))
    );
    const legacyTarget = legacy[0]!.albumId!;
    await admin.merge("album", legacy[1]!.albumId!, legacyTarget, actor, () => ({ action: "catalogue.merge" }));
    const legacyQueue = await admin.duplicateAlbumGroups(`%${runId}% legacy`, { limit: 20, offset: 0 });
    expect(legacyQueue.map((group) => group.albums.map((album) => album.id))).toEqual([[legacyTarget]]);
    expect(await admin.mergeAlbumGroup(legacyTarget, [], composer.artistId, actor, "Verified credits")).toEqual({
      merged: 0,
    });
    expect((await catalog.findItem("album", legacyTarget))?.artistId).toBe(composer.artistId);
  });

  test("an album carried over from the last song never becomes another song's own album", async () => {
    const user = await listener("carried");
    const tag = randomBytes(6).toString("hex");
    const album = `Carried ${tag}`;
    const own = { artist: `Owner ${tag}`, track: "Song", album };
    const video = { artist: `Uploader ${tag}`, track: "Video" };
    const other = { artist: `Uploader ${tag}`, track: "Other video" };
    const mainAlbum = async (title: string) => {
      const [row] = await db
        .select({ albumId: tracks.albumId })
        .from(tracks)
        .innerJoin(artists, eq(artists.id, tracks.artistId))
        .where(and(eq(tracks.title, title), eq(artists.name, title === "Song" ? own.artist : video.artist)));
      return row!.albumId;
    };
    const start = now() - 3000;
    await service.scrobbleMany(user.id, [{ ...own, timestamp: start }], "api:test");
    await service.setNowPlaying(user.id, { ...video, album });
    expect(await mainAlbum("Video")).toBeNull();
    await service.scrobbleMany(user.id, [{ ...video, album, timestamp: start + 300 }], "api:test");
    await service.scrobbleMany(user.id, [{ ...other, album, timestamp: start + 600 }], "api:test");
    await service.scrobbleMany(user.id, [{ ...video, timestamp: start + 900 }], "api:test");
    expect(await mainAlbum("Song")).not.toBeNull();
    expect(await mainAlbum("Video")).toBeNull();
    expect(await mainAlbum("Other video")).toBeNull();
    const plays = await db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
    expect(plays.map((play) => play.albumId === null)).toEqual([false, false, false, true]);
  });

  test.each(["edit", "bulk edit", "delete", "bulk delete"])(
    "removing a made-up album by %s stops later plays landing on it",
    async (how) => {
      const user = await listener(`unstick-${how.replace(" ", "-")}`);
      const input = { artist: `Unstick ${how} ${runId}`, track: "Song" };
      const start = now() - 3000;
      await service.scrobbleMany(user.id, [{ ...input, album: "Made up", timestamp: start }], "api:test");
      const played = () => db.select().from(scrobbles).where(eq(scrobbles.userId, user.id)).orderBy(scrobbles.playedAt);
      const [play] = await played();
      expect(play!.albumId).not.toBeNull();
      const path = `/api/scrobble/${play!.id}`;
      if (how === "edit") await json(await user.request(path, "PATCH", { ...input, album: "" }));
      else if (how === "bulk edit") {
        await json(await user.request(path, "PATCH", { scope: "album", artist: input.artist, album: "" }));
      } else if (how === "delete") await json(await user.request(path, "DELETE"));
      else await repo.deleteScrobblesBy(user.id, "album", play!.albumId!);
      await service.scrobbleMany(user.id, [{ ...input, timestamp: start + 300 }], "api:test");
      expect((await played()).at(-1)!.albumId).toBeNull();
    }
  );

  test("inferred album cleanup keeps mapped albums and detaches tracks from unused albums", async () => {
    const catalog = await import("../catalog/repo");
    const admin = await import("../admin/catalogue.repo");
    const artist = `Cleanup ${runId}`;
    const unused = await catalog.resolveTrack({ artist, track: "Unused theme", album: "Unused" });
    const verified = await catalog.resolveTrack({ artist, track: "Verified theme", album: "Verified" });
    await db.update(albums).set({ createdAt: AT }).where(eq(albums.artistId, unused.artistId));
    await db.insert(albumReleases).values({ mbid: crypto.randomUUID(), albumId: verified.albumId!, createdAt: now() });
    const ids = (await admin.inferredAlbumOrphans(100)).map((album) => album.id);
    expect(ids).toContain(unused.albumId!);
    expect(ids).not.toContain(verified.albumId!);
    const actor = { id: null, username: "cleanup-test" };
    expect(
      await admin.deleteInferredAlbums([unused.albumId!, verified.albumId!], actor, { action: "catalogue.orphans" })
    ).toBe(1);
    const [track] = await db.select().from(tracks).where(eq(tracks.id, unused.trackId));
    expect(track?.albumId).toBeNull();
    expect(await catalog.findItem("album", verified.albumId!)).not.toBeNull();
  });

  test("public charts and listener rankings enforce eligibility while retaining personal history", async () => {
    const { topListeners } = await import("../catalog/repo");
    const { leaderPage } = await import("../home/repo");
    const { topListeners: lbTopListeners } = await import("../listenbrainz/repo");
    const at = now() - 300;
    const established = await listener("chart-established");
    const verified = await listener("chart-verified", { registeredAt: at - 2 * 86_400, emailVerifiedAt: at });
    const privateUser = await listener("chart-private", { privateListening: true });
    const newVerified = await listener("chart-fresh", { registeredAt: at, emailVerifiedAt: at });
    const newUnverified = await listener("chart-pending", { registeredAt: at - 2 * 86_400 });
    const suspended = await listener("chart-suspended");
    const banned = await listener("chart-banned");
    const people = [established, verified, privateUser, newVerified, newUnverified, suspended, banned];
    const input = { ...song, artist: `Chart eligibility ${runId}`, timestamp: at, duration: 210 };
    const results: Extract<ScrobbleResult, { accepted: true }>[] = [];
    for (const person of people) {
      const [result] = await service.scrobbleMany(person.id, [input], "import");
      if (!result.accepted) throw new Error(result.reason);
      results.push(result);
      await repo.setLoved(person.id, result.trackId, true);
    }
    await db.update(users).set({ suspended: true }).where(eq(users.id, suspended.id));
    await db.update(users).set({ banned: true }).where(eq(users.id, banned.id));
    await db.update(users).set({ emailVerifiedAt: null }).where(eq(users.id, newUnverified.id));
    const [{ artistId, albumId, trackId }] = results;
    const window = { from: at - 60, to: at + 1 };
    const rankedIds = [established.id, verified.id];
    const fixtureIds = new Set(people.map(({ id }) => id));
    const fixtureRanks = (items: { id: number }[]) => items.map(({ id }) => id).filter((id) => fixtureIds.has(id));

    for (const range of [{}, window]) {
      const scope = { ...range, global: true, artistId };
      const [artists, albums, rankedTracks] = await Promise.all([
        repo.topArtists(scope),
        repo.topAlbums(scope),
        repo.topTracks(scope),
      ]);
      for (const page of [artists, albums, rankedTracks]) {
        expect(page.total).toBe(1);
        expect(page.items).toEqual([expect.objectContaining({ listeners: 3, playcount: 3 })]);
      }
      expect(await repo.topTracks(scope, 1, 1)).toEqual({ total: 1, items: [] });
    }
    for (const [kind, id] of [
      ["artist", artistId!],
      ["album", albumId!],
      ["track", trackId!],
    ] as const) {
      expect((await topListeners(kind, id, 20)).map((item) => item.id).sort((a, b) => a - b)).toEqual(rankedIds);
    }
    expect(await lbTopListeners(eq(scrobbles.trackId, trackId!), window.from, window.to, 20)).toMatchObject({
      people: 2,
      plays: 2,
    });
    for (const period of ["7day", "overall"] as const) {
      for (const board of ["scrobbles", "artists", "hours", "loves", "fans"] as const) {
        const { items } = await leaderPage(board, period, { page: 1, offset: 0, limit: 500 });
        expect(fixtureRanks(items).sort((a, b) => a - b)).toEqual(rankedIds);
      }
    }
    expect(await repo.topTracks({ userId: suspended.id })).toMatchObject({
      total: 1,
      items: [{ id: trackId, playcount: 1 }],
    });

    const [excluded] = await service.scrobbleMany(
      newVerified.id,
      [{ ...input, artist: `Pending chart eligibility ${runId}` }],
      "import"
    );
    if (!excluded.accepted) throw new Error(excluded.reason);
    const pending = { global: true, artistId: excluded.artistId };
    expect(await repo.topTracks(pending)).toEqual({ items: [], total: 0 });
    await db.update(tracks).set({ baseListeners: 2, basePlaycount: 4 }).where(eq(tracks.id, excluded.trackId!));
    expect(await repo.topTracks(pending)).toMatchObject({ total: 1, items: [{ listeners: 2, playcount: 4 }] });

    await db.update(users).set({ suspended: false }).where(eq(users.id, suspended.id));
    await db.update(users).set({ emailVerifiedAt: at }).where(eq(users.id, newUnverified.id));
    expect(await repo.topTracks({ global: true, artistId })).toMatchObject({
      items: [{ listeners: 5, playcount: 5 }],
    });
  });

  test("live listening quotas reject writes before filing and keep history imports available", async () => {
    const { charge } = await import("../kv");
    const user = await listener("live-budget");
    const play = { ...song, track: `Live budget ${runId}`, timestamp: AT };
    expect(await charge(`scrobble-plays:${user.id}`, 4999, 5000, 3600)).toBe(0);
    expect((await service.scrobbleMany(user.id, [play], "api:fixture"))[0].accepted).toBe(true);
    const next = { ...play, timestamp: AT + 180 };
    const response = await user.request("/api/scrobble", "POST", next);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    await expect(service.scrobbleMany(user.id, [next], "lb:fixture")).rejects.toMatchObject({ status: 429 });
    expect((await tallies(user.id)).track).toEqual([expect.objectContaining({ plays: 1 })]);
    const { drainRelayMirrors, relayMirrorStore } = await import("../listenbrainz/mirrors");
    const mirror = await relayMirrorStore.queue(user.id, {
      type: "single",
      listens: [{ ...next, client: "fixture", mbid: null }],
    });
    await relayMirrorStore.accept(mirror);
    await drainRelayMirrors();
    const [pending] = await db.select().from(relayMirrors).where(eq(relayMirrors.id, mirror));
    expect(pending).toMatchObject({ attempts: 0, failedAt: null, ready: true });
    expect(pending.nextAt).toBeGreaterThan(now());

    const [imported] = await service.scrobbleMany(user.id, [next], "import");
    expect(imported.accepted).toBe(true);

    expect(await charge(`nowplaying:${user.id}`, 120, 120, 60)).toBe(0);
    expect((await user.request("/api/nowplaying", "POST", play)).status).toBe(429);
    expect(await charge(`love:${user.id}`, 300, 300, 3600)).toBe(0);
    await expect(repo.setLoved(user.id, imported.trackId!, true)).rejects.toMatchObject({ status: 429 });
    expect(await db.select().from(lovedTracks).where(eq(lovedTracks.userId, user.id))).toEqual([]);
  });

  test("a scrobbling pause refuses live plays and now playing, keeps imports, and ends on time", async () => {
    const user = await listener("pause");
    const play = { ...song, track: `Paused ${runId}`, timestamp: AT };
    const pause = (body: unknown) => user.request("/api/me/scrobble-pause", "POST", body);
    await json(await pause({ pause: "forever" }), 400);
    expect(await json(await pause({ pause: "untilResumed" }))).toEqual({ scrobblesPausedUntil: 0 });

    expect((await service.scrobbleMany(user.id, [play], "api:fixture"))[0]).toMatchObject({
      accepted: false,
      reason: "Scrobbling is paused",
    });
    await json(await user.request("/api/nowplaying", "POST", play));
    expect(await db.select().from(nowPlaying).where(eq(nowPlaying.userId, user.id))).toEqual([]);
    expect((await service.scrobbleMany(user.id, [play], "import"))[0].accepted).toBe(true);

    const timed = await json<{ scrobblesPausedUntil: number }>(await pause({ pause: "hour" }));
    expect(timed.scrobblesPausedUntil).toBeGreaterThan(now() + 3590);
    await repo.pauseScrobbles(user.id, now() - 1);
    const later = { ...play, timestamp: AT + 300 };
    expect((await service.scrobbleMany(user.id, [later], "api:fixture"))[0].accepted).toBe(true);

    expect(await json(await pause({ pause: null }))).toEqual({ scrobblesPausedUntil: null });
    expect((await tallies(user.id)).track).toEqual([expect.objectContaining({ plays: 2 })]);
  });

  test("returns ranked recommendation albums for an artist with listens", async () => {
    const user = await listener("album-recs");
    const artist = `Album recommendations ${runId}`;
    await json(await user.request("/api/scrobble", "POST", { ...song, artist, timestamp: AT }));
    const { items } = await repo.topArtists({ userId: user.id });
    const [seed] = items;
    expect(seed?.name).toBe(artist);
    const albums = await repo.topAlbumsByArtist([seed!.id], 1);
    expect(albums.get(seed!.id)).toEqual([expect.objectContaining({ title: song.album, artist, image: null })]);
  });

  test("keeps all listens at a cursor's boundary second in either direction", async () => {
    const { handleListenBrainz } = await import("../listenbrainz/routes");
    const user = await listener("listen-pages");
    const middle = [song.track, "Second track", "Third track"];
    const rows = [
      { ...song, track: "Oldest", timestamp: AT - 1 },
      ...middle.map((track) => ({ ...song, track, timestamp: AT })),
      { ...song, track: "Newest", timestamp: AT + 1 },
    ];
    expect((await service.scrobbleMany(user.id, rows, "import")).every((r) => r.accepted)).toBe(true);

    const request = (min: number, cursor?: string) => {
      const url = new URL(`http://localhost/1/user/test-listen-pages-${runId}/listens`);
      url.searchParams.set("count", "2");
      if (min) url.searchParams.set("min_ts", String(min));
      if (cursor) url.searchParams.set("cursor", cursor);
      return handleListenBrainz(new Request(url.href));
    };
    const page = async (min: number, cursor?: string) => {
      const { payload } = await json<{
        payload: { count: number; listens: { track_metadata: { track_name: string } }[]; next_cursor?: string };
      }>(await request(min, cursor));
      return {
        count: payload.count,
        tracks: payload.listens.map((row) => row.track_metadata.track_name),
        next: payload.next_cursor,
      };
    };
    for (const [min, expected] of [
      [0, ["Newest", ...middle.toReversed(), "Oldest"]],
      [AT - 2, ["Oldest", ...middle, "Newest"]],
    ] as const) {
      const first = await page(min);
      expect(first.tracks).toEqual(expected.slice(0, 2));
      expect(first.count).toBe(2);
      expect(first.next).toMatch(/^\d+:\d+$/);
      const second = await page(min, first.next);
      expect(second.tracks).toEqual(expected.slice(2, 4));
      expect(second.count).toBe(2);
      expect(second.next).toMatch(/^\d+:\d+$/);
      const last = await page(min, second.next);
      expect(last).toEqual({ count: 1, tracks: expected.slice(4), next: undefined });
    }
    expect((await request(0, "invalid")).status).toBe(400);
  });

  test("resumes a large upload across chunks and safely replays already committed plays", async () => {
    const user = await listener("import");
    const first = Array.from({ length: IMPORT_CHUNK }, (_, i) => ({ ...song, timestamp: AT + i }));
    const last = { ...song, timestamp: AT + IMPORT_CHUNK };
    const tail = [{}, song, { ...song, timestamp: "invalid" }, { ...song, timestamp: 0.5 }, last];
    const total = first.length + tail.length;
    const { job } = await json<ImportState>(await user.request("/api/import", "POST", { total, source: "spotify" }));
    const path = `/api/import/${job!.id}`;
    await json(await user.request(`${path}/chunk`, "POST", { n: 0, rows: first }));
    await json(await user.request(`${path}/chunk`, "POST", { n: 0, rows: first }));
    await json(await user.request(`${path}/start`, "POST", {}), 400);
    await json(await user.request(`${path}/chunk`, "POST", { n: 1, rows: tail }));
    const [stored] = await db
      .select({ rows: importChunks.rows })
      .from(importChunks)
      .where(and(eq(importChunks.jobId, job!.id), eq(importChunks.n, 1)));
    expect(stored?.rows).toHaveLength(tail.length);
    for (let i = 0; i < 2; i++) {
      expect(await json(await user.request(`${path}/start`, "POST", {}))).toMatchObject({ job: { status: "queued" } });
    }

    // Model a restart after a write committed but before the worker saved its cursor.
    const replay = first.slice(0, 1000);
    expect((await service.scrobbleMany(user.id, replay, "import")).filter((r) => r.accepted)).toHaveLength(
      replay.length
    );
    for (let i = 0; i < 5; i++) {
      await runImportRound();
      const [saved] = await db.select().from(importJobs).where(eq(importJobs.id, job!.id));
      if (saved?.status === "done") break;
    }
    expect(await json(await user.request("/api/import"))).toMatchObject({
      job: { status: "done", done: total, accepted: first.length + 1 - replay.length },
    });
    expect(await json<ImportHistory>(await user.request("/api/import/history"))).toMatchObject({
      receipts: [
        {
          id: job!.id,
          source: "spotify",
          added: 1,
          duplicates: replay.length,
          rejected: 4,
          from: AT,
          to: last.timestamp,
          downloadable: 4,
        },
      ],
      next: null,
    });
    const download = await user.request(`${path}/rejected`);
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect(await json<ImportRejection[]>(download)).toHaveLength(4);
    const other = await listener("other-import");
    expect(await json<ImportHistory>(await other.request("/api/import/history"))).toEqual({ receipts: [], next: null });
    await json(await other.request(`${path}/rejected`), 404);
    expect(await db.select().from(importChunks).where(eq(importChunks.jobId, job!.id))).toEqual([]);
    expect(await repo.counts({ userId: user.id })).toMatchObject({ playcount: first.length + 1 });
    expect((await tallies(user.id)).track.map((r) => r.plays)).toEqual([first.length + 1]);
  }, 65_000);

  test("suspicion scoring that fails after the commit is retried and counts each play once", async () => {
    const { drainSuspicion } = await import("./suspicion");
    const user = await listener("suspicion");
    const recent = now() - 3600;
    const plays = Array.from({ length: 6 }, (_, i) => ({ ...song, duration: 240, timestamp: recent + i * 5 }));
    const check = `suspicion_fail_${runId}`;
    await pg.unsafe(`ALTER TABLE listening_suspicion ADD CONSTRAINT ${check} CHECK (user_id <> ${user.id})`);
    try {
      await service.scrobbleMany(user.id, plays, "web");
      await service.scrobbleMany(user.id, plays, "web");
    } finally {
      await pg.unsafe(`ALTER TABLE listening_suspicion DROP CONSTRAINT ${check}`);
    }
    const queued = await db.select().from(suspicionQueue).where(eq(suspicionQueue.userId, user.id));
    expect(queued).toHaveLength(6);
    expect(queued.every((q) => q.attempts === 1 && q.nextAt > now())).toBe(true);

    await db.update(suspicionQueue).set({ nextAt: 0 }).where(eq(suspicionQueue.userId, user.id));
    await drainSuspicion();
    const [scored] = await db.select().from(listeningSuspicion).where(eq(listeningSuspicion.userId, user.id));
    expect(scored!.score).toBeGreaterThan(0);
    expect(await db.select().from(suspicionQueue).where(eq(suspicionQueue.userId, user.id))).toEqual([]);

    await drainSuspicion();
    const [again] = await db.select().from(listeningSuspicion).where(eq(listeningSuspicion.userId, user.id));
    expect(again!.score).toBe(scored!.score);
  });

  test("old plays backfilled through a live API are not scored for suspicion", async () => {
    const user = await listener("backfill");
    const lastWeek = now() - 7 * 86_400;
    const plays = [AT, lastWeek].flatMap((start) =>
      Array.from({ length: 6 }, (_, i) => ({ ...song, duration: 240, timestamp: start + i * 5 }))
    );
    await service.scrobbleMany(user.id, plays, "lb:spotify-history");
    expect(await repo.recentTotal({ userId: user.id })).toBe(12);
    expect(await db.select().from(suspicionQueue).where(eq(suspicionQueue.userId, user.id))).toEqual([]);
    expect(await db.select().from(listeningSuspicion).where(eq(listeningSuspicion.userId, user.id))).toEqual([]);
  });

  test("skipped plays read from Spotify are neither scored nor shown as evidence", async () => {
    const { listeningPairs } = await import("./evidence");
    const user = await listener("spotify-skips");
    const recent = now() - 3600;
    const plays = Array.from({ length: 6 }, (_, i) => ({ ...song, duration: 240, timestamp: recent + i * 10 }));
    await service.scrobbleMany(user.id, plays, "spotify");
    expect(await repo.recentTotal({ userId: user.id })).toBe(6);
    expect(await db.select().from(suspicionQueue).where(eq(suspicionQueue.userId, user.id))).toEqual([]);
    expect(await db.select().from(listeningSuspicion).where(eq(listeningSuspicion.userId, user.id))).toEqual([]);
    expect(await listeningPairs(user.id, recent, now())).toEqual([]);

    await service.scrobbleMany(
      user.id,
      plays.map((play) => ({ ...play, timestamp: play.timestamp + 600 })),
      "web"
    );
    expect(await listeningPairs(user.id, recent, now())).toHaveLength(5);
  });

  test("a superseded import worker cannot commit after a new owner takes the lease", async () => {
    const { takeFence } = await import("../leases");
    const { LeaseLost } = await import("../kv");
    const user = await listener("fenced");
    const [job] = await db
      .insert(importJobs)
      .values({ userId: user.id, kind: "scrobbles", status: "queued", total: 1, createdAt: now(), updatedAt: now() })
      .returning({ id: importJobs.id });
    await db.insert(importChunks).values({ jobId: job!.id, n: 0, rows: [{ ...song, timestamp: AT }] });
    const name = `imports-${runId}`;
    const superseded = await takeFence(name);
    const current = await takeFence(name);

    let error: unknown;
    await runImportRound(undefined, superseded).catch((e) => (error = e));
    expect(error).toBeInstanceOf(LeaseLost);
    expect(await repo.recentTotal({ userId: user.id })).toBe(0);
    const [untouched] = await db.select().from(importJobs).where(eq(importJobs.id, job!.id));
    expect(untouched).toMatchObject({ status: "queued", done: 0, failures: 0 });

    await runImportRound(undefined, current);
    expect(await repo.recentTotal({ userId: user.id })).toBe(1);
  });

  test("rolls back file import data when its progress checkpoint fails", async () => {
    const user = await listener("checkpoint");
    const [job] = await db
      .insert(importJobs)
      .values({ userId: user.id, kind: "scrobbles", status: "queued", total: 1, createdAt: now(), updatedAt: now() })
      .returning({ id: importJobs.id });
    await db.insert(importChunks).values({ jobId: job!.id, n: 0, rows: [{ ...song, timestamp: AT }] });
    const check = `import_checkpoint_${runId}`;
    await pg.unsafe(`ALTER TABLE import_jobs ADD CONSTRAINT ${check} CHECK (id <> ${job!.id} OR done = 0)`);
    try {
      await runImportRound();
      expect(await repo.recentTotal({ userId: user.id })).toBe(0);
      const [pending] = await db.select().from(importJobs).where(eq(importJobs.id, job!.id));
      expect(pending).toMatchObject({ cursor: 0, done: 0, accepted: 0, failures: 1 });
    } finally {
      await pg.unsafe(`ALTER TABLE import_jobs DROP CONSTRAINT ${check}`);
    }
    await runImportRound();
    expect(await repo.recentTotal({ userId: user.id })).toBe(1);
    await runImportRound();
    expect(await json(await user.request("/api/import"))).toMatchObject({
      job: { status: "done", done: 1, accepted: 1 },
    });
  });

  test("repairs album drift and offsetting track tally errors", async () => {
    const user = await listener("tally-repair");
    await service.scrobbleMany(
      user.id,
      [0, 1, 2, 3].map((i) => ({
        ...song,
        track: i < 2 ? "First tally track" : "Second tally track",
        timestamp: AT + i,
      })),
      "import"
    );
    const before = await tallies(user.id);
    const [first, second] = before.track;
    await db
      .update(userTracks)
      .set({ plays: 1 })
      .where(and(eq(userTracks.userId, user.id), eq(userTracks.trackId, first!.id)));
    await db
      .update(userTracks)
      .set({ plays: 3 })
      .where(and(eq(userTracks.userId, user.id), eq(userTracks.trackId, second!.id)));
    await db.update(userAlbums).set({ plays: 1 }).where(eq(userAlbums.userId, user.id));
    await repo.verifyTallies();
    const after = await tallies(user.id);
    expect(after.album).toEqual(before.album);
    expect(after.track).toHaveLength(before.track.length);
    expect(after.track).toEqual(expect.arrayContaining(before.track));
  });

  test("restores ListenBrainz feedback that precedes its play mapping in another slice", async () => {
    const user = await listener("early-feedback");
    const recordingMbid = crypto.randomUUID();
    const [job] = await db
      .insert(importJobs)
      .values({ userId: user.id, kind: "listenbrainz", status: "queued", total: 2, createdAt: now(), updatedAt: now() })
      .returning({ id: importJobs.id });
    await db.insert(importChunks).values([
      { jobId: job!.id, n: 0, rows: [{ artist: "", track: "", album: "", score: 1, recordingMbid, timestamp: AT }] },
      { jobId: job!.id, n: 1, rows: [{ ...song, recordingMbid, timestamp: AT + 1 }] },
    ]);
    for (let i = 0; i < 3; i++) await runImportRound();
    expect(await json(await user.request("/api/import"))).toMatchObject({
      job: { status: "done", done: 2, accepted: 2 },
    });
    expect(await db.select().from(lovedTracks).where(eq(lovedTracks.userId, user.id))).toMatchObject([
      { createdAt: AT },
    ]);
    expect(await db.select().from(importFeedback).where(eq(importFeedback.jobId, job!.id))).toEqual([]);
    expect(await db.select().from(importRecordings).where(eq(importRecordings.jobId, job!.id))).toEqual([]);
    expect(await db.select().from(recordingMbids).where(eq(recordingMbids.mbid, recordingMbid))).toEqual([]);
  });

  test("fails an incomplete staged import instead of proceeding to loved tracks", async () => {
    const user = await listener("missing-chunk");
    await db.insert(importJobs).values({
      userId: user.id,
      kind: "scrobbles",
      status: "queued",
      total: 3,
      done: 2,
      failures: 29,
      thenLoved: true,
      createdAt: now(),
      updatedAt: now(),
    });

    await runImportRound();
    expect(await json(await user.request("/api/import"))).toMatchObject({
      job: { status: "failed", done: 2, total: 3 },
    });
  });

  test("keeps importing file rows while a Last.fm page is waiting", async () => {
    const remote = await listener("slow-remote");
    const local = await listener("local-lane");
    await db.insert(importJobs).values({
      userId: remote.id,
      kind: "lastfm",
      status: "queued",
      lastfmUser: "fixture-remote",
      createdAt: now() - 1,
      updatedAt: now() - 1,
    });
    const [job] = await db
      .insert(importJobs)
      .values({ userId: local.id, kind: "scrobbles", status: "queued", total: 1, createdAt: now(), updatedAt: now() })
      .returning({ id: importJobs.id });
    await db.insert(importChunks).values({ jobId: job!.id, n: 0, rows: [{ ...song, timestamp: AT }] });

    const started = Promise.withResolvers<void>();
    const page = Promise.withResolvers<Response>();
    const original = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async () => {
        started.resolve();
        return page.promise;
      },
      { preconnect: original.preconnect }
    );
    const round = runImportRound();
    try {
      await started.promise;
      const until = Date.now() + 3_000;
      let done = 0;
      while (!done && Date.now() < until) {
        const [localJob] = await db
          .select({ done: importJobs.done })
          .from(importJobs)
          .where(eq(importJobs.id, job!.id));
        done = localJob?.done ?? 0;
        if (!done) await Bun.sleep(25);
      }
      expect(done).toBe(1);
    } finally {
      page.resolve(Response.json({ recenttracks: { track: [], "@attr": { totalPages: "0", total: "0" } } }));
      await round;
      globalThis.fetch = original;
    }
  }, 10_000);

  test("fetches Last.fm pages concurrently and continues after a nonfinal page with no eligible plays", async () => {
    const user = await listener("lastfm");
    await db.insert(importJobs).values({
      userId: user.id,
      kind: "lastfm",
      status: "queued",
      lastfmUser: `fixture-${runId}`,
      lastfmTo: AT + 10,
      createdAt: now(),
      updatedAt: now(),
    });
    const original = globalThis.fetch;
    const requested: number[] = [];
    let inFlight = 0;
    let peak = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.searchParams.get("method") !== "user.getrecenttracks") {
        return Response.json({ lovedtracks: { track: [], "@attr": { totalPages: "0", total: "0" } } });
      }
      const page = Number(url.searchParams.get("page"));
      requested.push(page);
      inFlight++;
      peak = Math.max(peak, inFlight);
      await Bun.sleep(20);
      inFlight--;
      return Response.json({
        recenttracks: {
          track: [
            {
              name: `Track ${page}`,
              artist: { "#text": song.artist },
              album: { "#text": song.album },
              ...(page === 2 ? { "@attr": { nowplaying: "true" } } : { date: { uts: String(AT + page) } }),
            },
          ],
          "@attr": { totalPages: "6", total: "6" },
        },
      });
    }) as typeof fetch;
    try {
      for (let i = 0; i < 4; i++) await runImportRound();
    } finally {
      globalThis.fetch = original;
    }
    expect(peak).toBeGreaterThan(1);
    expect(requested).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await json(await user.request("/api/import"))).toMatchObject({
      job: { status: "done", done: 5, accepted: 5 },
    });
    expect(await repo.counts({ userId: user.id })).toMatchObject({ playcount: 5 });
  }, 30_000);

  test("rolls back a failed second correction batch, then resolves collisions and updates tallies", async () => {
    const user = await listener("correction");
    const replacement = { artist: `${song.artist} corrected`, album: "New album", track: "New title" };
    const inputs = Array.from({ length: 1001 }, (_, i) => ({ ...song, timestamp: AT + i }));
    const [first] = await service.scrobbleMany(user.id, inputs, "import");
    const [collision] = await service.scrobbleMany(user.id, [{ ...replacement, timestamp: AT }], "import");
    if (!first?.accepted || !collision?.accepted || collision.albumId === null) {
      throw new Error("Correction fixture was not filed");
    }
    const before = await tallies(user.id);
    const patch = { ...replacement, scope: "track" };

    const constraint = `correction_${runId}`;
    const src = await repo.findScrobble(user.id, first.id);
    if (!src) throw new Error("Source play was not filed");
    await pg.unsafe(`ALTER TABLE scrobbles ADD CONSTRAINT ${constraint} CHECK (
      NOT (user_id = ${user.id} AND played_at = ${AT + 1000} AND track_id = ${collision.trackId})
    )`);
    try {
      await expect(service.editScrobbles(src, "track", replacement)).rejects.toMatchObject({
        cause: { code: "23514", constraint_name: constraint },
      });
    } finally {
      await pg`ALTER TABLE scrobbles DROP CONSTRAINT ${pg(constraint)}`;
    }
    expect(await repo.findScrobble(user.id, first.id)).toMatchObject({
      trackId: first.trackId,
      albumId: first.albumId,
    });
    expect(await repo.findScrobble(user.id, collision.id)).not.toBeNull();
    expect(await repo.counts({ userId: user.id })).toMatchObject({ playcount: 1002 });
    expect(await tallies(user.id)).toEqual(before);

    expect(await json(await user.request(`/api/scrobble/${first.id}`, "PATCH", patch))).toMatchObject({
      changed: 1001,
    });
    expect(await repo.findScrobble(user.id, collision.id)).toBeNull();
    expect(await tallies(user.id)).toEqual({
      artist: [{ id: collision.artistId, plays: 1001 }],
      album: [{ id: collision.albumId, plays: 1001 }],
      track: [{ id: collision.trackId, plays: 1001 }],
    });
    await json(await user.request(`/api/scrobble/${first.id}`, "DELETE"));
    expect(await repo.counts({ userId: user.id })).toMatchObject({ playcount: 1000 });
    expect((await tallies(user.id)).track).toEqual([{ id: collision.trackId, plays: 1000 }]);
  }, 30_000);

  test("ranks each blast year from one set-based pass", async () => {
    const user = await listener("blasts");
    const clock = { name: null, minutes: 0 };
    const today = new Date(now() * 1000);
    const centreYear = today.getUTCFullYear();
    const at = (year: number) => Date.UTC(year, today.getUTCMonth(), today.getUTCDate(), 12) / 1000;
    const a = { artist: `Blast A ${runId}`, track: "A" };
    const b = { artist: `Blast B ${runId}`, track: "B" };
    const c = { artist: `Blast C ${runId}`, track: "C" };
    await service.scrobbleMany(
      user.id,
      [
        { ...a, timestamp: at(centreYear - 1) },
        { ...a, timestamp: at(centreYear - 1) + 1 },
        { ...b, timestamp: at(centreYear - 1) + 2 },
        { ...c, timestamp: at(centreYear - 2) },
      ],
      "import"
    );

    const result = await service.blasts(user.id, 0, clock);
    expect(result.years.map((year) => year.year)).toEqual([centreYear - 1, centreYear - 2]);
    expect(result.years[0]!.playcount).toBe(3);
    expect(result.years[0]!.topArtists.map((artist) => artist.name)).toEqual([a.artist, b.artist]);
    expect(result.years[0]!.topTracks.map((track) => track.title)).toEqual(["A", "B"]);
    expect(result.years[1]!.playcount).toBe(1);
    expect(result.years[1]!.topArtists.map((artist) => artist.name)).toEqual([c.artist]);
    expect(result.years[1]!.topTracks.map((track) => track.title)).toEqual(["C"]);
  });

  test("combines inclusive UTC dates with the recorded artist in CSV and JSON exports", async () => {
    const user = await listener("filtered-export");
    const day = Date.UTC(2024, 0, 1) / 1000;
    const end = day + 86_400;
    await service.scrobbleMany(
      user.id,
      [
        { ...song, timestamp: day - 1 },
        { ...song, timestamp: day },
        { ...song, artist: `${song.artist} other`, timestamp: day + 1 },
        { ...song, timestamp: end - 1 },
        { ...song, timestamp: end },
      ],
      "import"
    );

    const query = new URLSearchParams({ from: "2024-01-01", to: "2024-01-01", artist: song.artist.toUpperCase() });
    for (const format of ["csv", "json"]) {
      const response = await user.request(`/api/me/export?${query}&format=${format}`);
      expect(response.status).toBe(200);
      const parsed = await parseImportFile(new File([await response.text()], `scrobbles.${format}`));
      expect(parsed).toEqual({
        kind: "scrobbles",
        rows: [
          { ...song, timestamp: end - 1 },
          { ...song, timestamp: day },
        ],
      });
    }
  });

  test("streams CSV and JSON through a shared-second page boundary and reimports both formats", async () => {
    const user = await listener("export");
    const rows = Array.from({ length: 4999 }, (_, i) => ({ ...song, timestamp: AT + i + 1 }));
    rows.push({ ...song, timestamp: AT });
    rows.push({ ...song, album: "", track: "Track without an album", timestamp: AT });
    rows.push({ ...song, timestamp: AT - 1 });
    const filed = await service.scrobbleMany(user.id, rows, "import");
    expect(filed.every((r) => r.accepted)).toBe(true);
    const expected = rows.toReversed();
    expected.sort((a, b) => b.timestamp - a.timestamp);
    const sizes = [];
    for await (const page of repo.exportScrobbles(user.id)) sizes.push(page.length);
    expect(sizes).toEqual([5000, 2]);

    for (const format of ["csv", "json"]) {
      const response = await user.request(`/api/me/export?format=${format}`);
      expect(response.status).toBe(200);
      const parsed = await parseImportFile(new File([await response.text()], `scrobbles.${format}`));
      expect(parsed).toEqual({ kind: "scrobbles", rows: expected });
      const target = await listener(`roundtrip-${format}`);
      const accepted = await service.scrobbleMany(target.id, parsed.rows, "import");
      expect(accepted.every((r) => r.accepted)).toBe(true);
      const actual = [];
      for await (const page of repo.exportScrobbles(target.id)) actual.push(...page);
      const normalized = actual.map((r) => ({ ...r, album: r.album ?? "" }));
      const byTimeAndTrack = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        b.timestamp - a.timestamp || a.track.localeCompare(b.track);
      expect(normalized.sort(byTimeAndTrack)).toEqual(expected.toSorted(byTimeAndTrack));
    }

    await service.importLoved(user.id, [{ ...song, timestamp: AT }]);
    const loved = await user.request("/api/me/export?what=loved");
    expect(loved.status).toBe(200);
    const parsed = await parseImportFile(new File([await loved.text()], "export-loved.json"));
    expect(parsed).toMatchObject({ kind: "loved", rows: [{ artist: song.artist, track: song.track, timestamp: AT }] });
    const target = await listener("loved");
    expect(await service.importLoved(target.id, parsed.rows)).toBe(1);
    expect(await service.importLoved(target.id, parsed.rows)).toBe(0);
    const copy = await target.request("/api/me/export?what=loved");
    expect(await json(copy)).toEqual(parsed.rows.map((row) => ({ ...row, album: row.album || null })));
  }, 90_000);

  test("opening a long chart period reads the chart built ahead of time", async () => {
    const { getJson, setJson } = await import("../kv");
    const { range } = await import("./period");
    await repo.warmSiteCharts();
    for (const [period, days] of [
      ["3month", 90],
      ["6month", 180],
      ["12month", 365],
    ] as const) {
      for (const kind of ["artists", "albums", "tracks"] as const) {
        const key = `site:v4:${kind}:500:last${days * 1440}`;
        const built = await getJson<{ at: number; list: { items: unknown[]; total: number } }>(key);
        expect(built).not.toBeNull();
        await setJson(key, { at: built!.at, list: { items: [], total: 4_321 } }, 60_000);
        const [from, to] = range(new URLSearchParams({ period }));
        expect((await repo.siteTop(kind, { from, to }, 10)).total).toBe(4_321);
      }
    }
  });

  test("plays sent under a merged or differently hyphenated name reach the same artist", async () => {
    const { merge } = await import("../admin/catalogue.repo");
    const { findArtist, findTrack } = await import("../catalog/repo");
    const user = await listener("folds");
    const play = (artist: string, track: string, timestamp: number) =>
      service.scrobbleMany(user.id, [{ artist, track, timestamp }], "import");
    await play("きくおTest", "Love Me", AT);
    await play("KikuoTest", "Love Me", AT + 1);
    const target = (await findArtist("きくおTest"))!;
    const source = (await findArtist("KikuoTest"))!;
    expect(source.id).not.toBe(target.id);
    await merge("artist", source.id, target.id, { id: user.id, username: "folds" }, () => ({
      action: "catalogue.merge",
    }));

    await play("KikuoTest", "Another Song", AT + 2);
    await service.scrobbleMany(
      user.id,
      [{ artist: "Someone", track: "Duet (feat. KikuoTest)", timestamp: AT + 3 }],
      "import"
    );
    expect((await findArtist("KikuoTest"))?.id).toBe(target.id);
    expect((await findTrack("KikuoTest", "Another Song"))?.artistId).toBe(target.id);
    const plays = new Map((await tallies(user.id)).artist.map((row) => [row.id, row.plays]));
    expect(plays.get(target.id)).toBe(4);

    await play("Fold-Z", "One", AT + 4);
    await play("Fold\u2010Z", "Two", AT + 5);
    await play("Fold\u2013Z", "Three", AT + 6);
    const hyphenated = (await findArtist("Fold\u2010Z"))!;
    expect(hyphenated.name).toBe("Fold-Z");
    expect((await tallies(user.id)).artist).toContainEqual({ id: hyphenated.id, plays: 3 });
  });

  test("a play that names the album artist brings the song's earlier plays onto that album", async () => {
    const { findAlbum, findTrack } = await import("../catalog/repo");
    const { requireAlbum } = await import("../catalog/service");
    const user = await listener("retagged");
    const other = await listener("untagged");
    const play = (id: number, timestamp: number, fields = {}) =>
      service.scrobbleMany(
        id,
        [{ artist: "Retag Singer", track: "Title Song", album: "Retag Hits", timestamp, ...fields }],
        "api:test"
      );
    await play(user.id, AT);
    await play(user.id, AT + 300);
    await play(other.id, AT);
    const guess = (await findAlbum("Retag Singer", "Retag Hits"))!;
    expect((await tallies(user.id)).album).toEqual([{ id: guess.id, plays: 2 }]);

    await play(user.id, AT + 600, { albumArtist: "Retag Composer" });
    const album = (await findAlbum("Retag Composer", "Retag Hits"))!;
    expect((await tallies(user.id)).album).toEqual([{ id: album.id, plays: 3 }]);
    expect((await tallies(other.id)).album).toEqual([{ id: guess.id, plays: 1 }]);
    expect((await findTrack("Retag Singer", "Title Song"))?.albumId).toBe(album.id);
    const recent = await repo.recentWithArt({ userId: user.id }, 5, 0);
    expect(recent.items.map((row) => row.albumArtist)).toEqual(Array(3).fill("Retag Composer"));

    await play(other.id, AT + 300);
    expect((await tallies(other.id)).album).toContainEqual({ id: album.id, plays: 1 });

    const own = { artist: "Retag Band", track: "Single", album: "Retag Band Album" };
    await play(user.id, AT + 900, { ...own, albumArtist: "Retag Band" });
    await play(user.id, AT + 1200, { ...own, albumArtist: "Various Retags" });
    const real = (await findAlbum("Retag Band", "Retag Band Album"))!;
    expect((await findTrack("Retag Band", "Single"))?.albumId).toBe(real.id);
    expect((await tallies(user.id)).album).toContainEqual({ id: real.id, plays: 1 });

    await play(user.id, AT + 1500, {
      artist: "Retag Guest",
      track: "Duet",
      album: "Film",
      albumArtist: "Retag Composer",
    });
    const film = (await findAlbum("Retag Composer", "Film"))!;
    expect((await requireAlbum("Retag Guest", "Film")).id).toBe(film.id);
    await expect(requireAlbum("Retag Band", "Film")).rejects.toThrow();

    const { merge } = await import("../admin/catalogue.repo");
    const joined = { artist: "Retag Lead", track: "Joined", album: "Joined Film" };
    await play(user.id, AT + 1800, joined);
    await play(user.id, AT + 2100, { artist: "Retag Second", track: "Other", album: "Joined Film" });
    const kept = (await findAlbum("Retag Lead", "Joined Film"))!;
    const split = (await findAlbum("Retag Second", "Joined Film"))!;
    await merge("album", split.id, kept.id, { id: user.id, username: "retagged" }, () => ({
      action: "catalogue.merge",
    }));
    await play(user.id, AT + 2400, { ...joined, albumArtist: "Retag Lead & Co" });
    expect((await findTrack("Retag Lead", "Joined"))?.albumId).toBe(kept.id);
    expect((await tallies(user.id)).album).toContainEqual({ id: kept.id, plays: 2 });
  });
});
