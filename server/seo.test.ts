import { beforeEach, expect, mock, test } from "bun:test";
import { artistTitle, releaseTitle, searchTitle, tagTitle, TITLES, userTitle } from "../shared/titles";
import type { User } from "./users/repo";

mock.module("./db/client", () => ({
  db: {},
  pg: {},
  databaseUrl: "postgres://unused",
  preflight: false,
  transact: async () => {
    throw new Error("unexpected transaction");
  },
  retrySql: async () => {
    throw new Error("unexpected query");
  },
  transactRetry: async () => {
    throw new Error("unexpected transaction");
  },
}));

const { HttpError } = await import("./http");

const catalog = {
  calls: [] as string[],
  artist: { name: "Radiohead", imageId: "0123456789abcdef0123456789abcdef" },
  album: { title: "OK Computer", artist: "Radiohead", imageId: null, artistImage: "fedcba9876543210fedcba9876543210" },
  track: {
    title: "Airbag",
    artist: "Radiohead",
    albumTitle: "OK Computer",
    albumImage: null,
    artistImage: null,
  },
  tag: { name: "shoegaze" },
};

mock.module("./catalog/service", () => ({
  requireArtist: async (name: string) => {
    catalog.calls.push(`artist:${name}`);
    if (name === "Missing Artist") throw new HttpError(404, "notFound");
    return { ...catalog.artist, name };
  },
  requireAlbum: async (artist: string, title: string) => {
    catalog.calls.push(`album:${artist}:${title}`);
    return { ...catalog.album, artist, title };
  },
  requireTrack: async (artist: string, title: string) => {
    catalog.calls.push(`track:${artist}:${title}`);
    return { ...catalog.track, artist, title };
  },
  requireTag: async (name: string) => {
    catalog.calls.push(`tag:${name}`);
    return { ...catalog.tag, name };
  },
}));

const track = { artist: "Radiohead", title: "Airbag", listeners: 1200 };
const album = { artist: "Radiohead", title: "OK Computer", listeners: 1500 };
const stats = { listeners: 2000, playcount: 5000 };

mock.module("./catalog/pages", () => ({
  artistOverview: async () => ({ stats, top: { items: [track] }, popular: [album], singles: [] }),
  albumOverview: async () => ({ stats, tracks: [track, { ...track, title: "Paranoid Android" }] }),
}));
mock.module("./home/charts-overview", () => ({
  chartsOverview: async () => ({
    tracks: [track],
    artists: [{ name: "Radiohead", listeners: 2000 }],
    albums: [album],
    tags: [{ name: "rock" }],
  }),
}));
mock.module("./journals/repo", () => ({
  findJournal: async (id: number) => (id === 42 ? { id, userId: 1, title: "A record", body: "Notes" } : null),
}));
mock.module("./images/gallery", () => ({
  hasImage: async (_kind: string, _id: number, image: string) => image === "existing",
  hasRoom: async () => false,
  offer: async () => false,
}));
mock.module("./events/repo", () => ({
  eventDetails: async (id: number) => (id === 42 ? { description: "Show" } : null),
  listEvents: async () => [],
}));

const { absolute, escape, landing, pageSeo, seoContent, seoHead } = await import("./seo");
const { SITE_URL } = await import("./mail");

type SeoPage = Awaited<ReturnType<typeof pageSeo>>;

const page = (overrides: Partial<SeoPage> = {}): SeoPage => ({
  title: "Music Charts",
  description: "Explore the music charts.",
  index: true,
  ...overrides,
});

const url = (path: string) => new URL(`https://sonosphere.test${path}`);

const meta = (html: string, key: string) =>
  new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)" data-seo>`).exec(html)?.[1] ?? null;

function jsonLd(html: string) {
  const match = /<script nonce="([^"]+)" type="application\/ld\+json" data-seo>(.*?)<\/script>/.exec(html);
  if (!match) throw new Error("expected JSON-LD");
  return { nonce: match[1]!, raw: match[2]!, data: JSON.parse(match[2]!) as Record<string, unknown> };
}

