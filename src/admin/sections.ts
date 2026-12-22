import { prefetch, qs } from "../lib";
import { loader } from "../suspense";

export const sections = {
  dashboard: loader(() => import("./dashboard")),
  reports: loader(() => import("./reports")),
  messages: loader(() => import("./messages")),
  users: loader(() => import("./users")),
  user: loader(() => import("./user-detail")),
  content: loader(() => import("./content")),
  catalogue: loader(() => import("./catalogue")),
  changelog: loader(() => import("./changelog")),
  audit: loader(() => import("./audit")),
  settings: loader(() => import("./settings")),
  debug: loader(() => import("./debug-tools")),
  access: loader(() => import("./access")),
};

export const defaultDir = (key: string) => (key === "username" ? "asc" : "desc");

export const userApi = (name: string) => `/admin/users/${encodeURIComponent(name)}`;
export const reportsApi = (sp: URLSearchParams) =>
  `/admin/reports${qs({
    status: sp.get("status") || "open",
    type: sp.get("type"),
    reason: sp.get("reason"),
    page: sp.get("page"),
  })}`;
export const usersApi = (sp: URLSearchParams) => {
  const filter = sp.get("filter");
  const sort = sp.get("sort") || "registered";
  return `/admin/users${qs({
    q: sp.get("q"),
    filter: filter === "all" ? "" : filter,
    sort,
    dir: sp.get("dir") || defaultDir(sort),
    page: sp.get("page"),
  })}`;
};
export const contentApi = (sp: URLSearchParams) => {
  const kind = sp.get("kind") || "shouts";
  return `/admin/content${qs({
    kind,
    q: sp.get("q"),
    user: sp.get("user"),
    locked: kind === "wikis" ? sp.get("locked") : "",
    page: sp.get("page"),
  })}`;
};
export const auditApi = (sp: URLSearchParams) =>
  `/admin/audit${qs({
    actor: sp.get("actor"),
    action: sp.get("action"),
    user: sp.get("user"),
    q: sp.get("q"),
    automatic: sp.get("automatic"),
    page: sp.get("page"),
  })}`;

const apis: Partial<Record<string, (sp: URLSearchParams) => string>> = {
  dashboard: () => "/admin/dashboard",
  reports: reportsApi,
  users: usersApi,
  content: contentApi,
  audit: auditApi,
  settings: () => "/admin/settings",
  access: () => "/admin/access",
};

/** Asks for a section's code and data together, before it renders. */
export function warm(pathname: string, search: string) {
  const [, , name = "dashboard", id] = pathname.replace(/\/+$/, "").split("/");
  if (!Object.hasOwn(sections, name)) return;
  const user = name === "users" && id;
  // The section itself reports a failed import when it opens.
  void sections[user ? "user" : (name as keyof typeof sections)]().catch(() => {});
  if (user) prefetch(userApi(decodeURIComponent(id)));
  else if (!id && apis[name]) prefetch(apis[name](new URLSearchParams(search)));
}
