import { ChevronIcon, RightIcon } from "../../icons";
import { Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { t } from "../../i18n";
import { artistUrl, imageUrl, num, short, trackUrl, useApi, useAuth } from "../../lib";
import { Art, Avatar, Section, sidebarLayoutClass } from "../../ui/base";
import { ImageWithFallback } from "../../ui/image";
import { useFavoriteArtwork } from "../../ui/favorite-artwork";
import type { GalleryKind } from "../../../shared/images";
import { BarChart, weekTrend } from "../../ui/charts";
import { UserList } from "../../ui/lists";
import { WikiSummary } from "../../ui/wiki";
import type { Listener, TrendPoint } from "../../../shared/catalog";
import type { Charts } from "../../../shared/home";
import type { WikiVersion } from "../../../shared/wiki";
import { heroClass, heroHeadingClass, heroTabsClass } from "./shared";

type MusicHeroProps = {
  artwork?: { kind: GalleryKind; id: number };
  image?: string | null;
  cover?: boolean;
  imageHref?: string;
  imageCount?: number;
  over?: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
  stats?: ReactNode;
  cards?: ReactNode;
  tabs?: ReactNode;
  children?: ReactNode;
};

const luminance = ([r, g, b]: [number, number, number]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

// One 8x8 downsample gives both the edge strip that the hero background continues and the whole-picture
// brightness that decides the veil, so the cover is rasterized once.
function tintAndShade(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 8, 8);
  const px = ctx.getImageData(0, 0, 8, 8).data;
  const all = [0, 0, 0];
  const edge = [0, 0, 0];
  const edgeCols = document.dir === "rtl" ? [6, 7] : [0, 1];
  let edgeCount = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = (y * 8 + x) * 4;
      all[0] += px[i];
      all[1] += px[i + 1];
      all[2] += px[i + 2];
      if (edgeCols.includes(x)) {
        edge[0] += px[i];
        edge[1] += px[i + 1];
        edge[2] += px[i + 2];
        edgeCount++;
      }
    }
  }
  const whole = all.map((v) => Math.round(v / 64)) as [number, number, number];
  const strip = edge.map((v) => Math.round(v / edgeCount)) as [number, number, number];
  // Brighter edges get a weaker mix so white hero text keeps its contrast.
  const mix = Math.round(40 - 15 * luminance(strip));
  return {
    color: `color-mix(in oklab, rgb(${strip.join(" ")}) ${mix}%, var(--panel))`,
    shade: Math.max(0, luminance(whole) - 0.3),
  };
}

const MHERO = `${heroClass} bg-site-panel transition-[background-color] duration-500 p-0 min-h-[300px] flex flex-col max-[700px]:min-h-0`;
const MHERO_INNER =
  "wrap relative flex-1 flex flex-col justify-end gap-3.5 pt-14 pb-[26px] *:max-w-[760px] max-[700px]:pt-7 max-[700px]:pb-[18px] max-[700px]:gap-3";
