import { HeartIcon, StarIcon, DiscIcon, MusicIcon, ThumbsDownIcon, CheckIcon, PlusIcon } from "../icons";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../kit";
import { Link, useNavigate } from "react-router-dom";
import { useTrackArtwork } from "./favorite-artwork";
import {
  ago,
  albumUrl,
  api,
  artistUrl,
  dateTime,
  dur,
  num,
  invalidateMatching,
  tagUrl,
  trackUrl,
  useAuth,
  userUrl,
} from "../lib";
import { PlayButton, type PTrack } from "../player";
import { Art, Empty, Avatar } from "./base";
import { Loading } from "./loading";
import { CountryLabel } from "./country-label";
import { UserLabels } from "./user-labels";
import { Username } from "./username";
import { t, tx } from "../i18n";
import type { ChartTag } from "../../shared/home";
import type { Loved, TopAlbum, TopArtist, TopTrack } from "../../shared/listening";
import type {
  ArtistRecommendationReason,
  DislikeKind,
  Recommendation,
  RecommendationReason,
  RecommendedAlbum,
  RecommendedTrack,
} from "../../shared/recommend";
import type { TagCount } from "../../shared/tags";
import type { FollowResult, PublicUser } from "../../shared/users";

export const chartTableClass =
  "chartlist w-full border-collapse [&_td]:[padding:6px_8px] [&_td]:align-middle [&_td]:[border-bottom:0] " +
  "[&_tr:nth-child(even):not(:hover)_td]:bg-(--zebra) " +
  "[&_tr:hover:not(.now)_td]:bg-[var(--chart-row-hover,var(--panel))] " +
  "[&_tr.now:nth-child(odd):not(:hover)_td]:bg-(--now) " +
  "[.profile-theme[data-profile-accent=custom]_&_tr.now:nth-child(even):not(:hover)_td]:bg-(--now) " +
  "[&_tr.now:hover_td]:bg-[var(--chart-now-hover,var(--now-hover))] " +
  "upto-600:[&_td]:[padding:6px_4px]";
const chartNumberClass = "font-site text-[14px] tracking-normal tabular-nums";
export const chartRankCellClass = `c-rank ${chartNumberClass} w-[34px] text-end font-semibold text-site-muted upto-600:w-[22px]`;
export const chartArtCellClass =
  "c-art w-[52px] [&_.art]:size-[38px] [&_.art]:[content-visibility:auto] upto-600:w-[44px]";
export const chartNameCellClass =
  "c-name w-full max-w-0 [.chartlist.compact_&]:w-auto " +
  "[&_:is(a,span)]:block [&_:is(a,span)]:truncate [&>a]:leading-[max(24px,1.45em)] [&_.muted]:text-[14px]";
export const chartBarCellClass = "c-bar w-[1%] upto-600:text-end";
export const chartBarClass =
  "bar relative block h-[28px] w-[260px] whitespace-nowrap ps-[8px] text-[14px] leading-[28px] text-site-ink " +
  "[@media(width>600px)]:[:is(.side,.three)_&]:w-[130px] " +
  "[@media(601px<=width<=700px)]:w-[130px] " +
  "[@media(600px<width<601px),_(700px<width<=900px)]:[.c-bar_&:not(:is(.side,.three)_*)]:w-[200px] " +
  "upto-600:w-auto upto-600:p-0 " +
  "upto-600:text-[13px] upto-600:text-site-ink-2 " +
  "[&>span]:absolute [&>span]:inset-y-0 [&>span]:start-0 upto-600:[&>span]:hidden " +
  "[&:not(.profile-theme[data-profile-accent=custom]_*)>span]:bg-site-accent-tint " +
  "[a&:hover:not(.profile-theme[data-profile-accent=custom]_*)>span]:bg-(--bar-fill-hover) " +
  "[&>:is(b,em)]:relative [&>em]:not-italic [&>em]:text-site-ink-2 " +
  "[.chartlist_tr:not(:first-child)_&>em]:hidden upto-700:[&>em]:hidden " +
  "upto-600:[&>b]:font-medium";

const compactChartTableClass = `${chartTableClass} slim mb-[14px]`;
const chartPlayCellClass = "c-play w-[38px] ps-[2px]! pe-[2px]! text-center [.three_&]:hidden";
const chartLoveCellClass = "c-love w-[30px] ps-[2px]! pe-[2px]! text-center [.three_&]:hidden";

export const chartTimeCellClass =
  `c-time ${chartNumberClass} whitespace-nowrap text-end text-site-muted [@media(width>900px)]:w-[150px] ` +
  "upto-900:table-cell upto-600:w-[76px] upto-600:min-w-[76px] " +
  "upto-600:whitespace-normal upto-600:leading-[1.25]";

