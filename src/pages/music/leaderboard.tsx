import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { LeftIcon } from "../../icons";
import { locale, t } from "../../i18n";
import { Button } from "../../kit";
import { artistUrl, num, qs, TITLES, useApi, useAuth, useParam, userUrl, useTitle } from "../../lib";
import { NotFound } from "../notfound";
import {
  Async,
  Avatar,
  Empty,
  Pager,
  Section,
  boxedStatsClass,
  statLabelClass,
  statValueClass,
  pageTitleClass,
} from "../../ui/base";
import { subTabsClass, tabsClass } from "../../ui/tab-classes";
import { chartBarCellClass, chartBarClass, chartRankCellClass, chartTableClass } from "../../ui/lists";
import { Username } from "../../ui/username";
import {
  LEADER_BOARDS,
  type Devotee,
  type Leader,
  type LeaderBoard,
  type Leaderboard as LeaderboardData,
  type LeaderPage,
  type LeaderPeriod,
} from "../../../shared/home";

const PAGE = 50;

const periods = (): [LeaderPeriod, string][] => [
  ["7day", t("music.thisWeek")],
  ["1month", t("music.thisMonth")],
  ["12month", t("music.thisYear")],
  ["overall", t("music.allTime")],
];

const boardTitle = (board: LeaderBoard) =>
  ({
    hours: t("music.leaderHours"),
    scrobbles: t("music.leaderScrobbles"),
    artists: t("music.leaderArtists"),
    fans: t("music.leaderDevoted"),
    loves: t("music.leaderLoves"),
  })[board];

const boardUrl = (board: LeaderBoard, period: LeaderPeriod) =>
  `/leaderboards/${board}${qs({ period: period === "7day" ? undefined : period })}`;

const metricFormatters = new Map<ReturnType<typeof locale>, ReturnType<typeof createMetricFormatters>>();

function createMetricFormatters(language: ReturnType<typeof locale>) {
  return {
    wholeHours: new Intl.NumberFormat(language, { maximumFractionDigits: 0 }),
    fractionalHours: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    percent: new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }),
  };
}

function formatters(language: ReturnType<typeof locale>) {
  const cached = metricFormatters.get(language);
  if (cached) return cached;
  const created = createMetricFormatters(language);
  metricFormatters.set(language, created);
  return created;
}

function hours(seconds: number, language: ReturnType<typeof locale>) {
  const { wholeHours, fractionalHours } = formatters(language);
  const formatter = seconds < 36000 ? fractionalHours : wholeHours;
  return t("music.hoursShort", { hours: formatter.format(seconds / 3600) });
}

const devoteePlays = (count: number) => t("user.scrobbleCount", { count });

function Periods({ period, setPeriod }: { period: LeaderPeriod; setPeriod: (p: LeaderPeriod) => void }) {
  return (
    <nav className={`${subTabsClass} leader-periods mb-4`}>
      {periods().map(([k, label]) => (
        <Button key={k} kind={k === period ? "active" : ""} aria-pressed={k === period} onClick={() => setPeriod(k)}>
          {label}
        </Button>
      ))}
    </nav>
  );
}

function Board({
  board,
  period,
  items,
  value,
}: {
  board: LeaderBoard;
  period: LeaderPeriod;
  items: (Leader | Devotee)[];
  value: (n: number, language: ReturnType<typeof locale>) => string;
}) {
  const language = locale();
  const rows = useMemo(
    () =>
      items.map((u, i) => (
        <li key={u.id} className="flex items-center gap-2.5 border-b border-site-line px-0 py-2">
          <span className="rank w-6 text-end text-site-muted font-bold tabular-nums">{i + 1}</span>
          <Avatar user={u} size={32} />
          <span className="grow [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
            <Link className="strong" to={userUrl(u.username)}>
              <Username user={u} />
            </Link>
            {"artist" in u && (
              <Link className="muted small" to={artistUrl(u.artist)}>
                {u.artist}
              </Link>
            )}
          </span>
          <b className="tabular-nums whitespace-nowrap">{value(u.value, language)}</b>
        </li>
      )),
    [items, value, language]
  );
  return (
    <Section title={boardTitle(board)} more={boardUrl(board, period)} sub>
      {rows.length ? (
        <ol className="userlist leaders m-0 list-none p-0">{rows}</ol>
      ) : (
        <Empty>{t("music.leaderNobody")}</Empty>
      )}
    </Section>
  );
}

