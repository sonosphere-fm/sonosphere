import {
  lazy,
  Suspense,
  useRef,
  type ChangeEvent,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { DropdownMenuItem } from "@astryxdesign/core/DropdownMenu";
import { t, tx } from "../../i18n";
import { Button, useConfirm } from "../../kit";
import { Link } from "react-router-dom";
import { api, imageUrl, invalidateAll, qs } from "../../lib";
import { sidebarLayoutClass, useAction } from "../../ui/base";
import { sidebarColumnTracks } from "../../ui/column-classes";
import { topTabsClass } from "../../ui/tab-classes";
import { BannerImage } from "../../ui/image";
import { useReportScrobbleReceipt } from "../../ui/scrobble-receipt";
import type { Recommended } from "../../../shared/home";
import type { ImageSaved } from "../../../shared/images";
import type { EditScope, ScrobblesDeleted } from "../../../shared/listening";
import type { Recommendation, RecommendedAlbum, RecommendedTrack } from "../../../shared/recommend";

type HeroProps = {
  art?: ReactNode;
  kicker?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  stats?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  tabs?: ReactNode;
  banner?: string | null;
  bannerBlur?: number;
};

const HERO_INNER = [
  "wrap hero-inner relative flex items-start gap-[26px] [@media(max-width:900px)]:gap-5",
  "[@media(max-width:600px)]:has-[>.hero-art]:grid [@media(max-width:600px)]:has-[>.hero-art]:grid-cols-[92px_minmax(0,1fr)]",
  "[@media(max-width:600px)]:has-[>.hero-art]:items-center [@media(max-width:600px)]:has-[>.hero-art]:gap-x-3.5 [@media(max-width:600px)]:has-[>.hero-art]:gap-y-2.5",
].join(" ");
const HERO_ART = [
  "hero-art min-w-0 flex-none [@media(width>900px)]:w-[190px] [@media(600px<width<=900px)]:w-[150px]",
  "has-[.art-user]:overflow-hidden has-[.art-user]:rounded-[50%] [&_.art-user]:overflow-hidden",
  "[.profile-theme_&:has(.cos-avatar)]:overflow-visible [.profile-theme_&:has(>.cos-avatar)]:[container-type:inline-size]",
  "[.profile-theme_&:has(.cos-acc-ears-cat)]:[--cos-rise:20cqw]",
  "[.profile-theme_&:has(.cos-acc-acc-horns,.cos-acc-acc-crown,.cos-acc-ears-wolf)]:[--cos-rise:27cqw]",
  "[.profile-theme_&:has(.cos-acc-ears-fox)]:[--cos-rise:40cqw] [.profile-theme_&:has(.cos-acc-ears-bunny)]:[--cos-rise:47cqw]",
  "[.profile-theme_&>.cos-avatar]:mt-[max(0px,var(--cos-rise,0px)-12px)]",
  "[@media(max-width:600px)]:col-start-1 [@media(max-width:600px)]:row-[1/span_3] [@media(max-width:600px)]:w-full [@media(max-width:600px)]:self-start",
].join(" ");
const HERO_BODY = [
  "hero-body flex min-w-0 flex-1 flex-col gap-3.5",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&]:contents",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>*]:col-span-full",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>:is(.kicker,h1,.hero-sub)]:[grid-column:2]",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>.kicker]:self-end",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>.kicker]:mb-[-6px]",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>h1]:self-center",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>.hero-sub]:self-start",
  "[@media(max-width:600px)]:[.hero-inner:has(>.hero-art)>&>.hero-sub]:text-[15px]",
].join(" ");

export const heroClass = [
  "hero relative overflow-hidden [border:0] text-site-ink [.profile-theme_&:has(.cos-avatar)]:overflow-visible",
  "[.profile-theme[data-profile-accent=custom]_&]:[border-top:3px_solid_var(--profile-accent)] [.profile-theme[data-profile-accent=custom]_&]:[background:var(--profile-surface)]",
  "[&_.muted]:text-site-muted [&_.stat-label]:text-site-muted [&_.stat-hint]:text-site-muted",
  "[&_.chip_b]:text-site-muted [&_.astryx-button.bare]:text-site-ink [&_.form-error]:text-site-bad",
  "[&_.astryx-button:not(.bare,.play-btn,[data-variant=primary])]:border-0",
  "[&_.astryx-button:not(.bare,.play-btn,[data-variant=primary])]:bg-site-bg",
  "[&_.astryx-button:not(.bare,.play-btn,[data-variant=primary])]:text-site-ink",
  "[&_.astryx-button:not(.bare,.play-btn,[data-variant=primary]):hover]:bg-site-card",
  "[&_a:is(.astryx-button,.chip):hover]:no-underline [&_.chip_a:hover]:no-underline",
  "[@media(max-width:600px)]:[&_.stats]:[gap:10px_20px] [@media(max-width:600px)]:[&_.stat-label]:text-[11px]",
  "[@media(max-width:600px)]:[&_.stat-value]:text-[19px] [@media(max-width:600px)]:[&_.row]:gap-2",
  "[@media(max-width:600px)]:[&_.row>.astryx-button]:flex-auto",
].join(" ");
export const heroTabsClass = "wrap hero-tabs relative z-2 pb-6 [&_.tabs]:mb-0 [&_.tabs:not(.wrap)]:ms-0";
export const heroHeadingClass =
  "wrap-anywhere tracking-[-0.03em] text-site-ink [.profile-theme[data-profile-accent=custom]_&]:text-[var(--profile-text)]";

