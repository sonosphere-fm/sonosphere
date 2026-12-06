export { pageTitleClass } from "./page-title";
import { Lockup, Mark } from "./brand";
import { RightIcon, Spinner } from "../icons";
import { memo, Suspense, useRef, useState, type ReactNode, type Ref } from "react";
import { Button, Pages, RouteLink, Select } from "../kit";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { DatePicker } from "../datepicker";
import { imageUrl, periods, useParam, userUrl, type ApiError } from "../lib";
import { artFallbackClass, imageFrameClass, ImageWithFallback } from "./image";
import { useFavoriteArtwork } from "./favorite-artwork";
import { t } from "../i18n";
import { CosmeticAvatar } from "./cosmetics";
import type { UserAppearance } from "../../shared/username-fonts";
import { Mascot } from "./sonia";
import { tabsClass } from "./tab-classes";

export function Art({
  image,
  kind = "album",
  itemId,
  preferred,
  loading = "lazy",
}: {
  image?: string | null;
  kind?: "artist" | "album" | "user";
  itemId?: number;
  preferred?: string;
  loading?: "lazy" | "eager";
}) {
  const favorite = useFavoriteArtwork(kind === "user" ? null : image, kind === "user" ? undefined : kind, itemId);
  const displayed = preferred ?? favorite ?? image;
  const src = displayed ? imageUrl(displayed, "small") : null;
  const className = `art art-${kind} ${artFallbackClass}${kind === "user" ? " rounded-full" : ""}`;
  const fallback = (
    <svg
      className="absolute inset-0 size-full object-cover [border-radius:inherit]"
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      {kind === "album" ? (
        <path fillRule="evenodd" d="M50 20a30 30 0 1 0 0 60 30 30 0 0 0 0-60Zm0 21a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z" />
      ) : (
        <>
          <circle cx="50" cy="39" r="17" />
          <path d="M16 100c0-21 15-34 34-34s34 13 34 34Z" />
        </>
      )}
    </svg>
  );
  if (loading === "eager")
    return (
      <span className={`${imageFrameClass} ${className} art-eager aspect-square w-full`}>
        {fallback}
        {src && (
          <img key={src} src={src} alt="" loading={loading} onError={(event) => (event.currentTarget.hidden = true)} />
        )}
      </span>
    );
  return <ImageWithFallback src={src} alt="" className={className} fallback={fallback} />;
}

const stateClass = "px-[18px] py-[28px] text-center [&:not(:last-child)]:mb-[34px]";
export const errorStateClass = `state error ${stateClass} bg-[var(--bad-tint)] text-site-bad`;

