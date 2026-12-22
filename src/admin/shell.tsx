import type { ReactNode } from "react";
import { lazyPage, Suspense } from "../suspense";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { ShieldIcon } from "../icons";
import { useAuth, useTitle } from "../lib";
import { Empty, Pane, pageTitleClass } from "../ui/base";
import { COUNT, cx, useRole, type AdminKey, type Role } from "./common";
import { t } from "./i18n";
import { sections } from "./sections";
import type { Permission } from "../../shared/access";

const Dashboard = lazyPage(sections.dashboard, (m) => m.Dashboard);
const AccessSettings = lazyPage(sections.access, (m) => m.AccessSettings);
const DebugTools = lazyPage(sections.debug, (m) => m.DebugTools);
const Reports = lazyPage(sections.reports, (m) => m.Reports);
const FlagCount = lazyPage(sections.messages, (m) => m.FlagCount);
const Messages = lazyPage(sections.messages, (m) => m.Messages);
const Transcript = lazyPage(sections.messages, (m) => m.Transcript);
const Users = lazyPage(sections.users, (m) => m.Users);
const UserDetail = lazyPage(sections.user, (m) => m.UserDetail);
const Content = lazyPage(sections.content, (m) => m.Content);
const Catalogue = lazyPage(sections.catalogue, (m) => m.Catalogue);
const Audit = lazyPage(sections.audit, (m) => m.Audit);
const SiteSettings = lazyPage(sections.settings, (m) => m.SiteSettings);
const ChangelogEditor = lazyPage(sections.changelog, (m) => m.ChangelogEditor);
const ChangelogPosts = lazyPage(sections.changelog, (m) => m.ChangelogPosts);

const SECTIONS: [string, AdminKey, boolean][] = [
  ["/admin", "admin.navDashboard", false],
  ["/admin/reports", "admin.navReports", false],
  ["/admin/messages", "admin.navMessages", false],
  ["/admin/users", "admin.navUsers", false],
  ["/admin/content", "admin.navContent", false],
  ["/admin/catalogue", "admin.navCatalogue", true],
  ["/admin/changelog", "admin.navChangelog", true],
  ["/admin/audit", "admin.navAudit", false],
  ["/admin/settings", "admin.navSettings", true],
  ["/admin/debug", "admin.navDebugTools", true],
  ["/admin/access", "admin.accessTitle", true],
];
const SIGNED_IN_AS: Record<Role, AdminKey> = {
  user: "admin.signedInAsUser",
  moderator: "admin.signedInAsModerator",
  admin: "admin.signedInAsAdmin",
};

const LAYOUT = cx(
  "grid grid-cols-[190px_minmax(0,1fr)] gap-9 [align-items:start] mt-[22px]",
  "max-[860px]:grid-cols-[minmax(0,1fr)] max-[860px]:gap-4 max-[860px]:mt-[14px]"
);
const NAV = cx(
  "flex flex-col sticky top-4 border-e border-e-site-line",
  "max-[860px]:static max-[860px]:flex-row max-[860px]:overflow-x-auto max-[860px]:[border-right:0]",
  "max-[860px]:border-b max-[860px]:border-b-site-line max-[860px]:[scrollbar-width:none]"
);
const NAV_LINK = cx(
  "flex items-center justify-between gap-2 py-[9px] pe-[14px] ps-3 font-semibold",
  "border-s-[3px] max-[860px]:whitespace-nowrap max-[860px]:[border-inline-start:0]",
  "max-[860px]:border-b-[3px] max-[860px]:py-[10px] max-[860px]:px-3"
);
const NAV_ACTIVE = cx(
  "text-site-ink bg-site-panel border-s-site-accent",
  "max-[860px]:border-b-site-accent max-[860px]:[background:none]"
);
const NAV_IDLE = cx(
  "text-site-ink-2 border-s-transparent max-[860px]:border-b-transparent",
  "hover:text-site-ink hover:bg-site-panel"
);
const navLink = ({ isActive }: { isActive: boolean }) => cx(NAV_LINK, isActive ? NAV_ACTIVE : NAV_IDLE);
const ROLE_TAG = "inline-flex items-center gap-1.5 text-[13px] font-semibold text-site-ink-2 [&_svg]:size-4";
const roleTag = (role: Role) => cx(ROLE_TAG, role === "admin" ? "[&_svg]:text-site-accent" : "");

export function AdminPage() {
  const { search } = useLocation();
  // main.tsx only renders the portal for signed-in staff
  const me = useAuth().me!;
  const role = useRole();
  const can = (permission: Permission) =>
    me.access ? me.access.owner || me.access.permissions.includes(permission) : role === "admin";
  const permissions: Record<string, Permission> = {
    "/admin": "dashboard.read",
    "/admin/reports": "reports.read",
    "/admin/messages": "messages.moderate",
    "/admin/users": "users.read",
    "/admin/content": "content.read",
    "/admin/catalogue": "catalogue.manage",
    "/admin/changelog": "changelog.manage",
    "/admin/audit": "audit.read",
    "/admin/settings": "settings.manage",
    "/admin/debug": "database.manage",
    "/admin/access": "access.manage",
  };
  useTitle(t("admin.title"));
  const adminOnly = (el: ReactNode, permission: Permission) =>
    can(permission) ? el : <Empty>{t("admin.adminsOnly")}</Empty>;
  const transcriptDenied = <Empty>{t("admin.transcriptDenied")}</Empty>;
  return (
    <div className="wrap page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className={`${pageTitleClass} mb-0`}>{t("admin.title")}</h1>
        <span className={roleTag(role)}>
          <ShieldIcon /> {t(SIGNED_IN_AS[role])}
        </span>
      </div>
      <div className={LAYOUT}>
        <nav className={NAV} aria-label={t("admin.sections")}>
          {SECTIONS.filter(([to, , a]) => (me.access ? can(permissions[to]) : !a || role === "admin")).map(
            ([to, label]) => (
              <NavLink key={to} to={to} end={to === "/admin"} className={navLink}>
                {t(label)}
                {to === "/admin/reports" && me.openReports > 0 && <span className={COUNT}>{me.openReports}</span>}
                {to === "/admin/messages" && (
                  <Suspense fallback={null}>
                    <FlagCount />
                  </Suspense>
                )}
              </NavLink>
            )
          )}
        </nav>
        <div className="min-w-0">
          <Pane>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="reports" element={<Reports />} />
              <Route path="messages" element={<Messages />} />
              <Route path="messages/:id" element={can("messages.transcripts") ? <Transcript /> : transcriptDenied} />
              <Route path="users" element={<Users />} />
              <Route path="users/:name" element={<UserDetail />} />
              <Route path="content" element={<Content />} />
              <Route path="catalogue" element={adminOnly(<Catalogue />, "catalogue.manage")} />
              <Route path="audit" element={<Audit />} />
              <Route path="settings" element={adminOnly(<SiteSettings />, "settings.manage")} />
              <Route path="access" element={adminOnly(<AccessSettings />, "access.manage")} />
              <Route path="debug" element={adminOnly(<DebugTools />, "database.manage")} />
              <Route
                path="relay"
                element={adminOnly(<Navigate to={`/admin/debug${search}`} replace />, "database.manage")}
              />
              <Route path="changelog" element={adminOnly(<ChangelogPosts />, "changelog.manage")} />
              <Route path="changelog/new" element={adminOnly(<ChangelogEditor />, "changelog.manage")} />
              <Route path="changelog/:id/edit" element={adminOnly(<ChangelogEditor />, "changelog.manage")} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Pane>
        </div>
      </div>
    </div>
  );
}