export const homeSearchColumnsClass = `cols ${sidebarColumnTracks} items-stretch gap-0`;
export const homeSearchMainClass = [
  "main relative min-w-0 border-t-0 pt-7 pb-12 pe-8 [@media(max-width:900px)]:pe-0 [@media(max-width:900px)]:pb-6",
  "before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:border-t before:border-solid",
  "before:[border-image:linear-gradient(var(--line),var(--line))_1/1px_0_0/0_0_0_100vw]",
  "rtl:before:[border-image-outset:0_100vw_0_0] [@media(max-width:900px)]:before:hidden",
].join(" ");
export const homeSearchSideClass = [
  "side bg-site-panel border-s border-site-line pt-7 pb-12 ps-6 pe-0",
  "[--side-bleed:100vw] rtl:[--side-bleed:-100vw] [box-shadow:var(--side-bleed)_0_0_100vw_var(--panel)]",
  "[clip-path:inset(0_-100vw_0_0)] rtl:[clip-path:inset(0_0_0_-100vw)]",
  "[@media(max-width:900px)]:border-s-0 [@media(max-width:900px)]:[margin:0_-16px] [@media(max-width:900px)]:[padding:20px_16px]",
  "[@media(max-width:900px)]:[box-shadow:none] [@media(max-width:900px)]:[clip-path:none]",
  sidebarLayoutClass,
].join(" ");

export function Hero({ art, kicker, title, sub, stats, actions, children, tabs, banner, bannerBlur }: HeroProps) {
  const padding = tabs ? "" : "pb-[34px] [@media(max-width:600px)]:pb-[22px]";
  const background = banner ? "border-b-0 bg-site-bg" : "bg-site-panel";
  return (
    <div
      className={`${heroClass} ${background} pt-[34px] [@media(max-width:600px)]:pt-5 ${padding}`}
      style={banner && bannerBlur ? ({ "--banner-filter": `blur(${bannerBlur}px)` } as CSSProperties) : undefined}
    >
      {banner && <BannerImage src={imageUrl(banner)} loading="eager" />}
      <div className={HERO_INNER}>
        {art && <div className={HERO_ART}>{art}</div>}
        <div className={HERO_BODY}>
          {kicker && (
            <div className="kicker -mb-2 text-[13px] font-bold uppercase tracking-[0.08em] text-site-link [font-family:var(--mono)]">
              {kicker}
            </div>
          )}
          <h1
            className={`${heroHeadingClass} text-[44px] [@media(max-width:900px)]:text-[32px] [@media(max-width:600px)]:text-[28px]`}
          >
            {title}
          </h1>
          {sub && (
            <div className="hero-sub text-[17px] text-site-muted [&_a]:font-semibold [&_a]:text-site-link [&_a]:underline">
              {sub}
            </div>
          )}
          {stats && (
            <div className="stats mt-1 mb-1.5 flex flex-wrap gap-[28px] [@media(max-width:600px)]:gap-[16px_22px]">
              {stats}
            </div>
          )}
          {actions && (
            <div className="row [&>.astryx-button]:h-[44px] [&>.astryx-button]:text-[14px] [&>.astryx-button]:font-bold [&>.astryx-button_.ico]:text-[18px] [&>.astryx-button.sq]:w-[44px] [&>.astryx-button.sq]:min-w-[44px] [&>.astryx-button.sq]:flex-none [&>.astryx-button.sq]:p-0 [&>.astryx-button.sq_.ico]:text-[20px]">
              {actions}
            </div>
          )}
          {children}
        </div>
      </div>
      {tabs && <div className={`${heroTabsClass} mt-6`}>{tabs}</div>}
    </div>
  );
}

export function UploadImage({
  type,
  id,
  onDone,
}: {
  type: "artist" | "album" | "user";
  id?: number;
  onDone: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const act = useAction();

  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    act.run(async () => {
      await api<ImageSaved>(`/image${qs({ type, id })}`, { raw: f, headers: { "Content-Type": f.type } });
      onDone();
    });
    // Clear it so picking the same file again still fires change.
    e.target.value = "";
  };

  return (
    <>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} />
      <Button kind="btn ghost" type="button" loading={act.busy} onClick={() => input.current?.click()}>
        {t("music.uploadImage")}
      </Button>
      {act.note}
    </>
  );
}