beforeEach(() => {
  catalog.calls = [];
});

test("absolute keeps external URLs and prefixes local paths", () => {
  expect(absolute("/charts")).toBe(`${SITE_URL}/charts`);
  expect(absolute("https://example.com/a")).toBe("https://example.com/a");
  expect(absolute("//cdn.example/a")).toBe("//cdn.example/a");
  expect(absolute("mailto:hello@example.com")).toBe("mailto:hello@example.com");
});

test("escape encodes the HTML metacharacters used in metadata", () => {
  expect(escape(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;'");
});

test("seoHead renders escaped title, description, canonical, robots and social metadata", () => {
  const html = seoHead(
    page({
      title: 'Charts & <New> "Releases"',
      description: "  Latest\ncharts   from Sonosphere  ",
      path: "/charts",
    }),
    "nonce-1"
  );

  expect(html).toContain("<title>Charts &amp; &lt;New&gt; &quot;Releases&quot; | Sonosphere</title>");
  expect(meta(html, "description")).toBe("Latest charts from Sonosphere");
  expect(meta(html, "robots")).toBe("index, follow, max-image-preview:large");
  expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/charts" data-seo>`);
  expect(meta(html, "og:title")).toBe("Charts &amp; &lt;New&gt; &quot;Releases&quot; | Sonosphere");
  expect(meta(html, "og:url")).toBe(`${SITE_URL}/charts`);
  expect(meta(html, "og:image")).toBe(`${SITE_URL}/assets/social-card.png?v=2`);
  expect(meta(html, "og:image:alt")).toBe("Sonosphere - Track what you love");
  expect(meta(html, "og:image:width")).toBe("1200");
  expect(meta(html, "twitter:card")).toBe("summary_large_image");
  expect(html).not.toContain("application/ld+json");
});

test("seoHead gives non-indexable pages noindex and no structured data", () => {
  const html = seoHead(page({ index: false, path: "/private", schema: { "@type": "Thing" } }), "nonce-1");

  expect(meta(html, "robots")).toBe("noindex, follow");
  expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/private" data-seo>`);
  expect(html).not.toContain("application/ld+json");
});

test("seoHead uses custom images and escapes closing tags in JSON-LD", () => {
  const image = "0123456789abcdef0123456789abcdef";
  const html = seoHead(
    page({
      title: "A < B",
      description: "A track & more",
      path: "/music/a/_/b",
      image,
      artwork: 'Cover "art"',
      schema: { "@type": "MusicRecording", name: "</script><b>" },
    }),
    "nonce-2"
  );

  expect(meta(html, "og:image")).toBe(`${SITE_URL}/api/image/${image}`);
  expect(meta(html, "og:image:alt")).toBe("Cover &quot;art&quot;");
  expect(meta(html, "og:image:type")).toBeNull();
  expect(meta(html, "og:image:width")).toBeNull();
  expect(meta(html, "twitter:card")).toBe("summary");

  const ld = jsonLd(html);
  expect(ld.nonce).toBe("nonce-2");
  expect(ld.data["@context"]).toBe("https://schema.org");
  expect(ld.data["@type"]).toBe("MusicRecording");
  expect(ld.data["name"]).toBe("</script><b>");
  expect(ld.data["url"]).toBe(`${SITE_URL}/music/a/_/b`);
  expect(ld.data["description"]).toBe("A track & more");
  expect(ld.data["image"]).toBe(`${SITE_URL}/api/image/${image}`);
  expect(ld.raw).toContain("\\u003c/script>");
});

test("seoHead collapses whitespace and truncates descriptions by code point", () => {
  const long = `  ${"🎵".repeat(200)}  `;
  const html = seoHead(page({ description: long }), "nonce-1");

  expect(meta(html, "description")).toBe("🎵".repeat(180));
  expect(meta(html, "og:description")).toBe("🎵".repeat(180));

  const collapsed = seoHead(page({ description: "  Lots\n\t of   space  " }), "nonce-1");
  expect(meta(collapsed, "description")).toBe("Lots of space");
});

test("sharePath overrides the social URL while the canonical keeps the page path", () => {
  const html = seoHead(page({ path: "/music/a", sharePath: "/music/a/+wiki" }), "nonce-1");

  expect(meta(html, "og:url")).toBe(`${SITE_URL}/music/a/+wiki`);
  expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/music/a" data-seo>`);
});

test("help pages advertise markdown and feeds are announced with absolute links", () => {
  const html = seoHead(
    page({
      path: "/help",
      feeds: [{ title: "Listener & feed", href: "/api/feeds/a/journal" }],
    }),
    "nonce-1"
  );

  expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${SITE_URL}/help.md" data-seo>`);
  expect(html).toContain(
    `<link rel="alternate" type="application/rss+xml" title="Listener &amp; feed" href="${SITE_URL}/api/feeds/a/journal" data-seo>`
  );
});

test("a page without a path has no canonical or og:url", () => {
  const html = seoHead({ title: "Sonosphere", description: "Discover music.", index: true }, "nonce-1");

  expect(html).toContain("<title>Sonosphere</title>");
  expect(html).not.toContain('rel="canonical"');
  expect(meta(html, "og:url")).toBeNull();
});

test("seoContent renders escaped crawlable content only for indexable pages", () => {
  expect(seoContent({ title: "A", description: "B", index: false })).toBe("");

  const html = seoContent({ title: "A & B", description: "<listening>", index: true });
  expect(html).toContain("<h1>A &amp; B</h1>");
  expect(html).toContain("<p>&lt;listening&gt;</p>");
  expect(html).toContain('<a href="/charts">Music charts</a>');
});

test("seoContent escapes related link targets and labels", () => {
  const html = seoContent(page({ links: [['/search?q=a&sort="new"', "A < B & C"]] }));
  expect(html).toContain('<a href="/search?q=a&amp;sort=&quot;new&quot;">A &lt; B &amp; C</a>');
});

test("pageSeo returns indexable landing metadata and normalizes aliases and trailing slashes", async () => {
  const home = await pageSeo(url("/"), null);
  expect(home.title).toBe(TITLES.guestHome);
  expect(home.path).toBe("/");
  expect(home.index).toBe(true);
  expect(home.schema).toEqual({ "@type": "WebSite", name: "Sonosphere" });

  const charts = await pageSeo(url("/charts/"), null);
  expect(charts.title).toBe(TITLES.charts);
  expect(charts.path).toBe("/charts");
  expect(charts.index).toBe(true);

  const music = await pageSeo(url("/music"), null);
  expect(music.title).toBe(TITLES.charts);
  expect(music.path).toBe("/charts");
});

test("pageSeo builds canonical search URLs and truncates the query", async () => {
  const search = await pageSeo(url("/search?q=%20%20Radiohead%20%20OK%20Computer%20"), null);
  expect(search.title).toBe(searchTitle("Radiohead OK Computer"));
  expect(search.path).toBe("/search?q=Radiohead+OK+Computer");
  expect(search.index).toBeUndefined();

  const plain = await pageSeo(url("/search"), null);
  expect(plain.title).toBe(searchTitle(""));
  expect(plain.path).toBe("/search");

  const truncated = await pageSeo(url(`/search?q=${"a".repeat(220)}`), null);
  expect(truncated.title).toBe(searchTitle("a".repeat(180)));
  expect(truncated.path).toBe(`/search?q=${"a".repeat(180)}`);
});

test("account, admin and add-event pages share the account description and stay out of the index", async () => {
  const login = await pageSeo(url("/login"), null);
  expect(login.title).toBe(TITLES.login);
  expect(login.description).toBe("Log in to Sonosphere to use this feature.");
  expect(login.index).toBeUndefined();
  expect(login.path).toBeUndefined();

  const admin = await pageSeo(url("/admin/users"), null);
  expect(admin.title).toBe(TITLES.moderation);

  const add = await pageSeo(url("/events/add"), null);
  expect(add.title).toBe(TITLES.addEvent);
});

test("leaderboard pages expose titles and unknown boards are 404s", async () => {
  const hours = await pageSeo(url("/leaderboards/hours"), null);
  expect(hours.title).toContain(TITLES.leaderboards);
  expect(hours.description).toContain("hours listened");
  expect(hours.path).toBe("/leaderboards/hours");
  expect(hours.index).toBe(true);

  const missing = await pageSeo(url("/leaderboards/nope"), null);
  expect(missing.status).toBe(404);
  expect(missing.title).toBe(TITLES.notFound);
});

test("unknown routes and invalid resource IDs are 404s", async () => {
  const unknown = await pageSeo(url("/nope/x"), null);
  expect(unknown.title).toBe(TITLES.notFound);
  expect(unknown.status).toBe(404);

  for (const path of ["/event/0", "/playlist/0"]) {
    const missing = await pageSeo(url(path), null);
    expect(missing.status).toBe(404);
    expect(missing.title).toBe(TITLES.notFound);
  }
});

test("valid app routes retain their shell and missing gallery entries return 404", async () => {
  for (const path of [
    "/invites",
    "/event/42/edit",
    "/settings/privacy",
    "/messages/to/listener",
    "/admin/reports",
    "/music/Radiohead/+images/existing",
  ]) {
    expect((await pageSeo(url(path), null)).status).toBeUndefined();
  }
  for (const path of [
    "/event/43/edit",
    "/login/extra",
    "/music/Radiohead/+images/missing",
    "/music/Radiohead/OK+Computer/+images/missing",
  ]) {
    expect((await pageSeo(url(path), null)).status).toBe(404);
  }
});

test("signed-in catalogue requests check existence without rendering public overviews", async () => {
  const viewer = { emailVerifiedAt: 1 } as User;
  const catalogPage = await pageSeo(url("/music/Radiohead"), viewer);

  expect(catalog.calls).toEqual(["artist:Radiohead"]);
  expect((await pageSeo(url("/music/Missing+Artist"), viewer)).status).toBeUndefined();
  expect((await pageSeo(url("/music/Missing+Artist"), {} as User)).status).toBe(404);
  expect((await pageSeo(url("/does-not-exist"), viewer)).status).toBe(404);
  expect(catalogPage.title).toBe("Sonosphere");
  expect(catalogPage.description).toBe(landing["/"][1]);
  expect(catalogPage.status).toBeUndefined();
});

test("malformed catalog paths fall back to the 404 page", async () => {
  const malformed = await pageSeo(url("/music/%E0%A4%A"), null);
  expect(malformed.status).toBe(404);
  expect(malformed.title).toBe(TITLES.notFound);
});

test("artist pages expose MusicGroup metadata and wiki pages get a share path", async () => {
  const artist = await pageSeo(url("/music/Radiohead"), null);
  expect(artist.title).toBe(artistTitle("Radiohead"));
  expect(artist.description).toContain("Radiohead");
  expect(artist.path).toBe("/music/Radiohead");
  expect(artist.index).toBe(true);
  expect(artist.image).toBe(catalog.artist.imageId);
  const html = seoContent(artist);
  expect(html).toContain('<a href="/music/Radiohead/_/Airbag">Airbag</a>');
  expect(html).toContain('<a href="/music/Radiohead/OK+Computer">OK Computer</a>');
  expect(html).toContain("<dt>Listeners</dt><dd>2,000</dd><dt>Scrobbles</dt><dd>5,000</dd>");
  expect(artist.schema).toEqual({
    "@type": "MusicGroup",
    name: "Radiohead",
    url: `${SITE_URL}/music/Radiohead`,
  });

  const wiki = await pageSeo(url("/music/Radiohead/+wiki"), null);
  expect(wiki.title).toBe(artistTitle("Radiohead", "wiki"));
  expect(wiki.path).toBe("/music/Radiohead");
  expect(wiki.sharePath).toBe("/music/Radiohead/+wiki");
  expect(wiki.index).toBe(false);
  expect(wiki.overview).toBeUndefined();
});

test("album and tag pages resolve their titles and metadata", async () => {
  const album = await pageSeo(url("/music/Radiohead/OK+Computer"), null);
  expect(album.title).toBe(releaseTitle("OK Computer", "Radiohead"));
  expect(album.path).toBe("/music/Radiohead/OK+Computer");
  expect(album.image).toBe(catalog.album.artistImage);
  expect(album.artwork).toBe("Image of Radiohead");
  expect(seoContent(album)).toContain('<a href="/music/Radiohead">Radiohead</a>');
  const tracklist = seoContent(album);
  expect(tracklist).toContain("<h2>Tracklist</h2><ol>");
  expect(tracklist.indexOf("/_/Airbag")).toBeLessThan(tracklist.indexOf("/_/Paranoid+Android"));
  expect(album.schema).toEqual({
    "@type": "MusicAlbum",
    name: "OK Computer",
    byArtist: {
      "@type": "MusicGroup",
      name: "Radiohead",
      url: `${SITE_URL}/music/Radiohead`,
    },
  });

  const tag = await pageSeo(url("/tag/shoegaze"), null);
  expect(tag.title).toBe(tagTitle("shoegaze"));
  expect(tag.path).toBe("/tag/shoegaze");
  expect(tag.index).toBe(true);
});

test("the default charts expose rankings even with tracking parameters, without leaking them into filtered charts", async () => {
  const charts = await pageSeo(url("/charts?utm_source=test"), null);
  const html = seoContent(charts);
  for (const href of ["/music/Radiohead/_/Airbag", "/music/Radiohead", "/music/Radiohead/OK+Computer", "/tag/rock"]) {
    expect(html).toContain(`href="${href}"`);
  }
  expect((await pageSeo(url("/charts?period=7day"), null)).overview).toBeUndefined();
  expect((await pageSeo(url("/charts?kind=tracks"), null)).overview).toBeUndefined();
  expect((await pageSeo(url("/charts"), null)).overview).toEqual(charts.overview);
});

test("track fallback links to its artist and release", async () => {
  const track = await pageSeo(url("/music/Radiohead/_/Airbag"), null);
  const html = seoContent(track);
  expect(html).toContain('<a href="/music/Radiohead">Radiohead</a>');
  expect(html).toContain('<a href="/music/Radiohead/OK+Computer">OK Computer</a>');
});

test("track wiki pages expose MusicRecording metadata and share the base track path", async () => {
  const track = await pageSeo(url("/music/Radiohead/_/Airbag/+wiki"), null);
  expect(track.title).toBe(releaseTitle("Airbag", "Radiohead", true));
  expect(track.description).toContain("Airbag");
  expect(track.description).toContain("OK Computer");
  expect(track.path).toBe("/music/Radiohead/_/Airbag");
  expect(track.sharePath).toBe("/music/Radiohead/_/Airbag/+wiki");
  expect(track.index).toBe(false);
  expect(track.schema).toEqual({
    "@type": "MusicRecording",
    name: "Airbag",
    byArtist: {
      "@type": "MusicGroup",
      name: "Radiohead",
      url: `${SITE_URL}/music/Radiohead`,
    },
    inAlbum: {
      "@type": "MusicAlbum",
      name: "OK Computer",
      url: `${SITE_URL}/music/Radiohead/OK+Computer`,
    },
  });
});

test("catalog metadata is cached for anonymous requests", async () => {
  const [first, second] = await Promise.all([
    pageSeo(url("/music/Cache+Artist"), null),
    pageSeo(url("/music/Cache+Artist"), null),
  ]);

  expect(catalog.calls).toEqual(["artist:Cache Artist"]);
  expect(second).toBe(first);
  expect(second.path).toBe("/music/Cache+Artist");
});

test("pageSeo reuses a profile row resolved by the app shell", async () => {
  const listener = {
    id: 1,
    username: "Listener",
    banned: false,
    suspended: false,
    hideRecent: false,
    privateListening: false,
  } as unknown as User;

  const profile = await pageSeo(url("/user/Listener"), null, listener);
  expect(profile.title).toBe(userTitle("Listener", ""));
  expect(profile.path).toBe("/user/Listener");
  expect(seoContent(profile)).toContain('<a href="/user/Listener/library">Music Library</a>');

  for (const settings of [{ privateListening: true }, { hideRecent: true }, { suspended: true }, { banned: true }]) {
    const restricted = await pageSeo(url("/user/Listener"), null, { ...listener, ...settings });
    expect(seoContent(restricted)).toBe("");
  }
  const journalUrl = url("/user/Listener/journal/42");
  expect((await pageSeo(journalUrl, null, listener)).index).toBe(true);
  const privateJournal = await pageSeo(journalUrl, null, { ...listener, privateListening: true });
  expect(privateJournal.index).toBe(false);
  expect(privateJournal.status).toBeUndefined();
  expect((await pageSeo(url("/user/Listener/journal/43"), null, listener)).status).toBe(404);
});

test("catalogue metadata is shared between processes for fifteen minutes", async () => {
  const { pageSeo: otherProcess } = await import(`./seo.ts?test=${crypto.randomUUID()}`);
  const path = "/music/Shared+Cache+Artist";

  const first = await pageSeo(url(path), null);
  expect(catalog.calls).toEqual(["artist:Shared Cache Artist"]);

  catalog.calls = [];
  const shared = await otherProcess(url(path), null);
  expect(catalog.calls).toEqual([]);
  expect(shared).toEqual(first);

  const realNow = Date.now;
  Date.now = () => realNow() + 2 * 60 * 1000 + 1;
  try {
    const stillCached = await otherProcess(url(path), null);
    expect(catalog.calls).toEqual([]);
    expect(stillCached).toEqual(first);
  } finally {
    Date.now = realNow;
  }
});

test("non-catalog metadata is cached for anonymous requests", async () => {
  const board = await pageSeo(url("/leaderboards/scrobbles"), null);
  const boardAgain = await pageSeo(url("/leaderboards/scrobbles"), null);
  const account = await pageSeo(url("/welcome"), null);
  const accountAgain = await pageSeo(url("/welcome"), null);

  expect(boardAgain).toBe(board);
  expect(accountAgain).toBe(account);
  expect(board.path).toBe("/leaderboards/scrobbles");
});

test("search metadata is cached per query", async () => {
  const first = await pageSeo(url("/search?q=cache+a"), null);
  const again = await pageSeo(url("/search?q=cache+a"), null);
  const other = await pageSeo(url("/search?q=cache+b"), null);

  expect(again).toBe(first);
  expect(other).not.toBe(first);
  expect(first.path).toBe("/search?q=cache+a");
  expect(other.path).toBe("/search?q=cache+b");
});

test("a missing catalog entry becomes the 404 page", async () => {
  const missing = await pageSeo(url("/music/Missing+Artist"), null);

  expect(catalog.calls).toEqual(["artist:Missing Artist"]);
  expect(missing.status).toBe(404);
  expect(missing.title).toBe(TITLES.notFound);
});

test("landing metadata flows through seoHead as WebSite JSON-LD", async () => {
  const home = await pageSeo(url("/"), null);
  const ld = jsonLd(seoHead(home, "nonce-3"));

  expect(ld.data["@type"]).toBe("WebSite");
  expect(ld.data["name"]).toBe("Sonosphere");
  expect(ld.data["url"]).toBe(`${SITE_URL}/`);
});
