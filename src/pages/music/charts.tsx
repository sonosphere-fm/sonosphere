import { RightIcon } from "../../icons";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { t } from "../../i18n";
import { Button } from "../../kit";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, type MouseEvent } from "react";
import { Suspense } from "../../suspense";
import { albumUrl, artistUrl, num, qs, tagUrl, TITLES, trackUrl, useApi, useParam, useTitle } from "../../lib";
import {
  Art,
  Async,
  DateRange,
  Empty,
  ErrorBox,
  Pager,
  Section,
  sectionMoreClass,
  sidebarClass,
  toolbarClass,
  useRange,
  pageTitleClass,
} from "../../ui/base";
import { tabsClass } from "../../ui/tab-classes";
import { evenColumns, sidebarColumns } from "../../ui/column-classes";
import { EventList, EventListSkeleton } from "../../ui/events";
import {
  chartBarCellClass,
  chartBarClass,
  chartNameCellClass,
  chartRankCellClass,
  chartTableClass,
  ChartRowsSkeleton,
  RankList,
  TrackList,
} from "../../ui/lists";
import { TagChips, TagChipsSkeleton } from "../../ui/tags";
import type { ChartTag, Charts as ChartsData, ChartsOverview as ChartsOverviewData } from "../../../shared/home";
import type { TopAlbum, TopArtist, TopTrack } from "../../../shared/listening";

const chartPeriods = (): [string, string][] => [
  ["7day", t("music.thisWeek")],
  ["1month", t("music.thisMonth")],
  ["12month", t("music.thisYear")],
  ["overall", t("music.allTime")],
];
const jumps = () => [
  ["top-tracks", t("music.topTracksTitle")],
  ["top-artists", t("music.topArtistsTitle")],
  ["top-albums", t("music.topAlbumsTitle")],
  ["top-tags", t("music.topTagsTitle")],
];
const listKindLabel = (kind: string) =>
  ({
    tracks: t("music.topTracksTab"),
    artists: t("music.topArtistsTab"),
    albums: t("music.topAlbumsTab"),
    tags: t("music.topTagsTab"),
  })[kind] ?? t("music.overview");
const LIST_KINDS = ["tracks", "artists", "albums", "tags"];

type ChartItem = TopTrack | TopArtist | TopAlbum | ChartTag;
type ChartColProps = { title: string; more: string; moreLabel: string } & (
  | { kind: "track"; items?: TopTrack[] }
  | { kind: "artist"; items?: TopArtist[] }
  | { kind: "album"; items?: TopAlbum[] }
  | { kind: "tag"; items?: ChartTag[] }
);

const itemName = (r: ChartItem) => ("name" in r ? r.name : r.title);
const itemArtist = (r: ChartItem) => ("artist" in r ? r.artist : undefined);

function itemUrl(kind: ChartColProps["kind"], r: ChartItem) {
  if (kind === "artist") return artistUrl(itemName(r));
  if (kind === "tag") return tagUrl(itemName(r));
  if (kind === "album") return albumUrl(itemArtist(r) ?? "", itemName(r));
  return trackUrl(itemArtist(r) ?? "", itemName(r));
}

const STRIP = "absolute inset-x-0 bottom-0 flex items-center gap-3 px-3 py-2.5 bg-[rgba(0,0,0,.72)]";
const STRIP_LINE = "block truncate leading-[1.3]";
const COVER = "[&>.art]:aspect-[16/11] max-[600px]:[&>.art]:aspect-video";