export function RemoveScrobbles({
  scope,
  id,
  name,
  count,
}: {
  scope: EditScope;
  id: number;
  name: string;
  count: number;
}) {
  const confirm = useConfirm();
  const reportReceipt = useReportScrobbleReceipt();
  if (!count) return null;
  const params = { count, name: <b>{name}</b> };
  const body =
    scope === "artist"
      ? tx("music.removeScrobblesBy", params)
      : scope === "album"
        ? tx("music.removeScrobblesFrom", params)
        : tx("music.removeScrobblesOf", params);
  const remove = () =>
    confirm.ask({
      title: t("music.removeScrobblesTitle"),
      body: <>{body}</>,
      action: t("music.removeScrobblesAction", { count }),
      danger: true,
      run: async () => {
        const result = await api<ScrobblesDeleted>("/scrobbles/delete-by", { body: { scope, id } });
        reportReceipt(result);
        invalidateAll();
      },
    });
  return (
    <>
      <DropdownMenuItem label={t("music.removeScrobbles")} variant="destructive" onClick={remove} />
      {/* Outside the menu popover, which owns focus and hides its content when closed. */}
      {createPortal(confirm.dialog, document.body)}
    </>
  );
}

export type HomeTab = "home" | "artists" | "albums" | "releases" | "tracks" | "events" | "dismissed";

const homeTabs = (): [HomeTab, string, string][] => [
  ["home", t("music.allRecommendations"), "/"],
  ["artists", t("music.artists"), "/recommended"],
  ["albums", t("music.albums"), "/recommended?show=albums"],
  ["releases", t("music.newReleases"), "/recommended?show=releases"],
  ["tracks", t("music.tracks"), "/recommended?show=tracks"],
  ["events", t("music.events"), "/recommended?show=events"],
  ["dismissed", t("music.dismissedRecommendations"), "/recommended?show=dismissed"],
];

export function TopTabs({ children }: { children: ReactNode }) {
  return (
    <div className="top-tabs bg-site-panel py-3 [border-block-style:none]">
      <nav
        className={`wrap ${topTabsClass} ms-auto mb-0 overflow-x-auto [scrollbar-width:none] [&>:is(a,button)]:flex-none [&>:is(a,button)]:whitespace-nowrap`}
      >
        {children}
      </nav>
    </div>
  );
}

export function HomeTabs({ at }: { at: HomeTab }) {
  return (
    <TopTabs>
      {homeTabs().map(([k, l, to]) => (
        <Link key={k} className={at === k ? "active" : ""} to={to}>
          {l}
        </Link>
      ))}
    </TopTabs>
  );
}

type MixedRec = { kind: "artist" | "album" | "track"; item: Recommendation | RecommendedAlbum | RecommendedTrack };

// Interleaves one artist, one track and one album per round.
export function mixRecs(d: Pick<Recommended, "artists" | "tracks" | "albums">, limit = 15) {
  const out: MixedRec[] = [];
  for (let i = 0; out.length < limit && (i < d.artists.length || i < d.tracks.length || i < d.albums.length); i++) {
    const artist = d.artists[i];
    const track = d.tracks[i * 2];
    const album = d.albums[i];
    if (artist) out.push({ kind: "artist", item: artist });
    if (track) out.push({ kind: "track", item: track });
    if (album) out.push({ kind: "album", item: album });
  }
  return out.slice(0, limit);
}

export function ImportPrompt() {
  return (
    <div className="import-prompt mb-10 bg-site-panel px-7 py-8">
      <h2 className="m-0 mb-2 text-[26px]">{t("music.importTitle")}</h2>
      <p className="m-0 mb-5 max-w-[62ch] text-site-ink-2">{t("music.importBody")}</p>
      <div className="row">
        <Button kind="btn" href="/import">
          {t("music.importScrobbles")}
        </Button>
        <Button kind="btn ghost" href="/settings/applications">
          {t("music.connectPlayer")}
        </Button>
      </div>
    </div>
  );
}

const adminTools = () => import("../../admin/page-tools").then(async (m) => (await m.ready, m));
const LazyAdminItems = lazy(() => adminTools().then((m) => ({ default: m.AdminItems })));
const LazyAdminDialog = lazy(() => adminTools().then((m) => ({ default: m.AdminDialog })));

export function AdminItems(props: ComponentProps<typeof LazyAdminItems>) {
  return (
    <Suspense fallback={null}>
      <LazyAdminItems {...props} />
    </Suspense>
  );
}

export function AdminDialog(props: ComponentProps<typeof LazyAdminDialog>) {
  return (
    <Suspense fallback={null}>
      <LazyAdminDialog {...props} />
    </Suspense>
  );
}