const MHERO_OVER = "text-[18px] font-semibold -mb-2 max-[700px]:text-[15px] max-[700px]:-mb-1.5 [&_a]:text-site-link";
const MHERO_IMAGE = [
  "mhero-img absolute inset-y-0 end-0 w-[min(62%,900px)] bg-cover bg-center [&>img]:object-center",
  "[--mhero-mask:linear-gradient(to_right,transparent,#000_55%)] rtl:[--mhero-mask:linear-gradient(to_left,transparent,#000_55%)]",
  "[mask-image:var(--mhero-mask)] [-webkit-mask-image:var(--mhero-mask)]",
  "after:absolute after:inset-0 after:bg-[rgb(0_0_0/var(--mhero-shade,0))] after:transition-[background-color] after:duration-500",
  "[@media(max-width:700px)]:w-full [@media(max-width:700px)]:[--mhero-mask:linear-gradient(to_bottom,#000_40%,transparent)] [@media(max-width:700px)]:rtl:[--mhero-mask:linear-gradient(to_left,transparent,#000_55%)]",
  "[@media(max-width:700px)]:after:bg-[rgb(0_0_0/calc(var(--mhero-shade,0)*1.4))]",
].join(" ");
const MHERO_OPEN = [
  "mhero-open absolute inset-y-0 end-0 z-1 flex w-[min(28%,420px)] items-center justify-end px-[22px]",
  "focus-visible:outline-offset-[-3px] [@media(max-width:700px)]:hidden",
  "after:absolute after:inset-0 after:bg-[linear-gradient(to_left,rgb(0_0_0/0.8),rgb(0_0_0/0.45)_45%,transparent)]",
  "rtl:after:bg-[linear-gradient(to_right,rgb(0_0_0/0.8),rgb(0_0_0/0.45)_45%,transparent)]",
  "after:opacity-0 after:transition-opacity after:duration-[350ms] after:ease-[ease] [&:hover]:after:opacity-100 focus-visible:after:opacity-100",
].join(" ");
const MHERO_OPEN_LABEL = [
  "mhero-open-label relative z-1 inline-flex items-center gap-2.5 text-[18px] font-bold leading-[1.2]",
  "[text-shadow:0_0_10px_rgb(0_0_0/0.3)] [transform:translateX(-10px)] rtl:[transform:translateX(10px)] opacity-0",
  "[transition:opacity_0.25s_ease,transform_0.3s_ease]",
  "[.mhero-open:is(:hover,:focus-visible)_&]:opacity-100 [.mhero-open:is(:hover,:focus-visible)_&]:[transform:none] [.mhero-open:is(:hover,:focus-visible)_&]:delay-[60ms]",
].join(" ");

export const musicColumnsClass =
  "cols grid-cols-[minmax(0,1fr)_300px] gap-[44px] has-[>.side:empty]:grid-cols-[minmax(0,1fr)] [@media(max-width:900px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:900px)]:gap-0";
export const musicPageClass =
  "wrap page mpage [&_.section-head]:items-center [&_.section-head:not(.section.sub_*)]:mb-4 [&_.section-head_h2_a]:text-inherit";
export const musicMainClass = [
  "main [&>.section]:mbe-0 [&>.section]:px-0 [&>.section]:pt-0 [&>.section]:pb-[34px] [&>.section:last-child]:pb-0",
  "[@media(max-width:700px)]:[&_.cardgrid.below[data-cols='4']]:grid-cols-2 [@media(max-width:700px)]:[&_.cardgrid.below[data-cols='6']]:grid-cols-3",
].join(" ");
export const musicSideClass =
  `side [background:none] p-0 empty:hidden [@media(max-width:900px)]:pt-[26px] ` +
  `[@media(max-width:900px)]:[&>.section:has(.cardgrid.below_.mcard.artist)]:hidden ${sidebarLayoutClass}`;

