import { ChevronIcon, MoreIcon, PlayIcon, RightIcon, ScrobbleIcon } from "../../icons";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { t } from "../../i18n";
import { artistUrl, imageUrl, num, short, trackUrl, useApi, useAuth } from "../../lib";
import { Art, Avatar, DateRange, Section, sidebarLayoutClass, toolbarClass } from "../../ui/base";
import { ImageWithFallback } from "../../ui/image";
import { useFavoriteArtwork } from "../../ui/favorite-artwork";
import type { GalleryKind } from "../../../shared/images";
import { BarChart, weekTrend } from "../../ui/charts";
import { ChartRowsSkeleton, GridSkeleton, UserList, UserListSkeleton } from "../../ui/lists";
import { Loading } from "../../ui/loading";
import { ShoutboxSkeleton } from "../../ui/shoutbox";
import { WikiPageSkeleton, WikiSummary } from "../../ui/wiki";
import { ImageGallerySkeleton } from "./gallery";
import type { Listener, TrendPoint } from "../../../shared/catalog";
import type { Charts } from "../../../shared/home";
import type { WikiVersion } from "../../../shared/wiki";
import { HeroActionSkeleton, heroActionsClass, heroClass, heroHeadingClass, heroTabsClass } from "./shared";

type MusicHeroProps = {
  artwork?: { kind: GalleryKind; id: number };
  image?: string | null;
  imagePlaceholder?: boolean;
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
  "upto-700:w-full upto-700:[--mhero-mask:linear-gradient(to_bottom,#000_40%,transparent)] upto-700:rtl:[--mhero-mask:linear-gradient(to_left,transparent,#000_55%)]",
  "upto-700:after:bg-[rgb(0_0_0/calc(var(--mhero-shade,0)*1.4))]",
].join(" ");
const MHERO_OPEN = [
  "mhero-open absolute inset-y-0 end-0 z-1 flex w-[min(28%,420px)] items-center justify-end px-[22px]",
  "focus-visible:outline-offset-[-3px] upto-700:hidden",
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
  "cols grid-cols-[minmax(0,1fr)_300px] gap-[44px] has-[>.side:empty]:grid-cols-[minmax(0,1fr)] upto-900:grid-cols-[minmax(0,1fr)] upto-900:gap-0";
export const musicPageClass =
  "wrap page mpage [&_.section-head]:items-center [&_.section-head:not(.section.sub_*)]:mb-4 [&_.section-head_h2_a]:text-inherit";
export const musicMainClass = [
  "main [&>.section]:mb-0 [&>.section]:px-0 [&>.section]:pt-0 [&>.section]:pb-[34px] [&>.section:last-child]:pb-0",
  "upto-700:[&_.cardgrid.below[data-cols='4']]:grid-cols-2 upto-700:[&_.cardgrid.below[data-cols='6']]:grid-cols-3",
].join(" ");
export const musicSideClass =
  `side [background:none] p-0 empty:hidden upto-900:pt-[26px] ` +
  `upto-900:[&>.section:has(.cardgrid.below_.mcard.artist)]:hidden ${sidebarLayoutClass}`;

export function MusicHero({
  image: originalImage,
  imagePlaceholder,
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
      {imagePlaceholder && (
        <div className={MHERO_IMAGE}>
          <Skeleton radius="none" />
        </div>
      )}
      {image ? (
        <ImageWithFallback
          className={cover ? `${MHERO_IMAGE} cover` : MHERO_IMAGE}
          src={imageUrl(image)}
          alt=""
          loading="eager"
          onLoad={(img) => {
            // Chrome can fire load with dimensions for a file it then fails to decode; the tint is optional.
            try {
              setTint({ image, ...tintAndShade(img) });
            } catch {}
          }}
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
        <h1 className={`${heroHeadingClass} text-[54px] leading-[1.05] upto-900:text-[32px]`}>{title}</h1>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3.5">
          <div className={heroActionsClass}>{actions}</div>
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

type MusicTab = "overview" | "albums" | "tracks" | "images" | "wiki" | "listeners" | "shoutbox" | "similar";

export function MusicPageSkeleton({
  title,
  artist,
  kind,
  tab,
  tabs,
}: {
  title: string;
  artist?: string;
  kind: "artist" | "album" | "track";
  tab: MusicTab;
  tabs: ReactNode;
}) {
  const playLabel =
    kind === "artist" ? t("music.playArtist") : kind === "album" ? t("music.playAlbum") : t("music.playTrack");
  const cards = tab === "overview" ? (kind === "artist" ? 2 : kind === "track" ? 1 : 0) : 0;
  return (
    <>
      <MusicHero
        imagePlaceholder
        title={title}
        over={artist ? <Link to={artistUrl(artist)}>{artist}</Link> : undefined}
        tabs={tabs}
        actions={
          <>
            <HeroActionSkeleton kind="btn">
              <PlayIcon /> {playLabel}
            </HeroActionSkeleton>
            {kind === "artist" && (
              <HeroActionSkeleton>
                <ScrobbleIcon /> {t("music.artistRadio")}
              </HeroActionSkeleton>
            )}
            {kind === "track" && (
              <>
                <HeroActionSkeleton kind="btn ghost sq">
                  <MoreIcon />
                </HeroActionSkeleton>
                <HeroActionSkeleton kind="btn ghost sq">
                  <MoreIcon />
                </HeroActionSkeleton>
              </>
            )}
            <HeroActionSkeleton kind="btn ghost sq">
              <MoreIcon />
            </HeroActionSkeleton>
          </>
        }
        stats={[t("music.listeners"), t("music.scrobbles")].map((label) => (
          <div key={label} aria-hidden="true" className="flex flex-col leading-[1.15]">
            <span className="text-[13px] text-site-muted">{label}</span>
            <div className="flex h-[25px] items-center">
              <Skeleton width={48} height={18} radius="none" />
            </div>
          </div>
        ))}
        cards={
          cards
            ? Array.from({ length: cards }, (_, index) => (
                <div key={index} className={MFEAT} aria-hidden="true">
                  <div className="art aspect-square">
                    <Skeleton radius="none" />
                  </div>
                  <div className="min-h-[54px] grow justify-center gap-1">
                    <Skeleton width="55%" height={11} radius="none" />
                    <Skeleton width="85%" height={15} radius="none" />
                    <Skeleton width="60%" height={11} radius="none" />
                  </div>
                </div>
              ))
            : undefined
        }
      />
      <div className={musicPageClass}>
        <MusicBodySkeleton kind={kind} tab={tab} />
      </div>
    </>
  );
}

export function MusicBodySkeleton({ kind, tab }: { kind: "artist" | "album" | "track"; tab: MusicTab }) {
  const { me } = useAuth();
  const [params] = useSearchParams();
  if (tab === "images") return <ImageGallerySkeleton />;
  if (tab === "albums") {
    const type = params.get("type");
    return (
      <>
        <div className={toolbarClass}>
          <h2>
            {t(type === "singles" ? "music.singles" : type === "appearances" ? "music.appearsOn" : "music.albums")}
          </h2>
          <Skeleton width={145} height={40} radius="none" />
        </div>
        <GridSkeleton count={8} />
      </>
    );
  }
  if (tab === "tracks") {
    return (
      <>
        <div className={toolbarClass}>
          <h2>{t("music.topTracks")}</h2>
          <DateRange />
        </div>
        <ChartRowsSkeleton rows={15} showArtist={false} />
      </>
    );
  }
  if (tab === "wiki") return <WikiPageSkeleton />;
  if (tab === "listeners") return <UserListSkeleton count={10} tail />;
  if (tab === "shoutbox") return <ShoutboxSkeleton />;
  if (tab === "similar") return <SimilarArtistsSkeleton />;
  const tracksTitle =
    kind === "artist" ? "music.topTracks" : kind === "album" ? "music.tracklist" : "music.similarTracks";
  return (
    <div className={musicColumnsClass}>
      <div className={musicMainClass}>
        {me && (
          <div className="yours mb-5 flex items-center gap-2.5" aria-hidden="true">
            <div className="size-[34px] overflow-hidden rounded-[50%]">
              <Skeleton radius="none" />
            </div>
            <div className="grid gap-1">
              <Skeleton width={90} height={11} radius="none" />
              <Skeleton width={45} height={18} radius="none" />
            </div>
          </div>
        )}
        <section className={ABOUT}>
          <WikiTextSkeleton summary />
          <div className="self-start text-[14px]" aria-hidden="true">
            {Array.from({ length: kind === "artist" ? 3 : 2 }, (_, index) => (
              <div key={index} className={aboutFactClass}>
                <div className="w-24 flex-none content-center">
                  <Skeleton width="84%" height={14} radius="none" />
                </div>
                <div className="h-[21px] grow content-center">
                  <Skeleton width="50%" height={14} radius="none" />
                </div>
              </div>
            ))}
          </div>
          <div className="col-span-full grid h-6 items-center" aria-hidden="true">
            <Skeleton width={95} height={17} radius="none" />
          </div>
        </section>
        <Section
          title={t(tracksTitle)}
          aside={<Skeleton width={kind === "artist" ? 130 : 30} height={30} radius="none" />}
        >
          <ChartRowsSkeleton
            rows={10}
            ranked={kind !== "track"}
            showArtist={kind === "track"}
            duration={kind === "album"}
          />
        </Section>
        {kind === "artist" && (
          <Section title={t("music.albums")}>
            <GridSkeleton below />
          </Section>
        )}
      </div>
      <aside className={musicSideClass}>
        {kind !== "artist" && (
          <Section title={t("music.artist")}>
            <Loading className={BY_ARTIST}>
              <div className="art aspect-square">
                <Skeleton radius="none" />
              </div>
              <div className="grow gap-2">
                <Skeleton width="76%" height={17} radius="none" />
                <Skeleton width="58%" height={13} radius="none" />
              </div>
            </Loading>
          </Section>
        )}
        <Section title={t("music.scrobbleStats")}>
          <div className="h-[110px]">
            <Skeleton radius="none" />
          </div>
        </Section>
      </aside>
    </div>
  );
}

export const similarArtistRow = "flex items-center gap-3 border-b border-site-line py-2.5";
export const similarArtistArt = "w-[72px] flex-none max-[600px]:w-14";
export const similarArtistMatch = "match block h-2 w-[160px] flex-none bg-site-line upto-900:w-[70px]";

function SimilarArtistsSkeleton() {
  return (
    <Loading>
      <ul className="similar m-0 list-none p-0" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => (
          <li key={index} className={similarArtistRow}>
            <div className={`${similarArtistArt} aspect-square`}>
              <Skeleton radius="none" />
            </div>
            <div className="grid grow gap-1.5">
              <Skeleton width="min(80%, 12rem)" height={16} radius="none" />
              <Skeleton width="min(64%, 8rem)" height={13} radius="none" />
              <div className="flex gap-1">
                <Skeleton width={48} height={23} radius="none" />
                <Skeleton width={65} height={23} radius="none" />
              </div>
            </div>
            <div className={similarArtistMatch}>
              <Skeleton width={`${94 - index * 6}%`} radius="none" />
            </div>
          </li>
        ))}
      </ul>
    </Loading>
  );
}

function WikiTextSkeleton({ summary }: { summary?: boolean }) {
  const widths = summary ? ["98%", "93%", "96%", "87%", "92%", "64%"] : ["98%", "92%", "96%", "70%"];
  return (
    <Loading className="max-w-[72ch]">
      {widths.map((width, index) => (
        <div key={index} className={`h-[25.6px] content-center${summary && index === 5 ? " min-[701px]:hidden" : ""}`}>
          <Skeleton width={width} height={16} radius="none" />
        </div>
      ))}
    </Loading>
  );
}

export const SIDE_LINKS =
  "flex gap-3.5 mt-3 mb-0 text-[14px] [&>a+a]:ps-3.5 [&>a+a]:border-s [&>a+a]:border-s-site-line";

const ABOUT = "section grid grid-cols-[minmax(0,1fr)_220px] gap-x-8 gap-y-4 max-[700px]:grid-cols-[minmax(0,1fr)]";
const aboutFactClass = "flex gap-3 py-1.5 first:pt-0 border-b border-b-site-line";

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
          <div key={k} className={aboutFactClass}>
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
      <div className="listeners2 [&>.userlist]:grid [&>.userlist]:grid-cols-2 [&>.userlist]:gap-x-7 [&_.userlist_li]:border-b-0 [&_.userlist_li]:px-0 [&_.userlist_li]:py-1.5 upto-700:[&>.userlist]:grid-cols-[minmax(0,1fr)]">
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