function Boards({ period }: { period: LeaderPeriod }) {
  const q = useApi<LeaderboardData>(`/leaderboard${qs({ period })}`);
  return (
    <Async q={q}>
      {(d) => (
        <>
          <div className={boxedStatsClass}>
            <div className="stat">
              <div className={statLabelClass}>{t("music.leaderHours")}</div>
              <div className={statValueClass}>{num(Math.round(d.totals.seconds / 3600))}</div>
            </div>
            <div className="stat">
              <div className={statLabelClass}>{t("music.scrobbles")}</div>
              <div className={statValueClass}>{num(d.totals.plays)}</div>
            </div>
            <div className="stat">
              <div className={statLabelClass}>{t("music.listeners")}</div>
              <div className={statValueClass}>{num(d.totals.listeners)}</div>
            </div>
          </div>
          <div className="leaderboards columns-[2_260px] gap-x-7 [&>.section]:break-inside-avoid">
            <Board board="hours" period={period} items={d.seconds} value={hours} />
            <Board board="scrobbles" period={period} items={d.plays} value={num} />
            <Board board="artists" period={period} items={d.artists} value={num} />
            <Board board="fans" period={period} items={d.devoted} value={devoteePlays} />
            <Board board="loves" period={period} items={d.loves} value={num} />
          </div>
        </>
      )}
    </Async>
  );
}

export function Leaderboard() {
  const [period, setPeriod] = useState<LeaderPeriod>("7day");
  return (
    <Section
      title={t("music.leaderboard")}
      more={`/leaderboards${qs({ period: period === "7day" ? undefined : period })}`}
    >
      <Periods period={period} setPeriod={setPeriod} />
      <Boards period={period} />
    </Section>
  );
}

function usePeriod(): [LeaderPeriod, (p: LeaderPeriod) => void] {
  const [period, setPeriod] = useParam("period", "7day");
  const known = periods().find(([k]) => k === period);
  return [known ? known[0] : "7day", setPeriod];
}

function Bar({ width, label }: { width: string; label: string }) {
  return (
    <span className={`${chartBarClass} tabular-nums`}>
      <span style={{ width }} />
      <b>{label}</b>
    </span>
  );
}

const leaderNumberClass = "c-num w-[1%] text-end tabular-nums whitespace-nowrap";

