import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ago, num, useApi, useTitle } from "../lib";
import { locale } from "../i18n";
import { Async, Avatar, Section, Stat, sidebarClass } from "../ui/base";
import { BarChart } from "../ui/charts";
import { evenColumnTracks, sidebarColumns } from "../ui/column-classes";
import { FACTS, PEOPLE, PERSON, adminUrl, cx } from "./common";
import { AuditList } from "./audit";
import { t } from "./i18n";
import type { Dashboard as DashboardData, DayCount } from "../../shared/admin";

const STATS = cx(
  "mb-7 grid grid-cols-3 gap-px border border-site-line bg-site-line upto-600:grid-cols-2",
  "[&_.stat]:min-w-0 [&_.stat]:bg-site-bg [&_.stat]:px-4 [&_.stat]:py-3",
  "[&_.stat-value]:text-[26px] [&_.stat-value]:tabular-nums upto-600:[&_.stat-value]:text-[21px]"
);
const CHARTS = cx(
  `cols even ${evenColumnTracks} mb-4 gap-x-8 gap-y-5`,
  "[&_.section]:mb-0 [&_.section-head]:mb-1 [&_h2]:text-[17px]"
);

type Formatters = { axis: Intl.DateTimeFormat; tip: Intl.DateTimeFormat };

function DailyChart({
  title,
  rows,
  unit,
  formatters,
}: {
  title: string;
  rows: DayCount[];
  unit?: string;
  formatters: Formatters;
}) {
  const data = useMemo(
    () =>
      rows.map((row, i) => {
        const day = new Date(row.day * 1000);
        return {
          // Starting a few bars in keeps the first and last dates inside the chart
          label: i % 7 === 3 ? formatters.axis.format(day) : "",
          value: row.count,
          tip: formatters.tip.format(day),
        };
      }),
    [rows, formatters]
  );
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Section
      title={title}
      aside={<span className="muted small tabular-nums">{t("admin.inThirtyDays", { count: num(total) })}</span>}
    >
      <BarChart data={data} height={90} unit={unit} />
    </Section>
  );
}

function DashboardCharts({ rows, language }: { rows: DashboardData["series"]; language: ReturnType<typeof locale> }) {
  const formatters = useMemo(() => {
    const day = { day: "numeric", month: "short", timeZone: "UTC" } as const;
    return {
      axis: new Intl.DateTimeFormat(language, day),
      tip: new Intl.DateTimeFormat(language, { ...day, weekday: "short" }),
    };
  }, [language]);
  return (
    <div className={CHARTS}>
      <DailyChart title={t("admin.scrobblesPerDay")} rows={rows.scrobbles} formatters={formatters} />
      <DailyChart
        title={t("admin.signupsPerDay")}
        rows={rows.signups}
        unit={t("admin.unitSignups")}
        formatters={formatters}
      />
      <DailyChart
        title={t("admin.reportsPerDay")}
        rows={rows.reports}
        unit={t("admin.unitReports")}
        formatters={formatters}
      />
      <DailyChart
        title={t("admin.postsPerDay")}
        rows={rows.posts}
        unit={t("admin.unitPosts")}
        formatters={formatters}
      />
    </div>
  );
}