export function MusicHero({
  image: originalImage,
  artwork,
  cover,
  imageHref,
  imageCount,
  over,
  title,
  actions,
  stats,
  cards,
  tabs,
  children,
}: MusicHeroProps) {
  const image = useFavoriteArtwork(originalImage, artwork?.kind, artwork?.id);
  const [tint, setTint] = useState({ image: "", color: "", shade: 0 });
  const loadedImageHref = image && tint.image === image ? imageHref?.replace(/[^/]+$/, image) : undefined;
  const style =
    image && tint.image === image
      ? ({ backgroundColor: tint.color, "--mhero-shade": tint.shade.toFixed(2) } as CSSProperties)
      : undefined;
  return (
    <div className={MHERO} style={style}>
      {image ? (
        <ImageWithFallback
          className={cover ? `${MHERO_IMAGE} cover` : MHERO_IMAGE}
          src={imageUrl(image)}
          alt=""
          loading="eager"
          onLoad={(img) => setTint({ image, ...tintAndShade(img) })}
        />
      ) : null}
      {loadedImageHref ? (
        <Link
          className={MHERO_OPEN}
          to={loadedImageHref}
          aria-label={imageCount ? t("music.photoCount", { count: imageCount }) : t("music.viewImage")}
        >
          <span className={MHERO_OPEN_LABEL}>
            {imageCount ? t("music.photoCount", { count: imageCount }) : t("music.images")}
            <ChevronIcon />
          </span>
        </Link>
      ) : null}
      <div className={MHERO_INNER}>
        {over && <div className={MHERO_OVER}>{over}</div>}
        <h1 className={`${heroHeadingClass} text-[54px] leading-[1.05] [@media(max-width:900px)]:text-[32px]`}>
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3.5">
          <div className="row">{actions}</div>
          {loadedImageHref && <Link to={loadedImageHref}>{t("music.viewCurrentImage")}</Link>}
          {stats && <div className="flex gap-6">{stats}</div>}
        </div>
        {children}
        {cards && <div className="flex flex-wrap gap-3 mt-1.5">{cards}</div>}
      </div>
      {tabs && <div className={`${heroTabsClass} mt-0`}>{tabs}</div>}
    </div>
  );
}

export function HeroStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col leading-[1.15]">
      <span className="text-[13px] text-site-muted">{label}</span>
      <b className="text-[22px] font-site-display" title={num(value)}>
        {short(value)}
      </b>
    </div>
  );
}

type FeatureCardProps = { label: string; to: string; image?: string | null; title: string; sub?: ReactNode };

const MFEAT = [
  "group flex items-center gap-3 w-[300px] max-w-full p-2 bg-site-card border-none hover:no-underline hover:bg-(--fill-hover)",
  "*:flex *:flex-col *:min-w-0 *:leading-[1.3] [&>.art]:w-16 [&>.art]:flex-none",
  "max-[700px]:w-full max-[700px]:[&>.art]:w-[52px]",
].join(" ");

export function FeatureCard({ label, to, image, title, sub }: FeatureCardProps) {
  return (
    <Link className={MFEAT} to={to}>
      <Art image={image} />
      <span>
        <em className="not-italic text-[12px] text-site-muted">{label}</em>
        <strong className="truncate group-hover:underline">{title}</strong>
        {sub && <span className="truncate text-[13px] text-site-muted">{sub}</span>}
      </span>
    </Link>
  );
}

export const SIDE_LINKS =
  "flex gap-3.5 mt-3 mb-0 text-[14px] [&>a+a]:ps-3.5 [&>a+a]:border-s [&>a+a]:border-s-site-line";

const ABOUT = "section grid grid-cols-[minmax(0,1fr)_220px] gap-x-8 gap-y-4 max-[700px]:grid-cols-[minmax(0,1fr)]";

export function YourScrobbles({ count, to }: { count: number; to?: string }) {
  const { me } = useAuth();
  if (!me) return null;
  const countClass = "text-[18px] font-bold text-site-ink";
  return (
    <div className="yours mb-5 flex items-center gap-2.5">
      <Avatar user={me} size={34} />
      <div className="flex flex-col leading-[1.2]">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-site-muted">
          {t("music.yourScrobbles")}
        </span>
        {count && to ? (
          <Link className={countClass} to={to}>
            {num(count)}
          </Link>
        ) : (
          <b className={countClass}>{num(count)}</b>
        )}
      </div>
    </div>
  );
}

type AboutProps = { wiki: WikiVersion | null; to: string; facts: [string, ReactNode][]; children?: ReactNode };