export function ChartRowsSkeleton({
  rows,
  kind = "track",
  compact,
  time,
  ranked = !time,
  showArtist = kind === "track" || kind === "album",
  duration,
  counts = !time,
}: {
  rows: number;
  kind?: "track" | "artist" | "album" | "tag";
  compact?: boolean;
  time?: boolean;
  ranked?: boolean;
  showArtist?: boolean;
  duration?: boolean;
  counts?: boolean;
}) {
  return (
    <Loading>
      <table className={compact ? compactChartTableClass : chartTableClass} aria-hidden="true">
        <tbody>
          {Array.from({ length: rows }, (_, index) => (
            <tr key={index}>
              {ranked && (
                <td className={chartRankCellClass}>
                  <Skeleton width={14} height={12} radius="none" className="ms-auto" />
                </td>
              )}
              {kind === "track" && (
                <td className={chartPlayCellClass}>
                  <div className="mx-auto size-[30px] overflow-hidden rounded-[50%]">
                    <Skeleton radius="none" />
                  </div>
                </td>
              )}
              {kind !== "tag" && (
                <td className={chartArtCellClass}>
                  <Skeleton width={38} height={38} radius="none" />
                </td>
              )}
              {kind === "track" && !compact && (
                <td className={chartLoveCellClass}>
                  <Skeleton width={28} height={18} radius="none" className="mx-auto" />
                </td>
              )}
              <td className={chartNameCellClass}>
                <div className={`grid content-center gap-1 ${showArtist ? "min-h-12" : "min-h-6"}`}>
                  <Skeleton width="min(85%, 12rem)" height={14} radius="none" />
                  {showArtist && <Skeleton width="min(65%, 8rem)" height={12} radius="none" />}
                </div>
              </td>
              {duration && (
                <td>
                  <Skeleton width={33} height={12} radius="none" />
                </td>
              )}
              {(time || counts) && (
                <td className={time ? chartTimeCellClass : chartBarCellClass}>
                  {time || compact ? (
                    <Skeleton width={56} height={12} radius="none" className="ms-auto" />
                  ) : (
                    <div className={`${chartBarClass} min-w-6`}>
                      <Skeleton width={`${85 - (index % 5) * 12}%`} radius="none" />
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  );
}

export function LoveButton({
  track,
  loved,
  onChange,
  hero,
}: {
  track: { id?: number; trackId?: number; artist: string; title: string };
  loved: boolean | number;
  onChange?: (v: boolean) => void;
  hero?: boolean;
}) {
  const { me } = useAuth();
  const nav = useNavigate();
  const [on, setOn] = useState(!!loved);
  useEffect(() => setOn(!!loved), [loved]);
  const toggle = () => {
    if (!me) return nav("/login");
    const next = !on;
    setOn(next);
    api<Loved>("/love", { body: { artist: track.artist, track: track.title, loved: next } }).then(
      () => {
        onChange?.(next);
      },
      () => setOn(!next)
    );
  };
  return (
    <Button
      kind={
        (hero
          ? "btn ghost sq love"
          : "love [border:0] [background:none] p-[4px] text-[20px] leading-none [&:where(:not(:hover,.on))]:text-site-muted") +
        (on ? " on" : "")
      }
      aria-pressed={on}
      aria-label={on ? t("user.unloveTrack") : t("user.loveTrack")}
      title={on ? t("user.unlove") : t("user.love")}
      onClick={toggle}
    >
      <HeartIcon on={on} />
    </Button>
  );
}

type Row = {
  id?: number;
  trackId?: number;
  title: string;
  artist: string;
  album?: string | null;
  albumArtist?: string | null;
  image?: string | null;
  duration?: number;
  playcount?: number;
  listeners?: number;
  loved?: number | boolean;
  playedAt?: number;
  position?: number;
};
/** A row as `actions` sees it: one of the items, or the "scrobbling now" row put in front of them. */
export type TrackRow<R extends Row> = (R & { _np?: false }) | (Row & { _np: true });
export function TrackList<R extends Row>({
  items,
  count,
  rank,
  time,
  showArtist = true,
  showDuration,
  nowPlaying,
  actions,
  description,
  timeActions,
  rowId,
  onSelect,
  numbered,
  compact,
  countLink,
}: {
  items: R[];
  count?: "playcount" | "listeners";
  rank?: number;
  time?: boolean;
  showArtist?: boolean;
  showDuration?: boolean;
  nowPlaying?: Row | null;
  actions?: (row: TrackRow<R>) => ReactNode;
  description?: (row: R) => ReactNode;
  timeActions?: (row: R) => ReactNode;
  rowId?: (row: R) => string;
  onSelect?: (row: R, e: { shiftKey: boolean }) => void;
  numbered?: boolean;
  compact?: boolean;
  countLink?: (row: R) => CountLink;
}) {
  const rows = useMemo<TrackRow<R>[]>(
    () => (nowPlaying ? [{ ...nowPlaying, _np: true }, ...items] : items),
    [items, nowPlaying]
  );
  const max = useMemo(() => (count ? items.reduce((m, i) => Math.max(m, i[count] || 0), 1) : 1), [items, count]);
  const queue = useMemo<PTrack[]>(
    () =>
      rows.map((r) => ({
        title: r.title,
        artist: r.artist,
        album: r.album,
        albumArtist: r.albumArtist,
        image: r.image,
        duration: r.duration,
      })),
    [rows]
  );
  const body = useMemo(
    () =>
      rows.map((r, i) => (
        <TrackListRow
          key={(r._np ? undefined : rowId?.(r)) ?? r.id ?? `${r.artist}-${r.title}-${i}`}
          row={r}
          index={i}
          queue={queue}
          max={max}
          count={count}
          rank={rank}
          time={time}
          showArtist={showArtist}
          showDuration={showDuration}
          nowPlaying={nowPlaying}
          actions={actions}
          description={description}
          timeActions={timeActions}
          rowId={rowId}
          onSelect={onSelect}
          numbered={numbered}
          compact={compact}
          countLink={r._np ? undefined : countLink?.(r)}
        />
      )),
    [
      rows,
      queue,
      max,
      count,
      rank,
      time,
      showArtist,
      showDuration,
      nowPlaying,
      actions,
      description,
      timeActions,
      rowId,
      onSelect,
      numbered,
      compact,
      countLink,
    ]
  );
  if (!rows.length) return <Empty>{t("user.noTracks")}</Empty>;
  return (
    <table
      className={`${compact ? compactChartTableClass : chartTableClass} [&_tr[id^=scrobble-]]:scroll-mt-[80px] [&_tr.selectable]:cursor-pointer [&_tr:has(.dismiss.on)>td:not(.c-actions)]:opacity-35`}
    >
      <thead className="sr-only">
        <tr>
          {(rank !== undefined || numbered) && (
            <th scope="col">{numbered ? t("user.colPosition") : t("user.colRank")}</th>
          )}
          <th scope="col">{t("user.colPlayback")}</th>
          <th scope="col">{t("user.colArtwork")}</th>
          {!compact && <th scope="col">{t("user.love")}</th>}
          <th scope="col">{t("user.colTrack")}</th>
          {showDuration && <th scope="col">{t("user.colDuration")}</th>}
          {actions && <th scope="col">{t("user.colActions")}</th>}
          {count && <th scope="col">{count === "listeners" ? t("user.colListeners") : t("user.statScrobbles")}</th>}
          {time && <th scope="col">{t("user.colPlayed")}</th>}
        </tr>
      </thead>
      <tbody>{body}</tbody>
    </table>
  );
}

export function TrackListRow<R extends Row>({
  row: r,
  index: i,
  queue,
  max,
  count,
  rank,
  time,
  showArtist = true,
  showDuration,
  nowPlaying,
  actions,
  description,
  timeActions,
  rowId,
  onSelect,
  numbered,
  compact,
  countLink,
}: {
  row: TrackRow<R>;
  index: number;
  queue: PTrack[];
  max: number;
  count?: "playcount" | "listeners";
  rank?: number;
  time?: boolean;
  showArtist?: boolean;
  showDuration?: boolean;
  nowPlaying?: Row | null;
  actions?: (row: TrackRow<R>) => ReactNode;
  description?: (row: R) => ReactNode;
  timeActions?: (row: R) => ReactNode;
  rowId?: (row: R) => string;
  onSelect?: (row: R, e: { shiftKey: boolean }) => void;
  numbered?: boolean;
  compact?: boolean;
  countLink?: CountLink;
}) {
  return (
    <tr
      id={r._np ? undefined : rowId?.(r)}
      className={r._np ? "now" : onSelect ? "selectable" : ""}
      onMouseDownCapture={
        onSelect && !r._np
          ? (e) => {
              if (e.button !== 0) return;
              const target = e.target as Element;
              // In-app links navigate on mousedown, before the selection click.
              if (target.closest("a")) e.preventDefault();
              // Shift-click must not highlight row text while range-selecting; leave controls alone.
              else if (e.shiftKey && !target.closest("button, input, label")) e.preventDefault();
            }
          : undefined
      }
      onClickCapture={
        onSelect && !r._np
          ? (e) => {
              if ((e.target as Element).closest("button, input, label")) return;
              e.preventDefault();
              e.stopPropagation();
              onSelect(r, { shiftKey: e.shiftKey });
            }
          : undefined
      }
      onContextMenu={
        timeActions && !r._np
          ? (e) => {
              if (e.defaultPrevented) return;
              const trigger = e.currentTarget.querySelector<HTMLElement>("[data-scrobble-context-trigger]");
              if (!trigger) return;
              e.preventDefault();
              // ContextMenu cannot wrap table rows, so forward their cursor coordinates.
              trigger.dispatchEvent(
                new MouseEvent("contextmenu", {
                  bubbles: true,
                  cancelable: true,
                  clientX: e.clientX,
                  clientY: e.clientY,
                  detail: e.detail,
                  button: 2,
                })
              );
            }
          : undefined
      }
    >
      {(rank !== undefined || numbered) && (
        <td className={chartRankCellClass}>{numbered ? r.position : rank! + i - (nowPlaying ? 1 : 0)}</td>
      )}
      <td className={chartPlayCellClass}>
        <PlayButton queue={queue} index={i} />
      </td>
      <td className={chartArtCellClass}>
        <Link
          to={r.album ? albumUrl(r.albumArtist ?? r.artist, r.album) : trackUrl(r.artist, r.title)}
          aria-label={r.album || r.title}
          tabIndex={-1}
        >
          <TrackRowArtwork artist={r.albumArtist ?? r.artist} album={r.album} image={r.image} />
        </Link>
      </td>
      {!compact && (
        <td
          className={`${chartLoveCellClass} pointer-coarse:[&_.astryx-button]:relative pointer-coarse:[&_.astryx-button]:after:absolute pointer-coarse:[&_.astryx-button]:after:inset-[-6px]`}
        >
          <LoveButton track={r} loved={!!r.loved} />
        </td>
      )}
      <td className={chartNameCellClass}>
        <Link className="strong" to={trackUrl(r.artist, r.title)}>
          {r.title}
        </Link>
        {showArtist && (
          <Link className="muted" to={artistUrl(r.artist)}>
            {r.artist}
          </Link>
        )}
        {!r._np && description?.(r)}
      </td>
      {showDuration && (
        <td className="c-dur whitespace-nowrap text-end text-[14px] text-site-muted tabular-nums">
          {dur(r.duration || 0)}
        </td>
      )}
      {actions && (
        <td className="c-actions whitespace-nowrap text-end upto-600:w-[1%] upto-600:px-[4px]">{actions(r)}</td>
      )}
      {count && (
        <CountCell
          value={r[count] || 0}
          max={max}
          unit={unitWord(count, r[count] || 0)}
          plain={compact}
          link={countLink}
        />
      )}
      {time && (
        <td className={chartTimeCellClass}>
          <div className="track-tail relative flex items-center justify-end has-[.scrobble-menu-trigger]:[--scrobble-action-size:28px] has-[.scrobble-menu-trigger]:[--scrobble-action-space:calc(var(--scrobble-action-size)+8px)] has-[.scrobble-menu-trigger]:min-h-[var(--scrobble-action-size)] has-[.scrobble-menu-trigger]:ps-[var(--scrobble-action-space)]">
            {r._np ? (
              <NowPlayingLabel className="upto-600:whitespace-normal" />
            ) : (
              <>
                <span className={trackTimeClass} title={dateTime(r.playedAt!)}>
                  {ago(r.playedAt!)}
                </span>
                {timeActions && (
                  <div className="track-time-actions [.track-tail:has(.scrobble-menu-trigger)>&]:absolute [.track-tail:has(.scrobble-menu-trigger)>&]:end-0 [.track-tail:has(.scrobble-menu-trigger)>&]:top-1/2 [.track-tail:has(.scrobble-menu-trigger)>&]:[translate:0_-50%]">
                    {timeActions(r)}
                  </div>
                )}
              </>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

type RankCount = "playcount" | "listeners" | "count";

const trackTimeClass =
  "track-time [.track-tail:has(.scrobble-menu-trigger)>&]:whitespace-nowrap " +
  "[.chartlist_tr:is(:hover,:has(:focus-visible))_.track-tail:has(.scrobble-menu-trigger)>&]:[translate:calc(-1*var(--scrobble-action-space))_0] " +
  "[@media(hover:none)]:[.track-tail:has(.scrobble-menu-trigger)>&]:[translate:calc(-1*var(--scrobble-action-space))_0] " +
  "[.track-tail:has(.scrobble-menu-trigger[aria-expanded=true])>&]:[translate:calc(-1*var(--scrobble-action-space))_0]";

const equalizerBarClass =
  "w-[3px] bg-current animate-[eq_0.9s_ease-in-out_infinite_alternate] motion-reduce:h-2 motion-reduce:animate-none";

export function NowPlayingLabel({ className }: { className: string }) {
  return (
    <span className={`np whitespace-nowrap font-semibold text-[color:var(--np)] ${className}`}>
      {t("user.scrobblingNow")}{" "}
      <i className="eq ms-[3px] inline-flex h-[11px] items-end gap-[2px]">
        <i className={equalizerBarClass} />
        <i className={`${equalizerBarClass} [animation-delay:-0.3s]`} />
        <i className={`${equalizerBarClass} [animation-delay:-0.6s]`} />
      </i>
    </span>
  );
}

function TrackRowArtwork({ artist, album, image }: { artist: string; album?: string | null; image?: string | null }) {
  const favorite = useTrackArtwork(artist, album, image);
  return <Art image={image} preferred={favorite} />;
}
function unitWord(count: RankCount, value: number) {
  if (count === "listeners") return t("user.listenersWord", { count: value });
  if (count === "count") return t("user.taggingsWord", { count: value });
  return t("user.scrobblesWord", { count: value });
}

type CountLink = { to: string; label: string };

function CountCell({
  value,
  max,
  unit,
  plain,
  link,
}: {
  value: number;
  max: number;
  unit: string;
  plain?: boolean;
  link?: CountLink;
}) {
  const text = (
    <>
      {num(value)} {unit}
    </>
  );
  if (plain) {
    return (
      <td
        className={`c-count ${chartNumberClass} whitespace-nowrap text-end text-site-muted [.chartlist.slim_&]:w-[1%]`}
      >
        {link ? (
          <Link to={link.to} aria-label={link.label}>
            {text}
          </Link>
        ) : (
          text
        )}
      </td>
    );
  }
  const bar = (
    <>
      <span style={{ width: `${(value / max) * 100}%` }} />
      <b>{num(value)}</b> <em>{unit}</em>
    </>
  );
  return (
    <td className={chartBarCellClass}>
      {link ? (
        <Link className={chartBarClass} to={link.to} aria-label={link.label}>
          {bar}
        </Link>
      ) : (
        <span className={chartBarClass}>{bar}</span>
      )}
    </td>
  );
}

type RankItem = TopArtist | TopAlbum | TopTrack | TagCount | ChartTag;
function rankValue(r: RankItem, count: RankCount) {
  if (count === "count") return ("count" in r ? r.count : 0) || 0;
  if (count === "playcount") return ("playcount" in r ? r.playcount : 0) || 0;
  return ("listeners" in r ? r.listeners : 0) || 0;
}
function rankUrl(kind: "artist" | "album" | "tag", name: string, artist: string) {
  if (kind === "artist") return artistUrl(name);
  if (kind === "tag") return tagUrl(name);
  return albumUrl(artist, name);
}
export function RankList<R extends RankItem>({
  items,
  kind,
  rank = 1,
  count = kind === "tag" ? "count" : "playcount",
  compact,
  countLink,
}: {
  items: R[];
  kind: "artist" | "album" | "tag";
  rank?: number;
  count?: RankCount;
  compact?: boolean;
  countLink?: (row: R) => CountLink;
}) {
  const max = Math.max(1, ...items.map((i) => rankValue(i, count)));
  if (!items.length) return <Empty>{t("user.nothingForPeriod")}</Empty>;
  return (
    <table className={compact ? compactChartTableClass : chartTableClass}>
      <tbody>
        {items.map((r, i) => {
          const name = "title" in r ? r.title : r.name;
          const artist = "artist" in r ? r.artist : "";
          const image = "image" in r ? r.image : null;
          const to = rankUrl(kind, name, artist);
          return (
            <tr key={"id" in r ? r.id : r.name}>
              <td className={chartRankCellClass}>{rank + i}</td>
              {kind !== "tag" && (
                <td className={`${chartArtCellClass}${kind === "artist" ? " round [&_.art]:rounded-none" : ""}`}>
                  <Link to={to} tabIndex={-1}>
                    <Art image={image} kind={kind} itemId={"id" in r ? r.id : undefined} />
                  </Link>
                </td>
              )}
              <td className={chartNameCellClass}>
                <Link className="strong" to={to}>
                  {name}
                </Link>
                {kind === "album" && (
                  <Link className="muted" to={artistUrl(artist)}>
                    {artist}
                  </Link>
                )}
              </td>
              <CountCell
                value={rankValue(r, count)}
                max={max}
                unit={unitWord(count, rankValue(r, count))}
                plain={compact}
                link={countLink?.(r)}
              />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type CardKind = "artist" | "album";
type CardItem =
  | { id?: number; name: string; image?: string | null; listeners?: number }
  | { id?: number; title: string; artist: string; image?: string | null; listeners?: number };
const cardName = (it: CardItem) => ("name" in it ? it.name : it.title);
const listeners = (count: number) => t("user.listenerCount", { count });

export const musicCardClass =
  "mcard flex min-w-0 flex-col text-site-ink hover:text-site-ink [&_.art]:mb-2 " +
  "[&_strong]:truncate [&_strong]:text-[16px] [&_strong]:leading-[1.25] [.side_&]:[&_strong]:text-[14px] " +
  "[&_span]:truncate [&_span]:text-[13px] [&_span]:text-site-muted hover:[&_strong]:underline";
const cardGridClass = [
  "cardgrid grid grid-cols-[repeat(var(--cols,6),minmax(0,1fr))]",
  "[@media(min-width:701px)]:[.section:has(>_.section-head_>_.more)_&[data-cols='6']_>:is(:nth-child(6n+1):not(:first-child):nth-last-child(-n+5),:nth-child(6n+1):not(:first-child):nth-last-child(-n+5)~*)]:hidden",
  "[@media(min-width:701px)]:[.section:has(>_.section-head_>_.more)_&[data-cols='4']_>:is(:nth-child(4n+1):not(:first-child):nth-last-child(-n+3),:nth-child(4n+1):not(:first-child):nth-last-child(-n+3)~*)]:hidden",
  "[@media(601px<=width<=700px)]:[.section:has(>_.section-head_>_.more)_&:is([data-cols='6'],[data-cols='5'],[data-cols='4'])_>:is(:nth-child(4n+1):not(:first-child):nth-last-child(-n+3),:nth-child(4n+1):not(:first-child):nth-last-child(-n+3)~*)]:hidden",
  "upto-600:[.section:has(>_.section-head_>_.more)_&[data-cols]:not([data-cols='6'],[data-cols='5'],[data-cols='4'])_>:nth-child(2n+1):not(:first-child):last-child]:hidden",
  "upto-600:[.section:has(>_.section-head_>_.more)_&:is([data-cols='6'],[data-cols='5'],[data-cols='4'])_>:is(:nth-child(3n+1):not(:first-child):nth-last-child(-n+2),:nth-child(3n+1):not(:first-child):nth-last-child(-n+2)~*)]:hidden",
].join(" ");
const belowCardGridClass = `${cardGridClass} below [gap:22px_18px] [.side_&]:gap-3`;
const releaseCardClass =
  "rcard-img relative block text-white hover:text-white after:absolute after:inset-[40%_0_0] " +
  "after:bg-[linear-gradient(transparent,rgba(0,0,0,0.8))] hover:[&_strong]:underline";
const releaseCaptionClass = "rcard-cap absolute z-2 flex flex-col";
const releaseTitleClass = "leading-[1.2]";
const releaseSubtitleClass = "truncate opacity-[0.88]";

const mediaCaptionClass =
  `${releaseCaptionClass} start-3 end-3 bottom-2.5 ` +
  "[.cardgrid:is([data-cols='5'],[data-cols='6'])_&]:[inset-inline:9px] " +
  "[.cardgrid:is([data-cols='5'],[data-cols='6'])_&]:bottom-2 [.side_.cardgrid_&]:[inset-inline:9px] " +
  "[.side_.cardgrid_&]:bottom-2 [.tiles_&]:upto-600:[inset-inline:8px] " +
  "[.tiles_&]:upto-600:bottom-2";
const mediaTitleClass =
  `${releaseTitleClass} truncate text-[18px] ` +
  "[.cardgrid:is([data-cols='5'],[data-cols='6'])_&]:text-[15px] [.side_.cardgrid_&]:text-[15px] " +
  "[.cardgrid.lead>:first-child_&]:text-[24px] [.tiles_&]:text-[16px] [.tiles_&]:upto-600:text-[14px]";
const mediaSubtitleClass =
  `${releaseSubtitleClass} text-[13px] ` +
  "[.cardgrid:is([data-cols='5'],[data-cols='6'])_&]:text-[12px] [.side_.cardgrid_&]:text-[12px]";
const cardGridLargeColumns = "[@media(min-width:601px)_and_(max-width:700px)]:grid-cols-4 upto-600:grid-cols-3";
export const sixColumnBelowGridClass = `${belowCardGridClass} upto-700:grid-cols-3`;

function MediaCard({ kind, item, sub, below }: { kind: CardKind; item: CardItem; sub?: ReactNode; below?: boolean }) {
  const name = cardName(item);
  const artist = "artist" in item ? item.artist : "";
  const to = kind === "artist" ? artistUrl(name) : albumUrl(artist, name);
  if (below) {
    let caption = sub;
    if (!caption && item.listeners != null) caption = <span>{listeners(item.listeners)}</span>;
    else if (!caption && kind === "album") caption = <span>{artist}</span>;
    return (
      <Link
        className={`${musicCardClass} ${kind}${kind === "artist" ? " text-start [&_.art]:rounded-none" : ""}`}
        to={to}
      >
        <Art image={item.image} kind={kind} itemId={item.id} />
        <strong>{name}</strong>
        {caption}
      </Link>
    );
  }
  return (
    <Link className={releaseCardClass} to={to}>
      <Art image={item.image} kind={kind} itemId={item.id} />
      <span className={mediaCaptionClass}>
        <strong className={mediaTitleClass}>{name}</strong>
        {kind === "album" && <span className={mediaSubtitleClass}>{artist}</span>}
        {sub ? (
          <span className={mediaSubtitleClass}>{sub}</span>
        ) : (
          kind === "artist" &&
          item.listeners != null && <span className={mediaSubtitleClass}>{listeners(item.listeners)}</span>
        )}
      </span>
    </Link>
  );
}

const tiles =
  "tiles grid grid-cols-4 gap-0 upto-700:grid-cols-2 " +
  "upto-700:[&>:last-child:nth-child(odd)]:col-span-full " +
  "upto-700:[&>:last-child:nth-child(odd)_.art]:aspect-[2/1]";

export function Grid<T extends CardItem>({
  items,
  kind,
  sub,
  cols = 6,
  lead,
  flush,
  below,
}: {
  items: T[];
  kind: CardKind;
  sub?: (i: T) => ReactNode;
  cols?: number;
  lead?: boolean;
  flush?: boolean;
  below?: boolean;
}) {
  if (!items.length) return <Empty>{t("user.nothingYet")}</Empty>;
  return (
    <GridLayout cols={cols} lead={lead} flush={flush} below={below}>
      {items.map((it) => (
        <MediaCard key={it.id ?? cardName(it)} kind={kind} item={it} sub={sub?.(it)} below={!flush && below} />
      ))}
    </GridLayout>
  );
}

function GridLayout({
  children,
  cols,
  lead,
  flush,
  below,
}: {
  children: ReactNode;
  cols: number;
  lead?: boolean;
  flush?: boolean;
  below?: boolean;
}) {
  if (flush) return <div className={tiles}>{children}</div>;
  const style: CSSProperties & { "--cols": number } = { "--cols": cols };
  let className = `${cardGridClass} [gap:18px_14px]`;
  if (lead) {
    className =
      `${className} lead [&>:first-child]:col-span-2 [&>:first-child]:row-span-2 ` +
      "upto-700:[&>:first-child]:row-auto upto-600:[&>:first-child]:col-auto";
  } else if (below) className = belowCardGridClass;
  if (below && !lead && cols === 6) className = sixColumnBelowGridClass;
  else if (below && !lead && cols === 4) className += " upto-700:grid-cols-2";
  else if (cols === 5 || cols === 6) className += ` ${cardGridLargeColumns}`;
  else className += cols === 4 ? " upto-600:grid-cols-3" : " upto-600:grid-cols-2";
  if (lead || !below) className += " upto-600:[gap:14px_10px]";
  return (
    <div className={className} data-cols={cols} style={style}>
      {children}
    </div>
  );
}

export function GridSkeleton({
  cols = 4,
  count = cols,
  below,
  flush,
}: {
  cols?: number;
  count?: number;
  below?: boolean;
  flush?: boolean;
}) {
  return (
    <Loading>
      <GridLayout cols={cols} below={below} flush={flush}>
        {Array.from({ length: count }, (_, index) => (
          <div key={index} aria-hidden="true">
            <div className="art aspect-square">
              <Skeleton radius="none" />
            </div>
            {below && (
              <div className="grid h-[45px] content-center gap-1.5">
                <Skeleton width="83%" height={14} radius="none" />
                <Skeleton width="64%" height={11} radius="none" />
              </div>
            )}
          </div>
        ))}
      </GridLayout>
    </Loading>
  );
}

const REC_KIND = {
  artist: { Badge: StarIcon, color: "bg-[#f08a1c]" },
  album: { Badge: DiscIcon, color: "bg-[#2e9d5b]" },
  track: { Badge: MusicIcon, color: "bg-[#2f7fd6]" },
};
const recTitle = (kind: keyof typeof REC_KIND) => {
  if (kind === "artist") return t("user.typeArtist");
  if (kind === "album") return t("user.typeAlbum");
  return t("user.typeTrack");
};
const rec = "rec break-inside-avoid m-0 mb-5 min-[601px]:max-[900px]:mb-4 max-[600px]:mb-2.5";
const recBadge =
  "absolute z-2 end-2.5 size-[30px] rounded-[50%] grid place-items-center " +
  "text-white border-2 border-white [&_svg]:size-[15px] " +
  "max-[600px]:size-6 max-[600px]:end-1.5 max-[600px]:[&_svg]:size-3";
const recWhy =
  "m-0 py-3 pe-12 ps-3 bg-site-panel border border-site-line [border-top:0] text-[13.5px] leading-[1.4] " +
  "text-site-ink-2 [&_a]:text-site-link max-[600px]:py-2 max-[600px]:pe-[30px] max-[600px]:ps-2 max-[600px]:text-[12.5px] " +
  "[.rec:has(.dismiss.on)_&]:opacity-35";
const recCaptionClass =
  `${releaseCaptionClass} start-3 end-11 bottom-2.5 upto-600:start-2 ` + "upto-600:end-[30px] upto-600:bottom-2";
const recSubtitleClass = `${releaseSubtitleClass} text-[13px] upto-600:text-[12px]`;
const recImageClass =
  "rec-img relative [&>.play-btn]:absolute [&>.play-btn]:start-2.5 [&>.play-btn]:top-2.5 [&>.play-btn]:z-2 " +
  "[&>.play-btn]:size-9 [&>.play-btn]:min-h-9 [&>.play-btn]:rounded-[50%] [&>.play-btn]:border-0 [&>.play-btn]:p-0 " +
  "[&>.play-btn]:bg-black/45 [&>.play-btn]:text-white [&>.play-btn]:shadow-none " +
  "[&>.play-btn]:transition-[background-color,opacity] [&>.play-btn]:duration-150 " +
  "[&>.play-btn:hover:not(.on)]:bg-black/65 [&>.play-btn:hover:not(.on)]:text-white " +
  "[&>.play-btn.on]:bg-site-accent [&>.play-btn.on]:text-site-on-accent " +
  "upto-600:[&>.play-btn]:start-1.5 upto-600:[&>.play-btn]:top-1.5 " +
  "upto-600:[&>.play-btn]:size-[30px] upto-600:[&>.play-btn]:min-h-[30px]";
const recDismissClass =
  "absolute end-2.5 top-2.5 z-2 size-9 min-h-9 rounded-[50%] border-0 bg-black/45 text-white " +
  "transition-[background-color,opacity] duration-150 [&:hover]:bg-black/65 [&:hover]:text-white " +
  "upto-600:end-1.5 upto-600:top-1.5 " +
  "upto-600:size-[30px] upto-600:min-h-[30px]";
const trackDismissClass = "size-7 bg-transparent text-site-muted [&:is(:hover,.on)]:text-site-ink";
const dismissVisibilityClass =
  "[@media(hover:hover)]:[&:not(.on)]:opacity-0 " +
  "[@media(hover:hover)]:[:is(.rec,tr):is(:hover,:focus-within)_&:not(.on)]:opacity-100";

export function RecCardsSkeleton({ className, count, mixed }: { className: string; count: number; mixed?: boolean }) {
  return (
    <Loading className={className}>
      {Array.from({ length: count }, (_, index) => (
        <article className={rec} key={index} aria-hidden="true">
          <div className={recImageClass}>
            <div className="aspect-square bg-site-panel">
              <Skeleton radius="none" />
            </div>
            <div className={`${recCaptionClass} gap-1`}>
              <Skeleton width="82%" height={17} radius="none" />
              <Skeleton width="58%" height={12} radius="none" />
            </div>
            <div className={`${recBadge} -bottom-3.5 overflow-hidden bg-site-card max-[600px]:-bottom-3`}>
              <Skeleton radius="none" />
            </div>
            {mixed && index % 3 === 2 && (
              <div className="absolute start-2.5 top-2.5 size-9 overflow-hidden rounded-[50%] bg-site-card upto-600:start-1.5 upto-600:top-1.5 upto-600:size-[30px]">
                <Skeleton radius="none" />
              </div>
            )}
          </div>
          <div className={`${recWhy} grid gap-1.5`}>
            <Skeleton width="94%" height={13} radius="none" />
            <Skeleton width="68%" height={12} radius="none" />
          </div>
        </article>
      ))}
    </Loading>
  );
}

function artistReasonText(reason: ArtistRecommendationReason) {
  if (reason.kind === "neighbours") return t("user.popularWithListeners");
  if (reason.kind === "taste") return t("music.recListeningModel");
  const similar = reason.artists.map((name, i) => (
    <span key={name}>
      {i > 0 && t("user.similarJoin")}
      <Link to={artistUrl(name)}>{name}</Link>
    </span>
  ));
  return similar.length ? tx("user.similarTo", { similar }) : null;
}

export function recommendationReasonText(reason?: RecommendationReason) {
  if (!reason) return null;
  if (reason.kind === "familiarArtist") {
    return tx("music.recFromListeningArtist", { artist: <Link to={artistUrl(reason.artist)}>{reason.artist}</Link> });
  }
  if (reason.kind === "recommendedArtist") {
    const why = artistReasonText(reason.reason);
    return (
      why &&
      tx("music.recFromRecommendedArtist", {
        artist: <Link to={artistUrl(reason.artist)}>{reason.artist}</Link>,
        reason: why,
      })
    );
  }
  return artistReasonText(reason);
}

export function Dismiss({ kind, id, onArtwork }: { kind: DislikeKind; id: number; onArtwork?: boolean }) {
  const [on, setOn] = useState(false);
  const pending = useRef(false);
  const toggle = async () => {
    if (pending.current) return;
    pending.current = true;
    setOn(!on);
    try {
      await api("/recommended/dismiss", { body: { kind, id, dismissed: !on } });
      invalidateMatching((path) => path.startsWith("/recommended/dismissed?"));
    } catch {
      setOn(on);
    } finally {
      pending.current = false;
    }
  };
  const label = on ? t("user.undoNotInterested") : t("user.notInterested");
  return (
    <Button
      kind={`dismiss p-0 shadow-none ${dismissVisibilityClass} ${onArtwork ? recDismissClass : trackDismissClass}${on ? " on" : ""}`}
      type="button"
      aria-label={label}
      aria-pressed={on}
      title={label}
      onClick={toggle}
    >
      <ThumbsDownIcon on={on} />
    </Button>
  );
}

export function RecCard({
  kind,
  item,
}: {
  kind: "artist" | "album" | "track";
  item: Recommendation | RecommendedAlbum | RecommendedTrack;
}) {
  const why = recommendationReasonText(item.reason);
  const name = "name" in item ? item.name : item.title;
  const artist = "artist" in item ? item.artist : "";
  const album = "album" in item ? item.album : null;
  const duration = "duration" in item ? item.duration : 0;
  let to = trackUrl(artist, name);
  if (kind === "artist") to = artistUrl(name);
  else if (kind === "album") to = albumUrl(artist, name);
  const { Badge, color } = REC_KIND[kind];
  return (
    <article className={rec}>
      <div className={recImageClass}>
        <Link className={`${releaseCardClass} [.rec:has(.dismiss.on)_&]:opacity-35`} to={to}>
          <Art
            image={item.image}
            kind={kind === "artist" ? "artist" : "album"}
            itemId={kind === "track" ? undefined : item.id}
          />
          <span className={recCaptionClass}>
            <strong className={`${releaseTitleClass} line-clamp-2 text-[18px] upto-600:text-[14px]`}>
              {name}
              {kind === "track" && duration > 0 && (
                <i className="not-italic font-normal opacity-85"> ({dur(duration)})</i>
              )}
            </strong>
            {kind !== "artist" && <span className={recSubtitleClass}>{artist}</span>}
            {item.listeners != null && (
              <span className={`${recSubtitleClass} upto-600:[span+&]:hidden`}>{listeners(item.listeners)}</span>
            )}
          </span>
        </Link>
        {kind === "track" && <PlayButton queue={[{ title: name, artist, album, image: item.image, duration }]} />}
        <Dismiss kind={kind} id={item.id} onArtwork />
        <span
          className={`${recBadge} ${color} ${why ? "-bottom-3.5 max-[600px]:-bottom-3" : "bottom-2 max-[600px]:bottom-1.5"}`}
          title={recTitle(kind)}
        >
          <Badge />
        </span>
      </div>
      {why && <p className={recWhy}>{why}</p>}
    </article>
  );
}
const userListClass = "userlist m-0 list-none p-0";
const userListRow = "flex items-center gap-3 border-b border-site-line py-2.5";

export function UserListSkeleton({ count, avatar = 56, tail }: { count: number; avatar?: number; tail?: boolean }) {
  return (
    <Loading>
      <ul className={userListClass} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className={userListRow}>
            <div className="flex-none overflow-hidden rounded-[50%]" style={{ width: avatar, height: avatar }}>
              <Skeleton radius="none" />
            </div>
            <div className="grid grow gap-1.5">
              <Skeleton width="min(75%, 10rem)" height={16} radius="none" />
              <Skeleton width="min(65%, 8rem)" height={13} radius="none" />
            </div>
            {tail && <Skeleton width={56} height={13} radius="none" />}
          </li>
        ))}
      </ul>
    </Loading>
  );
}

export function UserList<U extends PublicUser & { playcount?: number }>({
  items,
  extra,
  avatar = 56,
}: {
  items: U[];
  extra?: (u: U) => ReactNode;
  avatar?: number;
}) {
  if (!items.length) return <Empty>{t("user.noOneHere")}</Empty>;
  return (
    <ul className={userListClass}>
      {items.map((u) => (
        <li key={u.username} className={userListRow}>
          <Avatar user={u} size={avatar} />
          <div className="grow [&>:not(.userlist-name)]:block [&>:not(.userlist-name)]:overflow-hidden [&>:not(.userlist-name)]:text-ellipsis">
            <span className="userlist-name flex items-center overflow-visible text-ellipsis">
              <Link
                className="strong min-w-0 truncate has-[[data-name-fx]]:flex-none has-[[data-name-fx]]:overflow-visible"
                to={userUrl(u.username)}
              >
                <Username user={u} />
              </Link>
              <UserLabels name={u.username} />
            </span>
            {(u.realname || u.country) && (
              <span className="muted small">
                {u.realname}
                {u.realname && u.country && " · "}
                {u.country && <CountryLabel country={u.country} />}
              </span>
            )}
            {extra?.(u)}
          </div>
          {u.playcount !== undefined && (
            <span className="muted small whitespace-nowrap">{t("user.scrobbleCount", { count: u.playcount })}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
export function FollowButton({
  username,
  following,
  onChange,
}: {
  username: string;
  following: boolean;
  onChange?: (v: boolean) => void;
}) {
  const { me } = useAuth();
  const nav = useNavigate();
  const [on, setOn] = useState(following);
  const pending = useRef(false);
  useEffect(() => setOn(following), [following]);
  if (me?.username === username) return null;
  const toggle = () => {
    if (!me) return nav("/login");
    if (pending.current) return;
    pending.current = true;
    const next = !on;
    setOn(next);
    api<FollowResult>("/follow", { body: { username, follow: next } })
      .then(
        () => onChange?.(next),
        () => setOn(!next)
      )
      .finally(() => {
        pending.current = false;
      });
  };
  return (
    <Button kind={on ? "btn ghost" : "btn"} onClick={toggle}>
      {on ? (
        <>
          <CheckIcon /> {t("user.following")}
        </>
      ) : (
        <>
          <PlusIcon /> {t("user.follow")}
        </>
      )}
    </Button>
  );
}