export const Empty = ({ children }: { children: ReactNode }) => (
  <div
    className={`state empty ${stateClass} bg-site-panel text-site-muted [.mpage_&]:bg-none [.mpage_&]:bg-transparent [.mpage_&]:p-[4px_0_0] [.mpage_&]:text-start [.mpage_&]:text-[15px]`}
  >
    <Mascot className="mascot mx-auto mb-[12px] block w-[84px] [.mpage_&]:hidden" />
    {children}
  </div>
);
export function ErrorBox({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const heading = error.status === 404 ? t("common.nothingHere") : t("common.somethingWrong");
  const message = error.message.replace(/\.$/, "") === heading.replace(/\.$/, "") ? "" : error.message;
  return (
    <div className={errorStateClass}>
      <strong>{heading}</strong> {message}
      {onRetry && (
        <>
          {" "}
          <Button kind="link" type="button" onClick={onRetry}>
            {t("common.tryAgain")}
          </Button>
        </>
      )}
    </div>
  );
}

export function Async<T>({
  q,
  children,
}: {
  q: { data: T | null; error: ApiError | null; loading: boolean };
  children: (data: T) => ReactNode;
}) {
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return null;
  return <>{children(q.data)}</>;
}
export const sectionHeadingClass =
  "flex-1 text-[22px] [font-weight:700] tracking-[-0.015em] [.side_&]:text-[17px] " +
  "[.mpage_&]:flex-none [.mpage_&]:text-[24px] [.mpage_.side_&]:text-[20px] " +
  "[@media(max-width:900px)]:[.mpage_&]:text-[20px]";

export const sectionHeadClass = "section-head flex items-baseline gap-[12px] border-t-0 pt-0";
export const sectionMoreClass =
  "more whitespace-nowrap text-[14px] font-semibold normal-case tracking-normal text-site-link [font-family:var(--mono)] hover:[text-decoration:underline]";
export const sectionMoreFooterClass = "more-link [margin:12px_0_0] text-end [&_svg]:size-[14px]";
const badgeBaseClass =
  "badge inline-block [padding:1px_6px] text-[11px] tracking-[0.05em] uppercase [font-family:var(--mono)] [font-weight:500]";
export const badgeClass = `${badgeBaseClass} [background:var(--ink)] text-site-bg`;
export const badgeOffClass = `${badgeBaseClass} off [background:var(--fill)] text-site-muted`;
export const badgeWarnClass = `${badgeBaseClass} warn [background:var(--accent-tint)] text-site-ink`;
export const statLabelClass =
  "stat-label text-[11px] font-medium uppercase tracking-[0.08em] text-site-muted [font-family:var(--mono)]";
export const statValueClass =
  "stat-value font-site-display text-[24px]/[1.2] font-bold tracking-[-0.02em] " +
  "[&_a]:text-site-ink [&_a:hover]:text-site-link [.hero_&]:[&_a:hover]:underline " +
  "[@media(max-width:600px)]:text-[20px]";
export const boxedStatsClass =
  "stats boxed mb-[28px] flex flex-wrap gap-0 border-0 bg-site-panel " +
  "[&_.stat]:min-w-[140px] [&_.stat]:flex-1 [&_.stat]:p-[14px_18px] " +
  "[@media(max-width:600px)]:[&_.stat]:min-w-[50%] [@media(max-width:600px)]:[&_.stat]:[border-bottom:1px_solid_var(--line)]";
export const toolbarLayoutClass = "toolbar mb-[14px] flex flex-wrap items-center justify-between gap-[14px]";
export const toolbarClass = `${toolbarLayoutClass} [@media(max-width:600px)]:flex-col [@media(max-width:600px)]:items-stretch`;
export const sidebarLayoutClass =
  "[:where(.cols)>&]:[@media(600px<width<=900px)]:grid [:where(.cols)>&]:[@media(600px<width<=900px)]:grid-cols-2 " +
  "[:where(.cols)>&]:[@media(600px<width<=900px)]:items-start [:where(.cols)>&]:[@media(600px<width<=900px)]:gap-x-[28px] " +
  "[:where(.cols)>&]:[@media(max-width:600px)]:block [.cols>&]:[@media(max-width:900px)]:[&>:not(.section)]:col-span-full " +
  "[.cols>&]:[@media(max-width:900px)]:[&>.section]:mb-[24px] [.cols>&]:[@media(max-width:900px)]:[&>.section]:min-w-0";
export const sidebarClass = `side [background:none] p-0 ${sidebarLayoutClass}`;

export function Section({
  title,
  more,
  moreLabel = t("common.viewAll"),
  aside,
  foot,
  sub,
  sectionRef,
  children,
}: {
  title: ReactNode;
  more?: string;
  moreLabel?: string;
  aside?: ReactNode;
  foot?: boolean;
  sub?: boolean;
  sectionRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const Heading = sub ? "h3" : "h2";
  return (
    <section ref={sectionRef} className={sub ? "section sub" : "section"}>
      <header className={sectionHeadClass}>
        <Heading className={sub ? undefined : sectionHeadingClass}>
          {more ? <RouteLink href={more}>{title}</RouteLink> : title}
        </Heading>
        {aside}
        {more && !foot && (
          <RouteLink
            className={`${sectionMoreClass} pointer-coarse:inline-block pointer-coarse:-my-[10px] pointer-coarse:py-[10px]`}
            href={more}
          >
            {moreLabel} <RightIcon />
          </RouteLink>
        )}
      </header>
      {children}
      {more && foot && (
        <p className={sectionMoreFooterClass}>
          <RouteLink className={sectionMoreClass} href={more}>
            {moreLabel} <RightIcon />
          </RouteLink>
        </p>
      )}
    </section>
  );
}
export const Stat = ({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) => (
  <div className="stat">
    <div className={statLabelClass}>{label}</div>
    <div className={statValueClass}>{value}</div>
    {hint && <div className="stat-hint text-[13px] text-site-ink-2">{hint}</div>}
  </div>
);
export function Tabs({ items }: { items: [string, string, boolean?][] }) {
  return (
    <nav className={`${tabsClass} mb-6`}>
      {items.map(([to, label, end]) => (
        <NavLink key={to} to={to} end={end ?? false}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export const inlineFormClass =
  "inline-form my-[10px] flex flex-wrap items-center gap-[8px] pointer-coarse:[&>.astryx-button]:min-h-10 " +
  "[@media(max-width:600px)]:[&>:is(.field,.astryx-text-input,div:has(>.astryx-text-input))]:flex-[1_1_180px] " +
  "[@media(max-width:600px)]:[&>:is(.field,.astryx-text-input,div:has(>.astryx-text-input))]:min-w-0 " +
  "[@media(max-width:600px)]:[&>.check]:basis-full [@media(max-width:600px)]:[&>.check]:min-h-10 " +
  "[@media(max-width:600px)]:[&>.check]:flex [@media(max-width:600px)]:[&>.check]:items-center " +
  "[@media(max-width:600px)]:[&>.check]:gap-2 " +
  "[&:has(.astryx-text-input)>.astryx-button]:min-h-[40px] [&:has(.astryx-text-input)>.astryx-button]:px-[16px]";
function PeriodPicker({ def }: { def: string }) {
  const [period, setPeriod] = useParam("period", def);
  return <Select label={t("common.timePeriod")} value={period} onChange={setPeriod} options={periods()} />;
}

export function dayStart(day: string | null, end = false) {
  if (!day) return undefined;
  const midnight = new Date(day + "T00:00:00");
  if (end) midnight.setDate(midnight.getDate() + 1);
  return Math.floor(midnight.getTime() / 1000);
}

/** The picked period, or the picked days as Unix seconds, the last day included. */
export function useRange(def = "overall") {
  const [sp] = useSearchParams();
  return { period: sp.get("period") || def, from: dayStart(sp.get("from")), to: dayStart(sp.get("to"), true) };
}

/** A fixed period, or any span of days from the calendar. */
export function DateRange({ def = "overall" }: { def?: string }) {
  const [sp, setSp] = useSearchParams();
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";

  const set = (k: string, v: string) =>
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      if (v) n.set(k, v);
      else n.delete(k);
      n.delete("page");
      n.delete("before");
      return n;
    });

  const clear = () =>
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      n.delete("from");
      n.delete("to");
      n.delete("page");
      n.delete("before");
      return n;
    });

  return (
    <span
      className="daterange flex flex-wrap items-center gap-[8px_14px] text-[15px] text-site-muted
        [&_.astryx-selector]:h-[34px] [&_.astryx-selector]:min-h-[34px] [&_.astryx-selector]:px-[12px]
        [&_.astryx-selector]:py-0 [&_.astryx-selector]:text-[15px] [&_.astryx-selector]:font-normal
        [&_.astryx-selector]:text-site-ink"
    >
      <label className="inline-flex items-center gap-[8px]">
        {t("user.from")}{" "}
        <DatePicker
          compact
          label={t("user.from")}
          placeholder={t("user.anyDate")}
          value={from}
          onChange={(v) => set("from", v)}
          max={to || "now"}
        />
      </label>
      <label className="inline-flex items-center gap-[8px]">
        {t("user.toLower")}{" "}
        <DatePicker
          compact
          label={t("user.to")}
          placeholder={t("user.anyDate")}
          value={to}
          onChange={(v) => set("to", v)}
          min={from || undefined}
          max="now"
        />
      </label>
      {from || to ? (
        <Button kind="link" onClick={clear}>
          {t("user.clear")}
        </Button>
      ) : (
        <PeriodPicker def={def} />
      )}
    </span>
  );
}
export function Pager({ total, limit }: { total: number; limit: number }) {
  const [page, setPage] = useParam("page", "1");
  const pages = Math.ceil(total / limit);
  if (pages <= 1) return null;
  const go = (p: number) => {
    setPage(String(p));
    window.scrollTo({ top: 0 });
  };
  return <Pages page={Number(page)} pages={pages} onChange={go} />;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useAction({ immediate = false }: { immediate?: boolean } = {}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const lock = useRef(false);
  const run = async (fn: () => Promise<string | void>) => {
    if (lock.current) return;
    lock.current = true;
    if (immediate) setBusy(true);
    // only a request slow enough to notice puts a spinner in its button
    const slow = immediate ? undefined : setTimeout(() => setBusy(true), 150);
    try {
      const msg = (await fn()) || "";
      setError("");
      setDone(msg);
    } catch (e) {
      setDone("");
      setError(errorText(e));
    } finally {
      clearTimeout(slow);
      lock.current = false;
      setBusy(false);
    }
  };
  let note: ReactNode = null;
  if (error)
    note = (
      <p className="form-error" role="alert">
        {error}
      </p>
    );
  else if (done)
    note = (
      <p className="form-ok" role="status">
        {done}
      </p>
    );
  return { busy, run, note, error };
}
export const avatarFrameClass = "avatar block flex-none rounded-full bg-site-panel";

export const Avatar = memo(function Avatar({
  user,
  size = 40,
  plain,
}: {
  user: UserAppearance & { username: string; image?: string | null };
  size?: number;
  plain?: boolean;
}) {
  const picture = <Art image={user.image} kind="user" />;
  const inner =
    size < 40 ? (
      picture
    ) : (
      <CosmeticAvatar name={user.username} size={size} appearance={user}>
        {picture}
      </CosmeticAvatar>
    );
  return plain ? (
    <span
      className={`${avatarFrameClass} ${size >= 40 ? "overflow-visible" : "overflow-hidden"}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {inner}
    </span>
  ) : (
    <Link
      to={userUrl(user.username)}
      className={`${avatarFrameClass} ${size >= 40 ? "overflow-visible" : "overflow-hidden"}`}
      style={{ width: size, height: size }}
      aria-label={user.username}
    >
      {inner}
    </Link>
  );
});

export const Logo = () => (
  <span className="wordmark" role="img" aria-label="sonosphere">
    <Lockup />
    <Mark className="brand-mark logo-small" />
  </span>
);
export const Pane = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<Spinner page />}>{children}</Suspense>
);