function ChartCol(props: ChartColProps) {
  const { title, kind, items, more, moreLabel } = props;
  const art = (r: ChartItem) => (
    <Art
      image={"image" in r ? r.image : undefined}
      kind={kind === "artist" ? "artist" : "album"}
      itemId={kind !== "track" && "id" in r ? r.id : undefined}
    />
  );
  const [top, ...rest] = items ?? [];
  const lead = kind !== "tag" && top;
  return (
    <section
      className="min-w-0 mb-10 scroll-mt-[70px] focus:outline-none max-[600px]:mb-7"
      id={items ? `top-${kind}s` : undefined}
      tabIndex={items ? -1 : undefined}
    >
      <h2 className="text-[30px] mb-3.5 max-[600px]:text-[24px]">
        <Link className="hover:text-site-ink hover:underline" to={more}>
          {title}
        </Link>
      </h2>
      {!items ? (
        <>
          {kind !== "tag" && (
            <div className={`relative ${COVER}`} aria-hidden="true">
              <div className="art">
                <Skeleton radius="none" />
              </div>
              <div className={STRIP}>
                <Skeleton width={22} height={14} radius="none" />
                <Skeleton width={44} height={44} radius="none" />
                <Skeleton width="45%" height={20} radius="none" />
              </div>
            </div>
          )}
          <ChartRowsSkeleton kind={kind} rows={kind === "tag" ? 10 : 9} compact />
          <Link className={sectionMoreClass} to={more}>
            {moreLabel} <RightIcon />
          </Link>
        </>
      ) : !items.length ? (
        <Empty>{t("music.nothingCharted")}</Empty>
      ) : (
        <>
          {lead && (
            <Link className={`group relative block text-white ${COVER}`} to={itemUrl(kind, lead)}>
              {art(lead)}
              <span className={STRIP}>
                <b className="flex-none w-[22px] text-center font-normal text-[15px] tabular-nums">1</b>
                <span className="block flex-none w-11">{art(lead)}</span>
                <span className="grow min-w-0">
                  <strong className="leading-[1.3] line-clamp-2 [overflow-wrap:anywhere] group-hover:underline">
                    {itemName(lead)}
                  </strong>
                  {kind !== "artist" && (
                    <span className={`${STRIP_LINE} text-[14px] text-[#d6d6d6]`}>{itemArtist(lead)}</span>
                  )}
                </span>
              </span>
            </Link>
          )}
          {kind === "track" ? (
            <TrackList compact items={lead ? items.slice(1) : items} rank={lead ? 2 : 1} count="listeners" />
          ) : (
            <RankList
              compact
              kind={kind}
              items={lead ? rest : items}
              rank={lead ? 2 : 1}
              count={kind === "tag" ? "count" : "listeners"}
            />
          )}
          <Link className={sectionMoreClass} to={more}>
            {moreLabel} <RightIcon />
          </Link>
        </>
      )}
    </section>
  );
}

function OverviewCols({ data, p }: { data?: ChartsOverviewData; p: string }) {
  return (
    <div className={sidebarColumns}>
      <div className="main">
        <div className={evenColumns}>
          <ChartCol
            title={t("music.topTracksTitle")}
            moreLabel={t("music.moreTopTracks")}
            kind="track"
            items={data?.tracks}
            more={`/charts?kind=tracks${p}`}
          />
          <ChartCol
            title={t("music.topArtistsTitle")}
            moreLabel={t("music.moreTopArtists")}
            kind="artist"
            items={data?.artists}
            more={`/charts?kind=artists${p}`}
          />
        </div>
        <div className={evenColumns}>
          <ChartCol
            title={t("music.topAlbumsTitle")}
            moreLabel={t("music.moreTopAlbums")}
            kind="album"
            items={data?.albums}
            more={`/charts?kind=albums${p}`}
          />
          <ChartCol
            title={t("music.topTagsTitle")}
            moreLabel={t("music.moreTopTags")}
            kind="tag"
            items={data?.tags}
            more="/charts?kind=tags"
          />
        </div>
      </div>
      <aside className={sidebarClass}>
        <Section title={t("music.comingUp")} more="/events">
          {data ? <EventList items={data.events} /> : <EventListSkeleton count={4} />}
        </Section>
        <Section title={t("music.popularTags")} more="/charts?kind=tags">
          {data ? <TagChips tags={data.popularTags} /> : <TagChipsSkeleton count={18} />}
        </Section>
      </aside>
    </div>
  );
}

