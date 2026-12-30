import en from "../shared/i18n/en";
import { LEADER_BOARDS, type LeaderBoard } from "../shared/home";
import { format } from "../shared/i18n/core";
import { albumUrl, artistUrl, dec, tagUrl, trackUrl, userUrl } from "../shared/paths";
import {
  ARTIST_TABS,
  artistTitle,
  fullTitle,
  journalTitle,
  releaseTitle,
  searchTitle,
  tagTitle,
  TITLES,
  USER_TABS,
  userTitle,
} from "../shared/titles";
import { requireAlbum, requireArtist, requireTag, requireTrack } from "./catalog/service";
import { albumOverview, artistOverview } from "./catalog/pages";
import { chartsOverview } from "./home/charts-overview";
import { range } from "./listening/period";
import { eventDetails, listEvents } from "./events/repo";
import { HttpError, type Viewer } from "./http";
import { findJournal } from "./journals/repo";
import { hasImage } from "./images/gallery";
import { getJson, setJson } from "./kv";
import { SITE_URL } from "./mail";
import { findPlaylist } from "./playlists/repo";
import { findByName, type User } from "./users/repo";
import { canSee, canSeeCharts, hiddenFrom } from "./users/service";
import { isStaff } from "./site/roles";
import { featureCatalog } from "../shared/i18n/features";

export const landing = {
  "/": [
    TITLES.guestHome,
    "Scrobble the music you play, explore your listening history, and discover artists through community charts and recommendations.",
  ],
  "/charts": [TITLES.charts, "Explore the artists, albums, and tracks the Sonosphere community is listening to."],
  "/leaderboards": [
    TITLES.leaderboards,
    "See who listened the most this week, month, year, and all time on Sonosphere.",
  ],
  "/charts/maker": [TITLES.chartMaker, "Make an album or artist chart from your Sonosphere listening history."],
  "/events": [TITLES.events, "Find upcoming concerts and festivals, browse lineups, and see who’s going."],
  "/help": [
    TITLES.help,
    "Set up scrobbling to Sonosphere with Spotify and apps compatible with ListenBrainz or Last.fm.",
  ],
  "/developers": [
    TITLES.developers,
    "Build with the Sonosphere API. Find authentication, scrobbling, and Last.fm compatibility documentation.",
  ],
  "/terms": [TITLES.terms, "Read the terms for using Sonosphere."],
  "/changelog": [TITLES.changelog, "Read about the latest updates and fixes to Sonosphere."],
  "/privacy": [
    TITLES.privacy,
    "Learn what data Sonosphere collects and how it handles your account and listening history.",
  ],
  "/guidelines": [TITLES.guidelines, "Read the guidelines for participating in the Sonosphere community."],
} as const;

const accountPages: Record<string, string> = {
  login: TITLES.login,
  join: TITLES.join,
  forgot: TITLES.forgot,
  reset: TITLES.reset,
  verify: TITLES.verify,
  settings: TITLES.settings,
  inbox: TITLES.inbox,
  messages: TITLES.messages,
  moderation: TITLES.moderation,
  admin: TITLES.moderation,
  recommended: TITLES.recommended,
  scrobble: TITLES.scrobble,
  import: TITLES.import,
  connect: TITLES.connect,
  welcome: TITLES.welcome,
};
const artistTabs: Record<string, string> = {
  "+tracks": "tracks",
  "+albums": "albums",
  "+similar": "similar",
  "+images": "images",
  "+wiki": "wiki",
  "+listeners": "listeners",
  "+shoutbox": "shoutbox",
  "+wall": "shoutbox",
};
const userAliases: Record<string, string> = { wall: "shoutbox", earworms: "obsessions", soundalikes: "neighbours" };
const LEADER_TITLE_KEYS = {
  hours: "leaderHours",
  scrobbles: "leaderScrobbles",
  artists: "leaderArtists",
  fans: "leaderDevoted",
  loves: "leaderLoves",
} as const satisfies Record<LeaderBoard, keyof typeof en.music>;
const own = (map: object, key: string) => Object.hasOwn(map, key);

