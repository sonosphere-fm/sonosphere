import { withLoved } from "../listening/loved";
import { SITE_MAX_DEPTH, siteTop } from "../listening/repo";
import { now } from "../util";
import type { ChartsOverview } from "../../shared/home";
import * as repo from "./repo";

const OVERVIEW_TTL = 30_000;
const OVERVIEWS = 500;
const overviews = new Map<string, { at: number; value: Promise<ChartsOverview> }>();

const POPULAR_TAGS = 18;

function loadOverview(
  from: number | undefined,
  to: number | undefined,
  pg: { limit: number; offset: number }
): Promise<ChartsOverview> {
  const firstPage = pg.offset === 0;
  return Promise.all([
    siteTop("tracks", { from, to }, pg.limit, pg.offset),
    siteTop("artists", { from, to }, pg.limit, pg.offset),
    siteTop("albums", { from, to }, pg.limit, pg.offset),
    repo.tagChart(
      firstPage ? Math.max(pg.limit, POPULAR_TAGS) : Math.min(pg.limit, SITE_MAX_DEPTH - pg.offset),
      pg.offset
    ),
    repo.upcomingEvents(now(), undefined, 4),
    firstPage ? null : repo.popularTags(POPULAR_TAGS),
  ]).then(([tracks, artists, albums, chart, events, popular]) => ({
    tracks: tracks.items,
    artists: artists.items,
    albums: albums.items,
    tags: chart.slice(0, pg.limit),
    events,
    popularTags: popular ?? chart.slice(0, POPULAR_TAGS).map(({ name, count }) => ({ name, count })),
  }));
}

export async function chartsOverview(
  from: number | undefined,
  to: number | undefined,
  pg: { limit: number; offset: number },
  viewerId: number | undefined
): Promise<ChartsOverview> {
  const key = `${from ?? ""}:${to ?? ""}:${pg.limit}:${pg.offset}`;
  const cached = await cachedOverview(key, () => loadOverview(from, to, pg));
  if (!viewerId) return cached;
  const [tracks, events] = await Promise.all([
    withLoved(cached.tracks, viewerId, "id"),
    repo.upcomingEvents(now(), viewerId, 4),
  ]);
  return { ...cached, tracks, events };
}

function cachedOverview(key: string, load: () => Promise<ChartsOverview>): Promise<ChartsOverview> {
  const hit = overviews.get(key);
  if (hit && Date.now() - hit.at < OVERVIEW_TTL) {
    overviews.delete(key);
    overviews.set(key, hit);
    return hit.value;
  }
  overviews.delete(key);
  const entry = { at: Date.now(), value: load() };
  overviews.set(key, entry);
  while (overviews.size > OVERVIEWS) {
    const oldest = overviews.keys().next().value;
    if (oldest === undefined) break;
    overviews.delete(oldest);
  }
  entry.value.catch(() => {
    if (overviews.get(key) === entry) overviews.delete(key);
  });
  return entry.value;
}