function ChartsOverview() {
  const [period, setPeriod] = useParam("period", "overall");
  const p = period === "overall" ? "" : `&period=${period}`;
  const jump = (e: MouseEvent, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    history.replaceState(history.state, "", `#${id}`);
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
  };
  return (
    <div className="wrap page">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("music.charts")}</h1>
      <div className="flex items-end justify-between gap-3 flex-wrap max-[700px]:flex-col max-[700px]:items-start max-[700px]:gap-0">
        <nav className={`${tabsClass} mb-6 max-w-full max-[700px]:self-stretch`}>
          {chartPeriods().map(([k, l]) => (
            <Button key={k} kind={k === period ? "active" : ""} onClick={() => setPeriod(k)}>
              {l}
            </Button>
          ))}
        </nav>
        <Button kind="btn ghost small max-[700px]:mb-6" href="/charts/maker">
          {t("music.chartCreator")}
        </Button>
      </div>
      <p className="flex items-baseline gap-x-[18px] gap-y-1 flex-wrap -mt-2.5 mb-[26px] text-[14px] max-[600px]:mb-[18px]">
        <span className="text-site-muted">{t("music.jumpTo")}</span>
        {jumps().map(([id, l]) => (
          <a key={id} className="text-[14px] font-medium" href={`#${id}`} onClick={(e) => jump(e, id)}>
            {l}
          </a>
        ))}
      </p>
      <Suspense fallback={<OverviewCols p={p} />}>
        <ChartsOverviewResults period={period} p={p} />
      </Suspense>
    </div>
  );
}

function ChartsOverviewResults({ period, p }: { period: string; p: string }) {
  const q = useApi<ChartsOverviewData>(`/charts/overview${qs({ period })}`);
  const loaded = !!q.data;
  useEffect(() => {
    if (loaded) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [loaded]);
  return (
    <>
      {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
      {q.data && <OverviewCols data={q.data} p={p} />}
    </>
  );
}

function TagTable({ tags, from }: { tags: ChartTag[]; from: number }) {
  return (
    <table className={chartTableClass}>
      <tbody>
        {tags.map((tag, i) => (
          <tr key={tag.name}>
            <td className={chartRankCellClass}>{from + i}</td>
            <td className={chartNameCellClass}>
              <Link className="strong" to={tagUrl(tag.name)}>
                {tag.name}
              </Link>
            </td>
            <td className={chartBarCellClass}>
              <span className={chartBarClass}>
                <span style={{ width: `${(tag.count / tags[0].count) * 100}%` }} />
                <b>{num(tag.count)}</b> <em>{t("music.taggings", { count: tag.count })}</em>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChartList() {
  const [kind, setKind] = useParam("kind", "");
  const [sp] = useSearchParams();
  const range = useRange();
  const page = Number(sp.get("page")) || 1;
  const path = `/charts${qs({ kind, ...(kind === "tags" ? {} : range), page, limit: 50 })}`;
  const rowKind = kind === "artists" ? "artist" : kind === "albums" ? "album" : kind === "tags" ? "tag" : "track";
  return (
    <div className="wrap page">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("music.charts")}</h1>
      <div className={toolbarClass}>
        <nav className={tabsClass}>
          {["", ...LIST_KINDS].map((k) => (
            <Button key={k} kind={k === kind ? "active" : ""} onClick={() => setKind(k)}>
              {listKindLabel(k)}
            </Button>
          ))}
        </nav>
        {kind !== "tags" && <DateRange />}
      </div>
      <Suspense fallback={<ChartRowsSkeleton kind={rowKind} rows={50} />}>
        <ChartListResults key={kind} path={path} kind={kind} page={page} />
      </Suspense>
    </div>
  );
}

function ChartListResults({ path, kind, page }: { path: string; kind: string; page: number }) {
  const from = (page - 1) * 50 + 1;
  const q = useApi<ChartsData>(path);
  return (
    <Async q={q}>
      {(d) => (
        <>
          {kind === "artists" && <RankList kind="artist" items={d.items} rank={from} count="listeners" />}
          {kind === "albums" && <RankList kind="album" items={d.items} rank={from} count="listeners" />}
          {kind === "tracks" && (
            <TrackList items={d.items.filter((item) => "duration" in item)} rank={from} count="listeners" />
          )}
          {kind === "tags" && <TagTable tags={d.items.filter((item) => "taggers" in item)} from={from} />}
          <Pager total={d.total} limit={50} />
        </>
      )}
    </Async>
  );
}

export function Charts() {
  const [sp] = useSearchParams();
  useTitle(TITLES.charts);
  return LIST_KINDS.includes(sp.get("kind") || "") ? <ChartList /> : <ChartsOverview />;
}