function BoardTable({ d, me }: { d: LeaderPage; me?: string }) {
  const language = locale();
  const rows = useMemo(() => tableRows(d, language, me), [d, language, me]);
  return (
    <div className="leader-scroll overflow-x-auto mb-[14px]">
      <table
        className={`${chartTableClass} leader-table [&_th]:p-2 [&_th]:border-b-2 [&_th]:border-site-line [&_th]:text-site-muted [&_th]:text-[12px] [&_th]:font-bold [&_th]:tracking-[0.05em] [&_th]:text-start [&_th]:uppercase [&_th]:whitespace-nowrap [&_th.c-num]:text-end`}
      >
        <thead>
          <tr>
            <th className={chartRankCellClass}>#</th>
            <th>{t("music.leaderListener")}</th>
            {d.board === "fans" && (
              <>
                <th>{t("music.leaderTopArtist")}</th>
                <th>{t("music.scrobbles")}</th>
                <th className={leaderNumberClass}>{t("music.leaderShare")}</th>
              </>
            )}
            {d.board === "loves" && <th>{t("music.leaderLovesCol")}</th>}
            {d.board !== "fans" && d.board !== "loves" && (
              <>
                <th>{boardTitle(d.board)}</th>
                {d.board !== "hours" && <th className={leaderNumberClass}>{t("music.leaderHoursCol")}</th>}
                {d.board !== "scrobbles" && <th className={leaderNumberClass}>{t("music.scrobbles")}</th>}
                {d.board !== "artists" && <th className={leaderNumberClass}>{t("music.leaderArtistsCol")}</th>}
              </>
            )}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

function tableRows(d: LeaderPage, language: ReturnType<typeof locale>, me?: string) {
  const from = d.offset + 1;
  const max = d.items[0]?.value ?? 0;
  const { percent } = formatters(language);
  return d.items.map((u, i) => {
    const width = `${max ? (u.value / max) * 100 : 0}%`;
    return (
      <tr key={u.id} className={u.username === me ? "now" : undefined}>
        <td className={chartRankCellClass}>{from + i}</td>
        <td className="c-user w-full">
          <span className="leader-user flex items-center gap-[10px]">
            <Avatar user={u} size={32} />
            <Link className="strong" to={userUrl(u.username)}>
              <Username user={u} />
            </Link>
          </span>
        </td>
        {"share" in u && (
          <>
            <td className="c-artist whitespace-nowrap">
              <Link to={artistUrl(u.artist)}>{u.artist}</Link>
            </td>
            <td className={chartBarCellClass}>
              <Bar width={width} label={num(u.value)} />
            </td>
            <td className={leaderNumberClass}>{percent.format(u.share)}</td>
          </>
        )}
        {d.board === "loves" && (
          <td className={chartBarCellClass}>
            <Bar width={width} label={num(u.value)} />
          </td>
        )}
        {"seconds" in u && d.board !== "fans" && d.board !== "loves" && (
          <>
            <td className={chartBarCellClass}>
              <Bar width={width} label={d.board === "hours" ? hours(u.value, language) : num(u.value)} />
            </td>
            {d.board !== "hours" && <td className={leaderNumberClass}>{hours(u.seconds, language)}</td>}
            {d.board !== "scrobbles" && <td className={leaderNumberClass}>{num(u.plays)}</td>}
            {d.board !== "artists" && <td className={leaderNumberClass}>{num(u.artists)}</td>}
          </>
        )}
      </tr>
    );
  });
}

function BoardPage({ board }: { board: LeaderBoard }) {
  const [period, setPeriod] = usePeriod();
  const [sp] = useSearchParams();
  const { me } = useAuth();
  const page = Number(sp.get("page")) || 1;
  const q = useApi<LeaderPage>(`/leaderboard/${board}${qs({ period, page, limit: PAGE })}`);
  useTitle(t("common.titleSubpage", { name: TITLES.leaderboards, tab: boardTitle(board) }));
  return (
    <div className="wrap page">
      <p className="small">
        <Link to={`/leaderboards${qs({ period: period === "7day" ? undefined : period })}`}>
          <LeftIcon /> {t("music.allLeaderboards")}
        </Link>
      </p>
      <h1 className={`${pageTitleClass} mb-[18px]`}>{boardTitle(board)}</h1>
      <nav className={`${tabsClass} leader-boards-nav mb-3`}>
        {LEADER_BOARDS.map((b) => (
          <Button key={b} kind={b === board ? "active" : ""} href={boardUrl(b, period)}>
            {boardTitle(b)}
          </Button>
        ))}
      </nav>
      <Periods period={period} setPeriod={setPeriod} />
      <Async q={q}>
        {(d) =>
          d.items.length ? (
            <>
              <p className="muted small">{t("music.leaderRanked", { count: d.total })}</p>
              <BoardTable d={d} me={me?.username} />
              <Pager total={d.total} limit={PAGE} />
            </>
          ) : (
            <Empty>{t("music.leaderNobody")}</Empty>
          )
        }
      </Async>
    </div>
  );
}

export function LeaderboardsPage() {
  const { board } = useParams();
  const [period, setPeriod] = usePeriod();
  useTitle(board ? null : TITLES.leaderboards);
  if (board) {
    const known = LEADER_BOARDS.find((b) => b === board);
    return known ? <BoardPage key={known} board={known} /> : <NotFound />;
  }
  return (
    <div className="wrap page">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("music.leaderboards")}</h1>
      <Periods period={period} setPeriod={setPeriod} />
      <Boards period={period} />
    </div>
  );
}
