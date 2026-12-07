import { need } from "../guards";
import { bad, bool, int, missing, oneOf, paging, Router, throttle } from "../http";
import { range } from "../listening/period";
import { chartsOverview } from "./charts-overview";
import { counts, firstScrobble, friendPlays, SITE_MAX_DEPTH, siteTop, topAlbumsByArtist } from "../listening/repo";
import { requireItem } from "../catalog/service";
import { isDislikeKind } from "../recommend/dislikes";
import { dismissedRecommendations, setDislike } from "../recommend/repo";
import { feedback, recommendations, recommendedArtists, type Feedback } from "../recommend/service";
import { listEvents } from "../events/repo";
import { getJson, setJson } from "../kv";
import { now } from "../util";
import * as repo from "./repo";
import {
  LEADER_BOARDS,
  LEADER_PERIODS,
  type Charts,
  type ChartsOverview,
  type FriendActivity,
  type Friends,
  type Home,
  type Leaderboard,
  type LeaderPage,
  type Recommended,
} from "../../shared/home";
import type { DismissedRecommendations } from "../../shared/recommend";
import { wantCovers } from "../metadata/wanted";

export const router = new Router();

const WEEK = 7 * 86400;
const playedAt = (f: FriendActivity) => ("playedAt" in f.track ? f.track.playedAt : 0);

const BUSY_KEY = "home:week-listeners:v2";
const BUSY_FOR = 120_000;
let counting: Promise<number> | undefined;

function weekListeners(): Promise<number> {
  if (!counting) {
    counting = (async () => {
      const cached = await getJson<number>(BUSY_KEY);
      if (cached !== null) return cached;
      const { listeners } = await counts({ from: now() - WEEK, global: true });
      await setJson(BUSY_KEY, listeners, BUSY_FOR);
      return listeners;
    })().finally(() => {
      counting = undefined;
    });
  }
  return counting;
}

function chartPaging(q: URLSearchParams, limit?: number) {
  const pg = paging(q, limit);
  if (pg.offset >= SITE_MAX_DEPTH) bad("invalidRange", { range: String(pg.page) });
  return pg;
}

function chartRange(q: URLSearchParams) {
  const [from, to] = range(new URLSearchParams({ period: q.get("period") ?? "overall" }));
  return [Math.floor(from / 60) * 60, to] as const;
}

router.get<Charts>("/api/charts", async (c) => {
  const pg = chartPaging(c.q);
  const [from, to] = chartRange(c.q);
  if (c.q.get("kind") === "tags") {
    const items = await repo.tagChart(Math.min(pg.limit, SITE_MAX_DEPTH - pg.offset), pg.offset);
    return { items, total: Math.min(await repo.usedTagCount(), SITE_MAX_DEPTH), ...pg };
  }
  const kind = oneOf(c.q.get("kind"), ["artists", "albums", "tracks"]) ?? bad("kindArtistsAlbumsTracksTags");
  const top = await siteTop(kind, { from, to, viewerId: c.user?.id }, pg.limit, pg.offset);
  return { ...top, ...pg };
});

router.get<ChartsOverview>(
  "/api/charts/overview",
  async (c) => {
    const [from, to] = chartRange(c.q);
    return chartsOverview(from, to, chartPaging(c.q, 10), c.user?.id);
  },
  { edgeMaxAge: 30 }
);

const FRIEND_FEED = 50;

// Those playing now first, then the most recent.
async function friendActivity(viewerId: number): Promise<FriendActivity[]> {
  const followees = await repo.openFollowees(viewerId);
  const plays = await friendPlays(followees.map((user) => user.id));
  const out = followees.flatMap((user): FriendActivity[] => {
    const play = plays.get(user.id);
    return play ? [{ user, ...play }] : [];
  });
  return out
    .sort((a, b) => {
      return Number(b.nowPlaying) - Number(a.nowPlaying) || playedAt(b) - playedAt(a);
    })
    .slice(0, FRIEND_FEED);
}

router.get<Friends>("/api/home/friends", async (c) => ({ items: await friendActivity(need(c).id) }));

router.get<Home>(
  "/api/home",
  async (c) => {
    const viewerId = c.user?.id;
    // "This week" needs enough recent listening to mean something; otherwise show the all-time lists.
    const since = now() - WEEK;
    const viewer = viewerId
      ? Promise.all([
          repo.friendLoves(viewerId, 8).then((rows) => wantCovers(rows, (r) => r.id)),
          repo.weekTotals(viewerId, since, since - WEEK),
        ])
      : null;
    const [listeners, viewerData, tags, events, stats] = await Promise.all([
      weekListeners(),
      viewer,
      repo.popularTags(18),
      repo.upcomingEvents(now(), viewerId, 4),
      repo.siteTotals(),
    ]);
    const busy = listeners >= 3;
    const week = busy ? since : undefined;
    const [trendingArtists, trendingTracks, trendingAlbums] = await Promise.all([
      siteTop("artists", { from: week }, 12),
      siteTop("tracks", { from: week, viewerId }, 10),
      siteTop("albums", { from: week }, 6),
    ]);
    const out: Home = {
      trendingPeriod: busy ? "week" : "overall",
      trendingArtists: trendingArtists.items,
      trendingTracks: trendingTracks.items,
      trendingAlbums: trendingAlbums.items,
      tags,
      events,
      stats,
    };
    if (viewerData) {
      out.friendLoves = viewerData[0];
      out.week = viewerData[1];
    }
    return out;
  },
  { edgeMaxAge: 30 }
);