export function About({ wiki, to, facts, children }: AboutProps) {
  return (
    <section className={ABOUT}>
      <div>
        <WikiSummary wiki={wiki} to={to} flush />
      </div>
      <dl className="m-0 text-[14px]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex gap-3 py-1.5 first:pt-0 border-b border-b-site-line">
            <dt className="w-24 flex-none font-bold">{k}</dt>
            <dd className="m-0 text-site-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

const BY_ARTIST =
  "group flex items-center gap-3.5 text-site-ink *:flex *:flex-col *:min-w-0 [&>.art]:w-[84px] [&>.art]:flex-none";

export function ByArtist({ name, image }: { name: string; image?: string | null }) {
  return (
    <Section title={t("music.artist")}>
      <Link className={BY_ARTIST} to={artistUrl(name)}>
        <Art image={image} kind="artist" />
        <span>
          <strong className="text-[18px] group-hover:underline">{name}</strong>
          <span className="text-[14px] text-site-link">
            {t("music.viewArtist")} <RightIcon />
          </span>
        </span>
      </Link>
    </Section>
  );
}

export function Trend({ data }: { data: TrendPoint[] }) {
  const weeks = weekTrend(data);
  if (weeks.every((w) => !w.value)) return null;
  return (
    <Section title={t("music.scrobbleStats")}>
      <BarChart data={weeks} height={110} every={5} />
      <p className="muted small">{t("music.scrobblesPerWeek")}</p>
    </Section>
  );
}

export function Listeners({ items, more }: { items: Listener[]; more?: string }) {
  if (!items.length) return null;
  return (
    <Section title={t("music.listeners")} more={more} moreLabel={t("music.viewAllListeners")} foot>
      <div className="listeners2 [&>.userlist]:grid [&>.userlist]:grid-cols-2 [&>.userlist]:gap-x-7 [&_.userlist_li]:border-b-0 [&_.userlist_li]:px-0 [&_.userlist_li]:py-1.5 [@media(max-width:700px)]:[&>.userlist]:grid-cols-[minmax(0,1fr)]">
        <UserList items={items} avatar={44} />
      </div>
    </Section>
  );
}

const TRENDING_LIST =
  "list-none m-0 p-0 grid grid-cols-6 gap-4 max-[900px]:grid-cols-3 max-[900px]:gap-x-3.5 max-[900px]:gap-y-5 max-[700px]:grid-cols-2";
const TRENDING_ITEM =
  "grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 items-baseline text-site-ink hover:text-site-link [&:hover>strong]:underline [&>.art]:col-span-full [&>.art]:mb-2";

export function TrendingBand() {
  const ref = useRef<HTMLDivElement>(null);
  // Without an observer (server render, older browser) the band is the only content, so show it at once.
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        observer.disconnect();
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref}>
      {shown && (
        <Suspense fallback={null}>
          <TrendingList />
        </Suspense>
      )}
    </div>
  );
}

function TrendingList() {
  const q = useApi<Charts>("/charts?kind=tracks&limit=6");
  // Every item is a track with kind=tracks; the filter narrows the type.
  const items = (q.data?.items ?? []).filter((item) => "duration" in item);
  if (!items.length) return null;
  return (
    <div className="trending bg-site-panel text-site-ink pt-[34px] pb-10 [border-block-style:none]">
      <div className="wrap">
        <header className="flex items-baseline gap-3 mb-[18px]">
          <h2 className="flex-1 text-[24px] text-site-ink">{t("music.trendingTracks")}</h2>
          <Link
            className="more text-[14px] font-medium normal-case tracking-normal text-site-link hover:underline [font-family:var(--mono)]"
            to="/charts?kind=tracks"
          >
            {t("music.viewAllTrending")} <RightIcon />
          </Link>
        </header>
        <ol className={TRENDING_LIST}>
          {items.map((track, i) => (
            <li key={track.id} className="flex flex-col min-w-0">
              <Link className={TRENDING_ITEM} to={trackUrl(track.artist, track.title)}>
                <Art image={track.image} />
                <b className="text-[22px] text-site-link font-site-display">{i + 1}</b>
                <strong className="truncate">{track.title}</strong>
              </Link>
              <Link
                className="truncate text-[13px] text-site-muted hover:text-site-link hover:underline"
                to={artistUrl(track.artist)}
              >
                {track.artist}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