const CACHE_LIMIT = 1024;
// Long user-authored text stays out of the cache.
const CACHE_MAX_KEY = 512;

function boundedCache<K, V>(limit: number) {
  const entries = new Map<K, V>();
  return {
    get(key: K): V | undefined {
      const value = entries.get(key);
      if (value === undefined) return undefined;
      entries.delete(key);
      entries.set(key, value);
      return value;
    },
    set(key: K, value: V): void {
      entries.delete(key);
      entries.set(key, value);
      if (entries.size > limit) entries.delete(entries.keys().next().value!);
    },
    delete(key: K): void {
      entries.delete(key);
    },
  };
}

function memoize<T>(compute: (key: string) => T): (key: string) => T {
  const cache = boundedCache<string, T>(CACHE_LIMIT);
  return (key) => {
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const value = compute(key);
    if (key.length <= CACHE_MAX_KEY) cache.set(key, value);
    return value;
  };
}

const collapse = (s: string) => Array.from(s.replace(/\s+/g, " ").trim()).slice(0, 180).join("");
const summary = memoize(collapse);
const parseId = (s: string) => (/^\d+$/.test(s) && Number(s) > 0 && Number(s) <= 2147483647 ? Number(s) : 0);
const idOf = memoize(parseId);
const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeText = (s: string) => s.replace(/[&<>"]/g, (c) => HTML_ESCAPES[c]!);
export const escape = memoize(escapeText);
/** Absolute site URL for a local path; external links and protocol-relative URLs stay as they are. */
const absolutePath = (path: string) => (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path) ? path : `${SITE_URL}${path}`);
export const absolute = memoize(absolutePath);

type Page = {
  title: string;
  description: string;
  path?: string;
  sharePath?: string;
  image?: string | null;
  artwork?: string;
  index?: boolean;
  status?: number;
  schema?: Record<string, unknown>;
  /** RSS feeds to announce, so readers that don't run scripts can find them. */
  feeds?: { title: string; href: string }[];
  links?: [href: string, label: string][];
  overview?: {
    stats?: { listeners: number; playcount: number };
    sections: { title: string; items: { href: string; title: string; detail?: string }[] }[];
  };
};
const missing: Page = {
  title: TITLES.notFound,
  description: "This page could not be found on Sonosphere.",
  status: 404,
};
const account = (title: string): Page => ({ title, description: "Log in to Sonosphere to use this feature." });
const musicGroup = (name: string) => ({ "@type": "MusicGroup", name, url: absolute(artistUrl(name)) });
const number = new Intl.NumberFormat("en");
const listenerCount = (count: number) => `${number.format(count)} ${format("en", en.user.listenersWord, { count })}`;
const filteredCharts = (url: URL) =>
  ["kind", "period"].some((key) => {
    const value = url.searchParams.get(key);
    return value && value !== "overall";
  });
const trackItem = (track: { artist: string; title: string; listeners: number }, title = track.title) => ({
  href: trackUrl(track.artist, track.title),
  title,
  detail: listenerCount(track.listeners),
});
const albumItem = (album: { artist: string; title: string; listeners: number }, title = album.title) => ({
  href: albumUrl(album.artist, album.title),
  title,
  detail: listenerCount(album.listeners),
});

async function chartContent(): Promise<Page["overview"]> {
  const [from, to] = range(new URLSearchParams());
  const data = await chartsOverview(from, to, { limit: 10, offset: 0 }, undefined);
  return {
    sections: [
      {
        title: en.music.topTracksTitle,
        items: data.tracks.map((track) => trackItem(track, releaseTitle(track.title, track.artist))),
      },
      {
        title: en.music.topArtistsTitle,
        items: data.artists.map((artist) => ({
          href: artistUrl(artist.name),
          title: artist.name,
          detail: listenerCount(artist.listeners),
        })),
      },
      {
        title: en.music.topAlbumsTitle,
        items: data.albums.map((album) => albumItem(album, releaseTitle(album.title, album.artist))),
      },
      { title: en.music.topTagsTitle, items: data.tags.map((tag) => ({ href: tagUrl(tag.name), title: tag.name })) },
    ],
  };
}

async function publicOverview(load: () => Promise<Page["overview"]>): Promise<Page["overview"]> {
  try {
    return await load();
  } catch (error) {
    console.error("Could not load public overview", error);
    return undefined;
  }
}

async function lookup(url: URL, resolvedUser?: User | null, viewer?: Viewer): Promise<Page> {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const key = path.toLowerCase() === "/music" ? "/charts" : path.toLowerCase();
  if (own(landing, key)) {
    const [title, description] = landing[key as keyof typeof landing];
    return {
      title,
      description,
      path: key,
      index: true,
      ...(key === "/charts" && !viewer && !filteredCharts(url) && { overview: await publicOverview(chartContent) }),
      schema: key === "/" ? { "@type": "WebSite", name: "Sonosphere" } : undefined,
    };
  }
  if (key === "/search") {
    const query = summary(url.searchParams.get("q") || "");
    return {
      title: searchTitle(query),
      description: "Search for artists, albums, tracks, and listeners on Sonosphere.",
      path: query ? `/search?${new URLSearchParams({ q: query })}` : "/search",
    };
  }
  const [, section, first = "", second = "", third = "", fourth = "", ...rest] = path.split("/");
  if (path.includes("//")) return missing;
  const family = section.toLowerCase();
  const tab = second.toLowerCase();
  const extra = third.toLowerCase();
  if (
    family === "admin" ||
    (own(accountPages, family) &&
      (!first ||
        (family === "settings" && !second) ||
        (family === "join" && first.toLowerCase() === "oauth" && !second) ||
        (family === "messages" && !third && (!second || ["to", "g"].includes(first.toLowerCase())))) &&
      !fourth &&
      !rest.length)
  )
    return account(accountPages[family]);
  if (key === "/events/add") return account(TITLES.addEvent);
  if (key === "/invites") return account(en.user.invitesTitle);
  if (!first || rest.length) return missing;
  if (family === "invite" && !second) {
    const inviter = await findByName(decodeURIComponent(first));
    return inviter && !inviter.banned ? account(en.user.invitesTitle) : missing;
  }

  if (family === "leaderboards" && !second) {
    const board = LEADER_BOARDS.find((b) => b === first);
    if (!board) return missing;
    const title = en.music[LEADER_TITLE_KEYS[board]];
    return {
      title: format("en", en.common.titleSubpage, { name: TITLES.leaderboards, tab: title }),
      description: `See the Sonosphere listeners on the ${title.toLowerCase()} leaderboard.`,
      path: `/leaderboards/${board}`,
      index: true,
    };
  }

  if (family === "music") {
    // React Router decodes each segment before the catalog's legacy plus decoding.
    const name = (segment: string) => dec(decodeURIComponent(segment));
    if (second === "_" && third && (!fourth || fourth.toLowerCase() === "+wiki")) {
      const t = await requireTrack(name(first), name(third));
      const album = t.albumTitle;
      const links: Page["links"] = [[artistUrl(t.artist), t.artist]];
      if (album !== null) links.push([albumUrl(t.albumArtist ?? t.artist, album), album]);
      return {
        title: releaseTitle(t.title, t.artist, !!fourth),
        description: `Discover “${t.title}” by ${t.artist}${album !== null ? ` from ${album}` : ""}. See listening stats, tags, and similar tracks.`,
        path: trackUrl(t.artist, t.title),
        index: !fourth,
        links,
        image: t.albumImage ?? t.artistImage,
        artwork: t.albumImage ? `Cover art for ${album}` : `Image of ${t.artist}`,
        schema: {
          "@type": "MusicRecording",
          name: t.title,
          byArtist: musicGroup(t.artist),
          ...(album !== null && {
            inAlbum: { "@type": "MusicAlbum", name: album, url: absolute(albumUrl(t.albumArtist ?? t.artist, album)) },
          }),
        },
      };
    }
    const artistTab = own(artistTabs, tab) ? artistTabs[tab] : undefined;
    const artistPhoto = artistTab === "images" && !!third && !fourth;
    if (!second || (artistTab && !third) || artistPhoto) {
      const a = await requireArtist(name(first));
      if (artistPhoto && !(await hasImage("artist", a.id, decodeURIComponent(third)))) return missing;
      const bio = tab === "+wiki";
      const overview =
        !artistTab && !viewer
          ? await publicOverview(async () => {
              const { stats, top, popular, singles } = await artistOverview(a);
              return {
                stats,
                sections: [
                  { title: en.music.topTracks, items: top.items.map((track) => trackItem(track)) },
                  { title: en.music.albums, items: popular.slice(0, 4).map((album) => albumItem(album)) },
                  { title: en.music.singles, items: singles.map((album) => albumItem(album)) },
                ],
              };
            })
          : undefined;
      return {
        title: artistTitle(a.name, artistTab),
        description: artistTab
          ? `Explore ${ARTIST_TABS[artistTab]!.toLowerCase()} for ${a.name} on Sonosphere.`
          : `Explore ${a.name}’s top tracks, albums, similar artists, and listening stats on Sonosphere.`,
        path: artistPhoto
          ? `${artistUrl(a.name)}/+images/${third}`
          : artistUrl(a.name) + (artistTab && !bio ? (tab === "+wall" ? "/+shoutbox" : `/${tab}`) : ""),
        index: !artistTab,
        overview,
        image: a.imageId,
        artwork: `Image of ${a.name}`,
        schema: musicGroup(a.name),
      };
    }
    const albumPhoto = extra === "+images" && !!fourth;
    if ((!fourth && (!third || extra === "+wiki" || extra === "+images")) || (albumPhoto && !rest.length)) {
      const a = await requireAlbum(name(first), name(second));
      if (albumPhoto && !(await hasImage("album", a.id, decodeURIComponent(fourth)))) return missing;
      const overview =
        !third && !viewer
          ? await publicOverview(async () => {
              const { stats, tracks } = await albumOverview(a);
              return {
                stats,
                sections: [
                  {
                    title: en.music.tracklist,
                    items: tracks.map((track) => trackItem({ ...track, artist: a.artist })),
                  },
                ],
              };
            })
          : undefined;
      return {
        title: releaseTitle(a.title, a.artist, extra === "+wiki"),
        description: `Explore ${a.title} by ${a.artist}, including its tracklist, listening stats, and community tags.`,
        path: albumPhoto ? `${albumUrl(a.artist, a.title)}/+images/${fourth}` : albumUrl(a.artist, a.title),
        index: !third,
        overview,
        links: [[artistUrl(a.artist), a.artist]],
        image: a.imageId ?? a.artistImage,
        artwork: a.imageId ? `Cover art for ${a.title}` : `Image of ${a.artist}`,
        schema: { "@type": "MusicAlbum", name: a.title, byArtist: musicGroup(a.artist) },
      };
    }
  }
  if (family === "tag" && (!second || (tab === "+wiki" && !third))) {
    const tag = await requireTag(dec(decodeURIComponent(first)));
    return {
      title: tagTitle(tag.name, !!second),
      description: `Discover artists, albums, and tracks tagged ${tag.name} by Sonosphere listeners.`,
      path: tagUrl(tag.name),
      index: !second,
    };
  }
  if (family === "event" && (!second || (tab === "edit" && !third))) {
    const id = idOf(first);
    if (!id) return missing;
    if (second) return (await eventDetails(id)) ? account(TITLES.editEvent) : missing;
    const [[event], details] = await Promise.all([listEvents({ id }, undefined, "asc", 1), eventDetails(id)]);
    if (!event) return missing;
    const place = [event.venue, event.city, event.country].filter(Boolean).join(", ");
    const performer = event.artists.find((artist) => artist.image);
    const starts = new Date(event.startsAt * 1000);
    return {
      title: event.title,
      description:
        summary(details?.description ?? "") || `See the lineup and event details for ${event.title} at ${place}.`,
      path: `/event/${event.id}`,
      index: true,
      image: performer?.image,
      artwork: performer ? `Image of ${performer.name}` : undefined,
      schema: Number.isFinite(starts.getTime())
        ? {
            "@type": "Event",
            name: event.title,
            // schema.org takes a bare date when the time isn't known
            startDate: event.timeKnown
              ? starts.toISOString()
              : starts.toLocaleDateString("en-CA", { timeZone: event.timezone ?? "UTC" }),
            performer: event.artists.map((artist) => musicGroup(artist.name)),
            location: {
              "@type": "Place",
              name: event.venue,
              address: { "@type": "PostalAddress", addressLocality: event.city, addressCountry: event.country },
            },
          }
        : undefined,
    };
  }
  if (family === "playlist" && !second) {
    const id = idOf(first);
    const playlist = id ? await findPlaylist(id) : null;
    if (!playlist || hiddenFrom(playlist, viewer ?? null)) return missing;
    return {
      title: playlist.title,
      description: summary(playlist.description) || "Explore this community playlist on Sonosphere.",
      path: `/playlist/${playlist.id}`,
      index: true,
      schema: { "@type": "MusicPlaylist", name: playlist.title },
    };
  }
  if (family === "user") {
    const canonicalTab = own(userAliases, tab) ? userAliases[tab] : tab;
    const libraryArtist = canonicalTab === "library" && extra === "music" && !!fourth;
    const journalPost = canonicalTab === "journal" && !!idOf(third);
    const newJournal = canonicalTab === "journal" && extra === "new" && !fourth;
    const editJournal = journalPost && fourth.toLowerCase() === "edit";
    if (
      second &&
      (!own(USER_TABS, canonicalTab) ||
        !(
          libraryArtist ||
          newJournal ||
          editJournal ||
          (!fourth &&
            (!third ||
              canonicalTab === "library" ||
              canonicalTab === "listening-report" ||
              (canonicalTab === "full-orbit" && /^\d{4}$/.test(third)) ||
              journalPost))
        ))
    )
      return missing;
    const user = resolvedUser === undefined ? await findByName(decodeURIComponent(first)) : resolvedUser;
    if (!user || hiddenFrom(user, viewer ?? null)) return missing;
    if (newJournal) return account(TITLES.editJournal);
    const base = userUrl(user.username);
    if (journalPost) {
      const post = await findJournal(idOf(third));
      if (!post || post.userId !== user.id) return missing;
      if (editJournal) return account(TITLES.editJournal);
      return {
        title: journalTitle(post.title, user.username),
        description: summary(post.body),
        path: `${base}/journal/${post.id}`,
        index: !user.suspended && canSee(user, null),
      };
    }
    if (user.suspended || !canSee(user, null))
      return { title: TITLES.profile, description: "View this listener’s profile on Sonosphere." };
    const subpage = second ? USER_TABS[canonicalTab]! : TITLES.profile;
    const labels = featureCatalog("en");
    const publicCharts = canSeeCharts(user, null);
    const charts = publicCharts ? (["artists", "albums", "tracks"] as const) : [];
    const kinds = [...(["journal", "recent"] as const), ...charts];
    const feeds = kinds.map((kind) => ({
      title: `${user.username}: ${labels[kind]}`,
      href: `/api/feeds/${encodeURIComponent(user.username)}/${kind}`,
    }));
    const suffix = third
      ? libraryArtist
        ? `/music/${fourth}`
        : `/${encodeURIComponent(decodeURIComponent(third))}`
      : "";
    return {
      title: userTitle(user.username, second ? canonicalTab : ""),
      description: `Explore ${user.username}’s ${second ? subpage.toLowerCase() : "listening activity and music library"} on Sonosphere.`,
      path: second ? `${base}/${canonicalTab}${suffix}` : base,
      index: !second,
      image: user.imageId,
      artwork: `${user.username}’s profile picture`,
      feeds: second ? undefined : feeds,
      links: !second && publicCharts ? [[`${base}/library`, USER_TABS.library!]] : undefined,
    };
  }
  return missing;
}

const PAGE_SEO_TTL = 2 * 60 * 1000;
const CHARTS_SEO_TTL = 30_000;
const CATALOG_PAGE_SEO_TTL = 15 * 60 * 1000;
const SEO_PAGE_PREFIX = "seo:page:v3:";
const pageSeoCache = boundedCache<string, { page: Page; expires: number }>(CACHE_LIMIT);
const pendingPages = new Map<string, Promise<Page>>();
const defaultPage: Page = { title: "Sonosphere", description: landing["/"][1] };
const isCatalogueKey = (key: string) => /^\/(?:music|tag)\//i.test(key);
function pageTtl(key: string) {
  if (key === "/charts") return CHARTS_SEO_TTL;
  return isCatalogueKey(key) ? CATALOG_PAGE_SEO_TTL : PAGE_SEO_TTL;
}

function pageKey(url: URL): string {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (/^\/(charts|music)$/i.test(path)) return filteredCharts(url) ? "/charts:filtered" : "/charts";
  return path.toLowerCase() === "/search" ? `/search?q=${summary(url.searchParams.get("q") || "")}` : path;
}

async function cachedPage(key: string): Promise<Page | undefined> {
  const cached = pageSeoCache.get(key);
  if (cached) {
    if (cached.expires > Date.now()) return cached.page;
    pageSeoCache.delete(key);
  }
  const page = await getJson<Page>(SEO_PAGE_PREFIX + key);
  if (!page) return undefined;
  pageSeoCache.set(key, { page, expires: Date.now() + pageTtl(key) });
  return page;
}

export async function pageSeo(url: URL, viewer: Viewer | null, resolvedUser?: User | null): Promise<Page> {
  if (viewer) {
    try {
      const page = await lookup(url, resolvedUser, viewer);
      return page.status === 404 ? page : defaultPage;
    } catch (error) {
      if (error instanceof URIError) return missing;
      if (error instanceof HttpError && error.status === 404) {
        // Eligible listeners can still import a missing catalogue entry through the API.
        const canImport = !viewer.banned && (viewer.emailVerifiedAt || isStaff(viewer));
        return canImport && /^\/music\//i.test(url.pathname) ? defaultPage : missing;
      }
      console.error("Could not resolve signed-in page", error);
      return defaultPage;
    }
  }
  const key = pageKey(url);
  if (key !== "/charts" && !isCatalogueKey(key)) return resolvePageSeo(url, key, resolvedUser);
  const running = pendingPages.get(key);
  if (running) return running;
  const page = resolvePageSeo(url, key, resolvedUser).finally(() => pendingPages.delete(key));
  pendingPages.set(key, page);
  return page;
}

async function resolvePageSeo(url: URL, key: string, resolvedUser?: User | null): Promise<Page> {
  const checkLatest = /^\/user\//i.test(key) || /\/\+images\/[^/]+$/i.test(key);
  const cached = checkLatest ? undefined : await cachedPage(key);
  if (cached) return cached;
  try {
    const page = await lookup(url, resolvedUser);
    if (!page.index && page.path && /\/\+wiki\/*$/i.test(url.pathname)) page.sharePath = `${page.path}/+wiki`;
    if (!checkLatest && !page.status) {
      const ttl = pageTtl(key);
      pageSeoCache.set(key, { page, expires: Date.now() + ttl });
      await setJson(SEO_PAGE_PREFIX + key, page, ttl);
    }
    return page;
  } catch (error) {
    if (error instanceof URIError || (error instanceof HttpError && error.status === 404)) return missing;
    console.error("Could not resolve page metadata", error);
    return defaultPage;
  }
}

export function seoHead(page: Page, nonce: string): string {
  const title = fullTitle(page.title);
  const description = summary(page.description);
  const url = page.path ? absolute(page.path) : undefined;
  const customImage = page.image && /^[a-f0-9]{32}$/.test(page.image);
  const image = absolute(customImage ? `/api/image/${page.image}` : "/assets/social-card.png?v=2");
  const alt = customImage ? page.artwork || page.title : "Sonosphere - Track what you love";
  const og = {
    title,
    description,
    type: "website",
    site_name: "Sonosphere",
    locale: "en_US",
    url: page.sharePath ? absolute(page.sharePath) : url,
    image,
    "image:alt": alt,
    ...(!customImage && { "image:type": "image/png", "image:width": "1200", "image:height": "630" }),
  };
  const twitter = {
    card: customImage ? "summary" : "summary_large_image",
    title,
    description,
    image,
    "image:alt": alt,
  };
  const meta = (attr: "name" | "property", name: string, content: string) =>
    `<meta ${attr}="${name}" content="${escape(content)}" data-seo>`;
  return [
    `<title>${escape(title)}</title>`,
    meta("name", "description", description),
    meta("name", "robots", page.index ? "index, follow, max-image-preview:large" : "noindex, follow"),
    url && `<link rel="canonical" href="${escape(url)}" data-seo>`,
    (page.path === "/help" || page.path === "/developers") &&
      `<link rel="alternate" type="text/markdown" href="${escape(`${url}.md`)}" data-seo>`,
    ...(page.feeds ?? []).map(
      (f) =>
        `<link rel="alternate" type="application/rss+xml" title="${escape(f.title)}" href="${escape(absolute(f.href))}" data-seo>`
    ),
    ...Object.entries(og).flatMap(([key, value]) => (value ? [meta("property", `og:${key}`, value)] : [])),
    ...Object.entries(twitter).map(([key, value]) => meta("name", `twitter:${key}`, value)),
    page.index &&
      page.schema &&
      `<script nonce="${nonce}" type="application/ld+json" data-seo>${JSON.stringify({ "@context": "https://schema.org", ...page.schema, url, description, ...(customImage && { image }) }).replace(/</g, "\\u003c")}</script>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function seoContent(page: Page): string {
  if (!page.index) return "";
  const links: NonNullable<Page["links"]> = [
    ...(page.links ?? []),
    ["/", "Sonosphere"],
    ["/charts", "Music charts"],
    ["/events", "Concerts and events"],
    ["/developers", "Developer API"],
  ];
  const navigation = links.map(([href, label]) => `<p><a href="${escape(href)}">${escape(label)}</a></p>`).join("");
  const stats = page.overview?.stats;
  const totals = stats
    ? `<dl><dt>${escape(en.music.listeners)}</dt><dd>${number.format(stats.listeners)}</dd><dt>${escape(en.music.scrobbles)}</dt><dd>${number.format(stats.playcount)}</dd></dl>`
    : "";
  const sections = (page.overview?.sections ?? [])
    .filter(({ items }) => items.length)
    .map(({ title, items }) => {
      const rows = items
        .map(
          ({ href, title, detail }) =>
            `<li><a href="${escape(href)}">${escape(title)}</a>${detail ? ` <span>(${escape(detail)})</span>` : ""}</li>`
        )
        .join("");
      return `<section><h2>${escape(title)}</h2><ol>${rows}</ol></section>`;
    })
    .join("");
  const className = page.overview
    ? "wrap page public-overview [&_ol]:[list-style:decimal] [&_ol]:ps-[1.5rem] [&_:is(section,dl)]:my-[1.25rem] [&_a]:underline"
    : "seo-content";
  return `<main class="${className}"><h1>${escape(page.title)}</h1><p>${escape(page.description)}</p>${totals}${sections}<nav aria-label="Explore Sonosphere">${navigation}</nav></main>`;
}
