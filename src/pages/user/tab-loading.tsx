import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { LeftIcon, PlusIcon, RightIcon } from "../../icons";
import { t, tx } from "../../i18n";
import { Button } from "../../kit";
import { artistUrl, dec } from "../../lib";
import {
  boxedStatsClass,
  DateRange,
  inlineFormClass,
  pageTitleClass,
  Section,
  sidebarClass,
  Stat,
  toolbarClass,
} from "../../ui/base";
import { BarChartSkeleton } from "../../ui/charts";
import { evenColumns, sidebarColumns } from "../../ui/column-classes";
import { ChartRowsSkeleton, GridSkeleton } from "../../ui/lists";
import { Loading } from "../../ui/loading";
import { subTabsClass } from "../../ui/tab-classes";
import { ShoutboxSkeleton } from "../../ui/shoutbox";
import { Username } from "../../ui/username";
import { TEMPLATE_IDS } from "../../../shared/playlists";

export function LibraryNavigation({
  base,
  kind,
  search = "",
  linked,
}: {
  base: string;
  kind: string;
  search?: string;
  linked?: boolean;
}) {
  return (
    <div className={toolbarClass}>
      <nav className={subTabsClass}>
        {(
          [
            ["scrobbles", "", t("user.statScrobbles")],
            ["artists", "/artists", t("user.statArtists")],
            ["albums", "/albums", t("user.statAlbums")],
            ["tracks", "/tracks", t("user.statTracks")],
          ] as const
        ).map(([id, path, label]) => (
          <Link
            key={id}
            className={id === kind ? "active" : ""}
            aria-current={id === kind ? "page" : undefined}
            to={base + path + search}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!linked && <DateRange />}
    </div>
  );
}

export function LibrarySkeleton({ base, mine }: { base: string; mine: boolean }) {
  const { kind = "scrobbles" } = useParams();
  const { hash, search } = useLocation();
  const linked = kind === "scrobbles" && /^#scrobble-\d+$/.test(hash);
  return (
    <>
      <LibraryNavigation base={`${base}/library`} kind={kind} search={search} linked={linked} />
      {!linked && (
        <Loading className="mb-[14px] flex flex-wrap items-end gap-x-3.5 gap-y-2">
          {[t("music.artist"), t("player.album"), t("user.libraryAlbumArtist"), t("user.librarySource")].map(
            (label) => (
              <div key={label} className="grid min-w-0 flex-[1_1_9rem] gap-1 text-[15px] text-site-muted">
                <span>{label}</span>
                <Skeleton height={40} radius="none" />
              </div>
            )
          )}
          <Skeleton width={80} height={32} radius="none" />
        </Loading>
      )}
      <div className="mb-4">
        <Skeleton width={168} height={16} radius="none" />
      </div>
      {mine && kind === "scrobbles" && (
        <div className="mb-2 h-9">
          <Skeleton width={135} height={30} radius="none" />
        </div>
      )}
      <ChartRowsSkeleton
        rows={linked ? 9 : 50}
        kind={kind === "artists" ? "artist" : kind === "albums" ? "album" : "track"}
        time={kind === "scrobbles"}
      />
    </>
  );
}

function StatSkeleton({ label, hint }: { label: string; hint?: boolean }) {
  return (
    <Stat
      label={label}
      value={
        <div className="grid h-[29px] items-center">
          <Skeleton width={66} height={20} radius="none" />
        </div>
      }
      hint={
        hint && (
          <div className="grid h-[19px] items-center">
            <Skeleton width={82} height={12} radius="none" />
          </div>
        )
      }
    />
  );
}

export function LibraryArtistSkeleton({ base }: { base: string }) {
  const artist = dec(useParams().artist);
  return (
    <>
      <div className={toolbarClass}>
        <h2>
          <Link to={`${base}/library/artists`}>{t("user.library")}</Link> / <Link to={artistUrl(artist)}>{artist}</Link>
        </h2>
      </div>
      <div className={boxedStatsClass}>
        {[t("user.statScrobbles"), t("user.statAlbums"), t("user.statTracks"), t("user.firstScrobbled")].map(
          (label) => (
            <StatSkeleton key={label} label={label} />
          )
        )}
      </div>
      <Section title={t("user.scrobblesLastYear")}>
        <BarChartSkeleton height={120} count={52} every={8} />
      </Section>
      <div className={sidebarColumns}>
        <div className="main">
          <Section title={t("user.statTracks")}>
            <ChartRowsSkeleton rows={10} showArtist={false} />
          </Section>
        </div>
        <aside className={sidebarClass}>
          <Section title={t("user.statAlbums")}>
            <GridSkeleton cols={2} count={4} />
          </Section>
        </aside>
      </div>
    </>
  );
}

export function ReportNavigation({
  base,
  type,
  offset = 0,
  onOffset,
}: {
  base: string;
  type: string;
  offset?: number;
  onOffset?: (offset: number) => void;
}) {
  return (
    <div className={toolbarClass}>
      <nav className={subTabsClass}>
        {(
          [
            ["week", t("user.weekly")],
            ["month", t("user.monthly")],
            ["year", t("user.yearly")],
            ["all", t("common.allTime")],
            ["compare", t("user.compareReports")],
            ["stats", t("user.stats")],
            ["blasts", t("user.blastsFromThePast")],
          ] as const
        ).map(([id, label]) => (
          <Link
            key={id}
            className={type === id ? "active" : ""}
            aria-current={type === id ? "page" : undefined}
            to={`${base}/listening-report/${id}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {type !== "all" && type !== "compare" && (
        <span className="row">
          <Button kind="btn ghost small" disabled={!onOffset} onClick={() => onOffset?.(offset + 1)}>
            <LeftIcon /> {t("user.earlier")}
          </Button>
          <Button kind="btn ghost small" disabled={!onOffset || offset === 0} onClick={() => onOffset?.(offset - 1)}>
            {t("user.later")} <RightIcon />
          </Button>
        </span>
      )}
    </div>
  );
}

export function ReportBodySkeleton({ type, name }: { type: string; name: string }) {
  if (type === "stats") {
    return (
      <>
        <h2 className="mb-4 text-[26px]">{tx("user.statsTitle", { name: <Username name={name} /> })}</h2>
        <Section title={t("user.scrobblesByDay")}>
          <Loading className="overflow-x-auto">
            <div
              className="pixels grid min-w-[640px] grid-cols-[2.25rem_repeat(53,minmax(0,1fr))] grid-rows-[18px_repeat(7,auto)] gap-[3px]"
              aria-hidden="true"
            >
              {Array.from({ length: 12 }, (_, index) => (
                <span
                  key={index}
                  className="h-[9px] w-5 self-center bg-site-line"
                  style={{ gridColumn: 2 + index * 4, gridRow: 1 }}
                />
              ))}
              {Array.from({ length: 371 }, (_, index) => (
                <span
                  key={index}
                  className="aspect-square rounded-[2px] bg-site-line forced-color-adjust-none forced-colors:bg-[GrayText]"
                  style={{ gridColumn: 2 + Math.floor(index / 7), gridRow: 2 + (index % 7) }}
                />
              ))}
            </div>
            <div className="mt-2 flex h-5 items-center justify-end gap-[3px]" aria-hidden="true">
              <Skeleton width={98} height={12} radius="none" />
            </div>
          </Loading>
        </Section>
        <Section title={t("user.scrobblesByWeekday")}>
          <BarChartSkeleton count={7} height={140} />
        </Section>
      </>
    );
  }
  if (type === "blasts") {
    return (
      <>
        <h2 className="mb-4 text-[26px]">{tx("user.blastsTitle", { name: <Username name={name} /> })}</h2>
        {[0, 1].map((year) => (
          <section className="section" key={year}>
            <Skeleton width="min(80%, 22rem)" height={24} radius="none" />
            <div className="cols blast-charts mt-3 grid-cols-[repeat(auto-fit,minmax(min(100%,31rem),1fr))] gap-7">
              <ChartRowsSkeleton kind="artist" rows={5} />
              <ChartRowsSkeleton rows={5} />
            </div>
          </section>
        ))}
      </>
    );
  }
  if (type === "compare") {
    return (
      <Loading className="form">
        <div className={`${evenColumns} w-full`}>
          {[t("user.comparisonBaseline"), t("user.comparisonCompared")].map((period) => (
            <fieldset key={period}>
              <legend>{period}</legend>
              <div className="row">
                {[t("user.comparisonFrom"), t("user.comparisonTo")].map((label) => (
                  <label key={label}>
                    {label}
                    <Skeleton width={142} height={40} radius="none" />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <Skeleton width={138} height={40} radius="none" />
      </Loading>
    );
  }
  return (
    <div className="report">
      <Loading className="mb-4">
        <Skeleton width="min(93%, 32rem)" height={32} radius="none" />
      </Loading>
      <div className={boxedStatsClass}>
        {[
          t("user.statScrobbles"),
          t("user.listeningTime"),
          t("user.statArtists"),
          t("user.statAlbums"),
          t("user.statTracks"),
        ].map((label) => (
          <StatSkeleton key={label} label={label} hint={type !== "all" || label === t("user.listeningTime")} />
        ))}
      </div>
      <div className={evenColumns}>
        <Section title={t(type === "year" || type === "all" ? "user.scrobblesByMonth" : "user.scrobblesByDay")}>
          <BarChartSkeleton count={type === "week" ? 7 : type === "month" ? 30 : 12} every={type === "month" ? 5 : 1} />
          <Skeleton width="53%" height={14} radius="none" />
        </Section>
        <Section title={t("user.listeningClock")}>
          <BarChartSkeleton count={24} every={3} />
          <Skeleton width="46%" height={14} radius="none" />
        </Section>
      </div>
      <div className="cols three upto-900:grid-cols-1 upto-900:gap-[8px]">
        <Section title={t("user.topArtists")}>
          <ChartRowsSkeleton kind="artist" rows={5} />
        </Section>
        <Section title={t("user.topAlbums")}>
          <ChartRowsSkeleton kind="album" rows={5} />
        </Section>
        <Section title={t("user.topTracks")}>
          <ChartRowsSkeleton rows={5} />
        </Section>
      </div>
    </div>
  );
}

export function JournalSkeleton({
  view,
  mine,
  base,
  name,
}: {
  view: "journal" | "journal-post" | "journal-edit" | "journal-new";
  mine: boolean;
  base: string;
  name: string;
}) {
  if (view === "journal-new" || view === "journal-edit") {
    return (
      <Loading className="form narrow-col journal-form max-w-[640px]">
        <h2>{t(view === "journal-edit" ? "user.editPost" : "user.newJournalPost")}</h2>
        <div className="grid gap-1">
          <span>{t("user.title")}</span>
          <Skeleton height={40} radius="none" />
        </div>
        <div className="grid gap-1">
          <span>{t("user.post")}</span>
          <Skeleton height={340} radius="none" />
        </div>
        <div className="flex gap-2">
          <Skeleton width={110} height={40} radius="none" />
          <Skeleton width={82} height={40} radius="none" />
        </div>
      </Loading>
    );
  }
  if (view === "journal-post") {
    return (
      <article className="narrow-col journal-post max-w-[640px]">
        <p>
          <Link to={`${base}/journal`}>
            <LeftIcon /> {t("user.nameJournal", { name })}
          </Link>
        </p>
        <Loading>
          <div className={`${pageTitleClass} mb-[18px]`}>
            <Skeleton width="82%" height={37} radius="none" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="size-7 shrink-0 overflow-hidden rounded-[50%]">
              <Skeleton radius="none" />
            </div>
            <Skeleton width={112} height={13} radius="none" />
          </div>
          <div className="my-5 grid gap-2">
            {["98%", "92%", "96%", "87%", "98%", "79%"].map((width, index) => (
              <Skeleton key={index} width={width} height={18} radius="none" />
            ))}
          </div>
        </Loading>
        <Section title={t("user.commentsTitle", { count: "…" })}>
          <ShoutboxSkeleton word="comment" count={3} />
        </Section>
      </article>
    );
  }
  return (
    <div className="narrow-col max-w-[640px]">
      {mine && (
        <div className={toolbarClass}>
          <h2>{t("user.yourJournal")}</h2>
          <Button kind="btn" href={`${base}/journal/new`}>
            <PlusIcon /> {t("user.writePost")}
          </Button>
        </div>
      )}
      <Loading>
        <ul className="journal-list m-0 list-none p-0" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <li key={index} className="border-b border-(--line) py-[18px] first:pt-0">
              <Skeleton width="75%" height={27} radius="none" />
              <div className="my-2">
                <Skeleton width="36%" height={13} radius="none" />
              </div>
              <div className="grid gap-2">
                <Skeleton width="96%" height={17} radius="none" />
                <Skeleton width="89%" height={17} radius="none" />
                <Skeleton width="53%" height={17} radius="none" />
              </div>
            </li>
          ))}
        </ul>
      </Loading>
    </div>
  );
}

export function ProfilePlaylistsSkeleton({ mine }: { mine: boolean }) {
  return (
    <>
      {mine && (
        <>
          <Loading className={inlineFormClass}>
            <Skeleton width="min(100%, 22rem)" height={40} radius="none" />
            <Skeleton width={130} height={40} radius="none" />
          </Loading>
          <Section title={t("user.startFromTemplate")}>
            <Loading className="templates grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
              {TEMPLATE_IDS.map((id) => (
                <div className="h-[66px]" key={id}>
                  <Skeleton radius="none" />
                </div>
              ))}
            </Loading>
          </Section>
        </>
      )}
      <GridSkeleton below cols={6} count={12} />
    </>
  );
}

export function EarwormsSkeleton() {
  const [params] = useSearchParams();
  const first = Number(params.get("page") || 1) === 1;
  return (
    <Loading>
      <ul className="obsessions m-0 list-none p-0" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index} className="obsession flex items-start gap-4 border-b border-site-line py-4">
            <div className={`${first && index === 0 ? "w-32" : "w-[72px]"} aspect-square flex-none`}>
              <Skeleton radius="none" />
            </div>
            <div className="grid min-w-0 grow gap-2">
              {first && index === 0 && <Skeleton width={59} height={16} radius="none" />}
              <Skeleton width="min(86%, 15rem)" height={20} radius="none" />
              <Skeleton width="55%" height={14} radius="none" />
              <Skeleton width="78%" height={17} radius="none" />
              <Skeleton width="35%" height={12} radius="none" />
            </div>
          </li>
        ))}
      </ul>
    </Loading>
  );
}