export function Dashboard() {
  const q = useApi<DashboardData>("/admin/dashboard");
  useTitle(t("admin.dashboardTitle"));
  return (
    <Async q={q}>
      {(d) => {
        const totals = d.totals;
        return (
          <>
            <div className={STATS}>
              <Stat
                label={t("admin.members")}
                value={num(totals.users)}
                hint={t("admin.newThisWeek", { count: totals.newUsers7 })}
              />
              <Stat label={t("admin.activeListeners")} value={num(totals.active7)} hint={t("admin.activeHint")} />
              <Stat
                label={t("admin.colScrobbles")}
                value={num(totals.scrobbles)}
                hint={t("admin.thisWeek", { count: num(totals.scrobbles7) })}
              />
              <Stat
                label={t("admin.openReportsLabel")}
                value={<Link to="/admin/reports">{num(totals.openReports)}</Link>}
                hint={t("admin.filedThisWeek", { count: totals.reports7 })}
              />
              <Stat
                label={t("admin.spamFlags")}
                value={<Link to="/admin/messages?tab=flags">{num(totals.openFlags)}</Link>}
                hint={t("admin.spamFlagsHint")}
              />
              <Stat
                label={t("admin.suspended")}
                value={<Link to="/admin/users?filter=suspended">{num(totals.suspended)}</Link>}
                hint={
                  <Link to="/admin/users?filter=banned">{t("admin.bannedAccounts", { count: totals.banned })}</Link>
                }
              />
            </div>
            <DashboardCharts rows={d.series} language={locale()} />
            <div className={`${sidebarColumns} mt-2 [&_h2]:text-[17px]`}>
              <Section title={t("admin.recentStaffActions")} more="/admin/audit" moreLabel={t("admin.navAudit")}>
                <AuditList items={d.recentActions} empty={t("admin.noStaffActions")} />
              </Section>
              <aside className={sidebarClass}>
                <Section title={t("admin.newestMembers")} more="/admin/users">
                  <ul className={PEOPLE}>
                    {d.recentUsers.map((u) => (
                      <li key={u.id} className={PERSON}>
                        <Avatar user={u} size={32} />
                        <Link className="grow strong" to={adminUrl(u.username)}>
                          <Username user={u} />
                        </Link>
                        <span className="muted small">{ago(u.registeredAt)}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
                <Section title={t("admin.atAGlance")}>
                  <dl className={FACTS}>
                    <dt>{t("admin.colScrobbles")}</dt>
                    <dd>
                      {t("admin.scrobbleSourceSplit", {
                        recorded: num(totals.scrobbles - totals.importedScrobbles),
                        imported: num(totals.importedScrobbles),
                      })}
                    </dd>
                    <dt>{t("admin.scrobblesThisWeek")}</dt>
                    <dd>
                      {t("admin.scrobbleSourceSplit", {
                        recorded: num(totals.scrobbles7 - totals.importedScrobbles7),
                        imported: num(totals.importedScrobbles7),
                      })}
                    </dd>
                    <dt>{t("admin.colStaff")}</dt>
                    <dd>
                      {t("admin.staffCounts", {
                        admins: t("admin.adminCount", { count: totals.admins }),
                        moderators: t("admin.moderatorCount", { count: totals.moderators }),
                      })}
                    </dd>
                    <dt>{t("admin.postsThisWeek")}</dt>
                    <dd>
                      {t("admin.postCounts", {
                        shouts: num(totals.shouts7),
                        journals: num(totals.journals7),
                        wikis: num(totals.wikis7),
                      })}
                    </dd>
                    <dt>{t("admin.navCatalogue")}</dt>
                    <dd>
                      {t("admin.catalogueCounts", {
                        artists: num(totals.artists),
                        albums: num(totals.albums),
                        tracks: num(totals.tracks),
                      })}
                    </dd>
                    <dt>{t("admin.lockedWikis")}</dt>
                    <dd>
                      <Link to="/admin/content?kind=wikis&locked=1">{num(totals.lockedWikis)}</Link>
                    </dd>
                    <dt>{t("admin.signups30")}</dt>
                    <dd>{num(totals.newUsers30)}</dd>
                    <dt>{t("admin.emails30")}</dt>
                    <dd>
                      {t("admin.mailCounts", {
                        sent: num(d.mail30.sent),
                        opened: num(d.mail30.opened),
                        clicked: num(d.mail30.clicked),
                      })}
                    </dd>
                  </dl>
                </Section>
              </aside>
            </div>
          </>
        );
      }}
    </Async>
  );
}
import { Username } from "../ui/username";
