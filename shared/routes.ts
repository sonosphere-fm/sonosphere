import { LEADER_PERIODS } from "./home";
import { dec, qs } from "./paths";

// Pages decode a name twice: once by the router, once for the escaping `enc` adds to % and +.
const named = (segment: string) => {
  try {
    return dec(decodeURIComponent(segment));
  } catch {
    return dec(segment);
  }
};

/** The first API request a page makes, so it can be fetched ahead of the page's code. */
export const searchApi = (q: string, type = "all", page = 1) => `/search${qs({ q, type, page })}`;

export function apiFor(pathname: string, search: URLSearchParams): string | null {
  const p = pathname.split("/").filter(Boolean);
  if (!p.length) return "/home";
  if (p[0] === "search") {
    const term = search.get("q");
    if (p[1] || !term) return null;
    const type = search.get("type") || "all";
    return searchApi(term, type, type === "all" ? 1 : Number(search.get("page")) || 1);
  }
  if (p[0] === "music" && p[1]) {
    if (p[2] === "_" && p[3]) return `/track${qs({ artist: named(p[1]), track: named(p[3]) })}`;
    if (p[2] && !p[2].startsWith("+")) return `/album${qs({ artist: named(p[1]), album: named(p[2]) })}`;
    return `/artist${qs({ name: named(p[1]) })}`;
  }
  if (p[0] === "charts" || p[0] === "music") {
    if (p[1] || ["kind", "from", "to"].some((key) => search.has(key))) return null;
    return `/charts/overview${qs({ period: search.get("period") || "overall" })}`;
  }
  if (p[0] === "leaderboards" && !p[1]) {
    const period = LEADER_PERIODS.find((known) => known === search.get("period")) ?? "7day";
    return `/leaderboard${qs({ period })}`;
  }
  if (p[0] === "tag" && p[1]) return `/tag${qs({ name: named(p[1]) })}`;
  if (p[0] === "user" && p[1]) return `/user${qs({ name: named(p[1]), core: 1 })}`;
  if ((p[0] === "event" || p[0] === "playlist") && p[1]) return `/${p[0]}/${p[1]}`;
  return null;
}

const routeEntries: Record<string, string> = {
  charts: "music/charts",
  leaderboards: "music/leaderboard",
  music: "music/charts",
  search: "music/search",
  tag: "music/tag",
  user: "user/index",
  events: "events",
  event: "event-detail",
  playlist: "playlist",
  login: "auth",
  join: "auth",
  forgot: "account-recovery",
  reset: "account-recovery",
  verify: "verify",
  settings: "settings",
  inbox: "inbox",
  messages: "messages",
  recommended: "recommended",
  import: "import",
  scrobble: "scrobble",
  connect: "connect",
  welcome: "onboarding",
  invites: "invites",
  invite: "invites",
  changelog: "changelog",
  terms: "terms",
  privacy: "privacy",
  help: "help",
  developers: "developers",
  guidelines: "guidelines",
};

/** The page module under src/pages that renders an address. */
export function routeEntryFor(pathname: string) {
  const p = pathname.split("/").filter(Boolean);
  if (!p.length) return "music/home";
  if (p[0] === "charts" && p[1] === "maker") return "music/chart-maker";
  if (p[0] === "events" && p[1] === "add") return "event-add";
  if (p[0] === "event" && p[1] && p[2] === "edit") return "event-edit";
  if (p[0] === "user" && p[2] === "full-orbit") return "orbit";
  if (p[0] === "music" && p[1]) {
    if (p[2] === "_" && p[3]) return "music/track";
    return p[2] && !p[2].startsWith("+") ? "music/album" : "music/artist";
  }
  return Object.hasOwn(routeEntries, p[0]) ? routeEntries[p[0]] : undefined;
}