const PAYLOAD_FOR = 60_000;
const PAYLOAD_JITTER = 10_000;
const PAYLOADS = 1_000;
type RecommendedPayload = Omit<Recommended, "listened">;
const payloads = new Map<number, { stamp: string; until: number; v: Promise<RecommendedPayload> }>();

async function loadRecommended(userId: number, fb: Feedback): Promise<RecommendedPayload> {
  const artists = await recommendedArtists(userId, 30);
  const shown = artists.slice(0, 18);
  // what they play most, or what is being recommended to them, is on the bill
  const [{ artists: picked, tracks }, events, tops] = await Promise.all([
    recommendations(userId, userId, 30, 30, fb),
    listEvents({ from: now(), fanOf: userId, alsoFanOf: artists.map((a) => a.id) }, userId, "asc", 20),
    topAlbumsByArtist(
      shown.map((a) => a.id),
      4
    ),
  ]);
  // each artist's best album they haven't waved away, so a dismissal makes room for the next one
  const albums = shown.flatMap((a): Recommended["albums"] => {
    const album = tops.get(a.id)?.find((x) => !fb.albums.has(x.id));
    if (!album) return [];
    if (!a.reason) return [album];
    return [{ ...album, reason: { kind: "recommendedArtist" as const, artist: a.name, reason: a.reason } }];
  });
  return { artists: picked, tracks, albums, events };
}

function recommendedPayload(userId: number, fb: Feedback): Promise<RecommendedPayload> {
  const cached = payloads.get(userId);
  if (cached && cached.stamp === fb.stamp && Date.now() < cached.until) {
    payloads.delete(userId);
    payloads.set(userId, cached);
    return cached.v;
  }
  payloads.delete(userId);
  const until = Date.now() + PAYLOAD_FOR + Math.floor(Math.random() * PAYLOAD_JITTER);
  const entry = { stamp: fb.stamp, until, v: loadRecommended(userId, fb) };
  payloads.set(userId, entry);
  while (payloads.size > PAYLOADS) {
    const oldest = payloads.keys().next().value;
    if (oldest === undefined) break;
    payloads.delete(oldest);
  }
  entry.v.catch(() => {
    if (payloads.get(userId) === entry) payloads.delete(userId);
  });
  return entry.v;
}

router.get<Recommended>("/api/recommended", async (c) => {
  const u = need(c);
  const [fb, first] = await Promise.all([feedback(u.id), firstScrobble(u.id)]);
  const payload = await recommendedPayload(u.id, fb);
  return { ...payload, listened: first !== null };
});

router.get<DismissedRecommendations>("/api/recommended/dismissed", async (c) => {
  const u = need(c);
  const pg = paging(c.q, 25, 100);
  if (!Number.isSafeInteger(pg.offset)) return bad("invalidOffset");
  return { ...(await dismissedRecommendations(u.id, pg.limit, pg.offset)), ...pg };
});

router.post<{ dismissed: boolean }>("/api/recommended/dismiss", async (c) => {
  const u = need(c);
  const kind = c.body.kind;
  if (!isDislikeKind(kind)) return bad("invalidItemType");
  await throttle(`dismiss:${u.id}`, 300, 3600);
  const dismissed = bool(c.body.dismissed, true);
  const id = int(c.body.id);
  if (id === null || id < 1 || id > 2_147_483_647) return missing("itemNotFound");
  if (dismissed) {
    const { row } = await requireItem(kind, id, [kind]);
    await setDislike(u.id, kind, row.id, "artistId" in row ? row.artistId : row.id);
  } else {
    await setDislike(u.id, kind, id, null);
  }
  return { dismissed };
});

const leaderPeriod = (q: URLSearchParams) =>
  oneOf(q.get("period") ?? "7day", LEADER_PERIODS) ?? bad("periodWeekMonthYearOverall");

router.get<Leaderboard>("/api/leaderboard", (c) => repo.leaderboard(leaderPeriod(c.q)), { edgeMaxAge: 60 });

router.get<LeaderPage>(
  "/api/leaderboard/:board",
  (c) => {
    const board = oneOf(c.params[0], LEADER_BOARDS) ?? missing("notFound");
    return repo.leaderPage(board, leaderPeriod(c.q), paging(c.q, 50, 100));
  },
  { edgeMaxAge: 60 }
);
