import orbitCss from "./orbit.css" with { type: "text" };
import { type PointerEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { ListeningStats, Report } from "../../../shared/listening";
import { type Orbit, type OrbitExtras, type OrbitStatus, orbitOf } from "../../../shared/orbit";
import { artistUrl, userUrl } from "../../../shared/paths";
import { CloseIcon, LeftIcon, PauseIcon, PlayIcon, RightIcon } from "../../icons";
import { locale, t, type MessageKey } from "../../i18n";
import { clock, num, qs, useApi } from "../../lib";
import { ErrorBox } from "../../ui/base";
import { Mark } from "../../ui/brand";
import { NotFound } from "../notfound";
import { type Consent, orbitButton, orbitPrimaryButton, orbitReveal, PosterPanel } from "./poster";
import {
  Backdrop,
  Binary,
  Calendar,
  Cover,
  Emblem,
  Fan,
  Odometer,
  PlanetRing,
  System,
  Target,
  Vinyl,
  Wall,
  Wheel,
  vars,
} from "./visuals";

type Theme = "sun" | "blue" | "ink" | "paper" | "solar";
type Slide = { id: string; theme: Theme; hold?: boolean; body: ReactNode };

const themes: Record<Theme, string> = {
  sun: "t-sun [--bg:var(--sun)] [--fg:var(--ink)] [--accent:var(--blue)]",
  blue: "t-blue [--bg:var(--blue)] [--fg:var(--paper)] [--accent:var(--sun)]",
  ink: "t-ink [--bg:var(--ink)] [--fg:var(--paper)] [--accent:var(--sun)]",
  paper: "t-paper [--bg:var(--paper)] [--fg:var(--ink)] [--accent:var(--blue)]",
  solar: "t-solar [--bg:var(--solar)] [--fg:var(--ink)] [--accent:var(--paper)]",
};

const sceneLayouts = {
  split: "split grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]",
  flip: "flip grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]",
  center: "center place-items-center text-center",
  stack: "stack items-end",
};
const splitPortrait =
  "[@media(max-aspect-ratio:1/1)]:grid-cols-[minmax(0,1fr)] [@media(max-aspect-ratio:1/1)]:grid-rows-[minmax(0,1fr)_auto] [@media(max-aspect-ratio:1/1)]:items-stretch";
const orbitFrame = [
  "orbit fixed inset-0 z-50 font-(family-name:--font) [-webkit-font-smoothing:antialiased] [-webkit-tap-highlight-color:transparent]",
  "[--sun:#ffcf33] [--solar:#ff9d1c] [--ink:#17150f] [--blue:#2438d6] [--paper:#f6f2e9]",
  "[--pad-x:max(28px,6vw)] [--kicker:clamp(12px,1vw,16px)] [--sub:clamp(16px,min(1.6vw,2.9vh),30px)]",
  "[--huge:min(8.4vw,15vh)] [--big:min(5.6vw,10.5vh)] [--giant:min(19vw,34vh)]",
  "[@media(max-aspect-ratio:1/1)]:[--pad-x:6vw] [@media(max-aspect-ratio:1/1)]:[--kicker:3.2vw] [@media(max-aspect-ratio:1/1)]:[--sub:min(4.4vw,2.6vh)]",
  "[@media(max-aspect-ratio:1/1)]:[--huge:min(15vw,11vh)] [@media(max-aspect-ratio:1/1)]:[--big:min(10.5vw,8vh)] [@media(max-aspect-ratio:1/1)]:[--giant:min(23vw,17vh)]",
  "[&_:where(a,h1,h2,h3,p,ol,li,small,strong)]:text-inherit [&_:where(h1,h2,h3,p,ol)]:m-0",
].join(" ");
const starField =
  "[background-image:radial-gradient(1.5px_1.5px_at_20%_30%,var(--fg)_50%,transparent_51%),radial-gradient(1px_1px_at_70%_20%,var(--fg)_50%,transparent_51%),radial-gradient(2px_2px_at_40%_80%,var(--fg)_50%,transparent_51%),radial-gradient(1px_1px_at_85%_65%,var(--fg)_50%,transparent_51%),radial-gradient(1.5px_1.5px_at_10%_75%,var(--fg)_50%,transparent_51%)]";
const kicker = "o-kicker tracking-[0.1em] uppercase opacity-80 [font:700_var(--kicker)/1.2_var(--font)]";
// --n is the longest word, so a single long word shrinks instead of breaking.
const huge =
  "o-huge tracking-[-0.035em] [overflow-wrap:break-word] font-bold font-(family-name:--display) leading-[0.92] [font-size:min(var(--huge),100cqi/(var(--n,1)*0.62))]";
const big =
  "o-big tracking-[-0.025em] [overflow-wrap:break-word] font-bold font-(family-name:--display) leading-[0.98] [font-size:min(var(--big),100cqi/(var(--n,1)*0.6))]";
const giant = "o-giant tracking-[-0.04em] tabular-nums [font:700_var(--giant)/1_var(--display)]";
const sub = "o-sub max-w-[34ch] [font:500_var(--sub)/1.35_var(--font)]";

const emptyState =
  "absolute inset-0 grid place-content-center justify-items-center gap-[20px] p-[24px] text-center " +
  "[--fg:var(--paper)] [--bg:var(--ink)] bg-(--bg) text-(color:--fg) [font:600_20px/1.4_var(--font)]";

const toolControl =
  "grid size-[44px] cursor-pointer place-items-center border-0 bg-none text-inherit [&>svg]:size-[22px]";
const navControl =
  "o-nav absolute top-1/2 z-4 -mt-[28px] grid size-[56px] cursor-pointer place-items-center border-0 bg-[color-mix(in_srgb,var(--fg)_10%,transparent)] text-(color:--fg) [transition:background-color_0.2s] [&:hover]:bg-[color-mix(in_srgb,var(--fg)_20%,transparent)] disabled:invisible [&>svg]:size-[22px] [@media(max-aspect-ratio:1/1),(pointer:coarse)]:top-auto [@media(max-aspect-ratio:1/1),(pointer:coarse)]:bottom-[14px] [@media(max-aspect-ratio:1/1),(pointer:coarse)]:mt-0 [@media(max-aspect-ratio:1/1),(pointer:coarse)]:size-[44px]";
const ranking = "o-rank grid list-none gap-[1.6vh] p-0 [@media(max-aspect-ratio:1/1)]:gap-[0.8vh]";
const rankRow =
  "group/orbit-rank grid grid-cols-[calc(var(--big)*0.9)_minmax(0,1fr)] items-baseline opacity-0 font-bold font-(family-name:--display) leading-[1.05] text-[calc(var(--big)*0.62)] [@media(max-aspect-ratio:1/1)]:grid-cols-[9vw_minmax(0,1fr)] [@media(max-aspect-ratio:1/1)]:text-[5.4vw] " +
  "motion-reduce:opacity-100 [:where(.o-slide.on)_&]:[animation:o-slide_0.7s_cubic-bezier(0.2,0.8,0.2,1)_calc(0.3s_+_var(--i)*0.11s)_both]";
const rankNumber = "text-(color:--accent) [:is(.t-sun,.t-paper)_&]:text-(color:--blue)";
const rankMeta =
  "opacity-75 font-medium font-(family-name:--font) leading-[1.3] text-[calc(var(--sub)*0.85)] [@media(max-aspect-ratio:1/1)]:text-[3.4vw]";
const rankLabel =
  "grid min-w-0 truncate [&>:first-child]:truncate group-first/orbit-rank:text-[calc(var(--big)*0.85)] [@media(max-aspect-ratio:1/1)]:group-first/orbit-rank:text-[7vw]";

const DURATION = 7000;
const HOLD_MS = 220;
const NO_EXTRAS: OrbitExtras = { firstTrack: null, topPercent: null, twin: null };
// Full keys, so the translate script sees them in use and doesn't prune them.
const STATUS_TEXT: Record<OrbitStatus, { title: MessageKey; sub: MessageKey }> = {
  singleStar: { title: "user.orbitStatus_singleStar", sub: "user.orbitStatus_singleStarSub" },
  nightSide: { title: "user.orbitStatus_nightSide", sub: "user.orbitStatus_nightSideSub" },
  explorer: { title: "user.orbitStatus_explorer", sub: "user.orbitStatus_explorerSub" },
  onRepeat: { title: "user.orbitStatus_onRepeat", sub: "user.orbitStatus_onRepeatSub" },
  dailyRotation: { title: "user.orbitStatus_dailyRotation", sub: "user.orbitStatus_dailyRotationSub" },
  wideOrbit: { title: "user.orbitStatus_wideOrbit", sub: "user.orbitStatus_wideOrbitSub" },
};

const pct = (v: number) => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 }).format(v);
const hourName = (h: number) =>
  new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(locale(), { hour: "numeric", timeZone: "UTC" });
const monthName = (year: number, m: number, style: "short" | "long") =>
  new Date(Date.UTC(year, m, 1)).toLocaleDateString(locale(), { month: style, timeZone: "UTC" });
// 1 January 2023 was a Sunday, so day n of that week matches getUTCDay().
const weekdayName = (d: number) =>
  new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(locale(), { weekday: "long", timeZone: "UTC" });
const dayName = (ts: number) => new Date(ts * 1000).toLocaleDateString(locale(), { month: "long", day: "numeric" });
const plays = (count: number) => t("user.orbitPlaysCount", { count, n: num(count) });

export function FullOrbit() {
  const { name = "", year: yearParam } = useParams();
  const now = new Date().getFullYear();
  const year = yearParam ? Number(yearParam) : now;
  const offset = now - year;
  const valid = Number.isInteger(year) && offset >= 0 && offset <= 50;
  const zone = clock();
  const report = useApi<Report>(valid ? `/user/report${qs({ name, type: "year", offset, ...zone })}` : null);
  const stats = useApi<ListeningStats>(valid ? `/user/stats${qs({ name, offset, ...zone })}` : null);
  const extras = useApi<OrbitExtras>(valid ? `/user/orbit-extras${qs({ name, year, ...zone })}` : null);

  useEffect(() => {
    document.documentElement.classList.add("orbit-on");
    return () => document.documentElement.classList.remove("orbit-on");
  }, []);

  if (!valid) return <NotFound />;
  const error = report.error ?? stats.error;
  const ready = report.data && stats.data;
  return (
    <div className={orbitFrame}>
      <style href="orbit" precedence="route">
        {orbitCss}
      </style>
      {error ? (
        <div className={emptyState}>
          <ErrorBox error={error} />
        </div>
      ) : ready && report.data!.totals.playcount ? (
        <Story
          key={`${name}/${year}`}
          name={name}
          year={year}
          o={orbitOf(report.data!, stats.data!)}
          x={extras.data ?? NO_EXTRAS}
        />
      ) : ready ? (
        <div className={emptyState}>
          <p>{t("user.orbitEmpty", { year })}</p>
          <Link className={`${orbitButton} bg-transparent`} to={userUrl(name)}>
            {t("user.orbitProfile")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

const fit = (text: string) => vars({ "--n": Math.max(1, ...text.split(/\s+/).map((w) => [...w].length)) });

function Scene({
  visual,
  children,
  layout = "split",
}: {
  visual?: ReactNode;
  children: ReactNode;
  layout?: "split" | "flip" | "center" | "stack";
}) {
  return (
    <div
      className={`o-scene relative z-1 grid h-full gap-[5vw] px-[calc(var(--pad-x)+56px)] pt-[96px] pb-[64px] [@media(max-aspect-ratio:1/1)]:gap-[3vh] [@media(max-aspect-ratio:1/1)]:px-(--pad-x) [@media(max-aspect-ratio:1/1)]:pt-[84px] [@media(max-aspect-ratio:1/1)]:pb-[76px] ${sceneLayouts[layout]} ${layout === "split" || layout === "flip" ? `items-center ${splitPortrait}` : ""}`}
    >
      {visual && (
        <div
          className={`o-visual relative grid h-[min(74vh,50vw)] min-h-0 place-items-center opacity-0 motion-reduce:opacity-100 [container-type:size] [@media(max-aspect-ratio:1/1)]:h-auto [@media(max-aspect-ratio:1/1)]:min-h-[30vh] [:where(.o-slide.on)_&]:[animation:o-pop_1s_cubic-bezier(0.2,0.8,0.2,1)_both] ${layout === "flip" ? "order-2 [@media(max-aspect-ratio:1/1)]:order-0" : ""}`}
        >
          {visual}
        </div>
      )}
      <div
        className={`o-copy flex w-full min-w-0 flex-col gap-[2.2vh] [container-type:inline-size] ${orbitReveal} ${layout === "center" ? "items-center" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}

function slidesFor(
  name: string,
  year: number,
  o: Orbit,
  x: OrbitExtras,
  consent: Consent,
  onChoose: (choice: "yes" | "no") => void
): Slide[] {
  const top = o.topArtists[0];
  const list: Slide[] = [
    {
      id: "intro",
      theme: "sun",
      body: (
        <Scene visual={<PlanetRing items={o.topArtists} />}>
          <p className={kicker}>@{name}</p>
          <h1 className={huge} style={fit(t("user.orbitTitle", { year }))}>
            {t("user.orbitTitle", { year })}
          </h1>
          <p className={sub}>{t("user.orbitIntro")}</p>
          <p className="o-hint mt-[2vh] tracking-[0.1em] uppercase [font:700_var(--kicker)/1_var(--font)] [.o-slide.on_&.o-hint]:[animation:o-rise_0.8s_0.55s_both,o-blink_1.6s_1.4s_ease-in-out_infinite]">
            {t("user.orbitTapToStart")}
          </p>
        </Scene>
      ),
    },
  ];
  if (x.firstTrack) {
    const f = x.firstTrack;
    list.push({
      id: "first",
      theme: "ink",
      body: (
        <>
          <Backdrop image={f.image} />
          <Scene layout="flip" visual={<Vinyl image={f.image} label={f.title} />}>
            <p className={kicker}>{t("user.orbitFirstTrack", { year })}</p>
            <h2 className={big} style={fit(f.title)}>
              {f.title}
            </h2>
            <p className={sub}>{t("user.orbitFirstTrackSub", { artist: f.artist, date: dayName(f.playedAt) })}</p>
          </Scene>
        </>
      ),
    });
  }
  list.push(
    {
      id: "minutes",
      theme: "blue",
      body: (
        <Scene layout="center">
          <p className={kicker}>{t("user.orbitMinutes")}</p>
          <h2 className={giant}>
            <Odometer value={num(o.minutes)} />
          </h2>
          <p className={sub}>{t("user.orbitMinutesSub", { count: Math.floor(o.minutes / 1440) })}</p>
        </Scene>
      ),
    },
    {
      id: "artistCount",
      theme: "paper",
      body: (
        <>
          <Wall items={o.topArtists} />
          <Scene layout="center">
            <div className="flex flex-col items-center gap-[2vh] bg-(--bg) px-[5vw] py-[4vh] shadow-[0_30px_90px_rgba(0,0,0,0.18)]">
              <p className={kicker}>{t("user.orbitArtists")}</p>
              <h2 className={giant}>
                <Odometer value={num(o.artists)} />
              </h2>
              {o.newArtists > 0 && <p className={sub}>{t("user.orbitArtistsSub", { count: o.newArtists })}</p>}
            </div>
          </Scene>
        </>
      ),
    }
  );
  if (top) {
    list.push({
      id: "topArtist",
      theme: "ink",
      body: (
        <>
          <div
            className="o-duo absolute inset-[0_0_0_auto] w-[64%] bg-(--accent) after:absolute after:inset-0 after:bg-[linear-gradient(to_right,var(--bg),transparent_45%)] after:content-[''] [@media(max-aspect-ratio:1/1)]:inset-0 [@media(max-aspect-ratio:1/1)]:w-auto [@media(max-aspect-ratio:1/1)]:after:bg-[linear-gradient(to_top,var(--bg)_18%,transparent_65%)]"
            aria-hidden="true"
          >
            <Cover image={top.image} label={top.name} className="size-full" />
          </div>
          <Scene layout="stack">
            <p className={kicker}>{t("user.orbitTopArtist")}</p>
            <h2 className={huge} style={fit(top.name)}>
              <Link to={artistUrl(top.name)}>{top.name}</Link>
            </h2>
            <p className={sub}>{t("user.orbitArtistMeta", { plays: num(top.playcount), share: pct(o.topShare) })}</p>
          </Scene>
        </>
      ),
    });
    if (x.topPercent) {
      list.push({
        id: "fan",
        theme: "solar",
        body: (
          <Scene layout="flip" visual={<Target pct={x.topPercent} />}>
            <p className={kicker}>{t("user.orbitFanLabel")}</p>
            <h2 className={huge}>{t("user.orbitTopPercent", { pct: x.topPercent })}</h2>
            <p className={sub}>{t("user.orbitFan", { pct: x.topPercent, artist: top.name })}</p>
          </Scene>
        ),
      });
    }
    list.push({
      id: "topArtists",
      theme: "blue",
      body: (
        <Scene visual={<System items={o.topArtists} />}>
          <p className={kicker}>{t("user.orbitTopArtists")}</p>
          <ol className={ranking}>
            {o.topArtists.slice(0, 5).map((a, i) => (
              <li className={rankRow} key={a.id} style={vars({ "--i": i })}>
                <b className={rankNumber}>{i + 1}</b>
                <span className={rankLabel}>
                  <Link to={artistUrl(a.name)}>{a.name}</Link>
                  <small className={rankMeta}>{plays(a.playcount)}</small>
                </span>
              </li>
            ))}
          </ol>
        </Scene>
      ),
    });
  }
  if (o.topTracks.length) {
    list.push({
      id: "topTracks",
      theme: "sun",
      body: (
        <Scene layout="flip" visual={<Fan items={o.topTracks} />}>
          <p className={kicker}>{t("user.orbitTopTracks")}</p>
          <ol className={ranking}>
            {o.topTracks.map((tr, i) => (
              <li className={rankRow} key={tr.id} style={vars({ "--i": i })}>
                <b className={rankNumber}>{i + 1}</b>
                <span className={rankLabel}>
                  <strong>{tr.title}</strong>
                  <small className={rankMeta}>
                    {tr.artist} · {plays(tr.playcount)}
                  </small>
                </span>
              </li>
            ))}
          </ol>
        </Scene>
      ),
    });
  }
  if (o.topAlbum) {
    const album = o.topAlbum;
    list.push({
      id: "album",
      theme: "ink",
      body: (
        <>
          <Backdrop image={album.image} />
          <Scene
            visual={
              <div className="o-tilt w-[min(86cqw,86cqh)] perspective-[1200px]" aria-hidden="true">
                <Cover
                  image={album.image}
                  label={album.title}
                  className="aspect-square w-full bg-(--accent) shadow-[0_40px_100px_rgba(0,0,0,0.55)] [transform:rotateY(-16deg)_rotateX(5deg)] [animation:o-sway_8s_ease-in-out_infinite_alternate]"
                />
              </div>
            }
          >
            <p className={kicker}>{t("user.orbitTopAlbum")}</p>
            <h2 className={big} style={fit(album.title)}>
              {album.title}
            </h2>
            <p className={sub}>{t("user.orbitTrackMeta", { artist: album.artist, plays: num(album.playcount) })}</p>
          </Scene>
        </>
      ),
    });
  }
  list.push(
    {
      id: "month",
      theme: "paper",
      body: (
        <Scene
          layout="flip"
          visual={
            <Wheel values={o.months} peak={o.peakMonth} labels={o.months.map((_, m) => monthName(year, m, "short"))} />
          }
        >
          <p className={kicker}>{t("user.orbitBiggestMonth")}</p>
          <h2 className={huge} style={fit(monthName(year, o.peakMonth, "long"))}>
            {monthName(year, o.peakMonth, "long")}
          </h2>
          <p className={sub}>{plays(o.months[o.peakMonth] ?? 0)}</p>
        </Scene>
      ),
    },
    {
      id: "clock",
      theme: "solar",
      body: (
        <Scene
          visual={
            <Wheel values={o.hours} peak={o.peakHour} labels={o.hours.map((_, h) => (h % 6 ? "" : hourName(h)))} />
          }
        >
          <p className={kicker}>{t("user.orbitPeakHour")}</p>
          <h2 className={huge} style={fit(hourName(o.peakHour))}>
            {hourName(o.peakHour)}
          </h2>
          <p className={sub}>{t("user.orbitPeakDay", { day: weekdayName(o.peakWeekday) })}</p>
        </Scene>
      ),
    }
  );
  if (o.longestStreak > 1) {
    list.push({
      id: "streak",
      theme: "blue",
      body: (
        <Scene layout="stack">
          <p className={kicker}>{t("user.orbitStreak")}</p>
          <h2 className={huge}>{t("user.orbitStreakDays", { count: o.longestStreak })}</h2>
          <p className={sub}>{t("user.orbitActiveDays", { count: o.activeDays })}</p>
          <Calendar year={year} days={o.calendar} streak={o.longestStreak} end={o.streakEnd} />
        </Scene>
      ),
    });
  }
  if (x.twin) {
    const twin = x.twin;
    const match = Math.round(twin.match * 100);
    list.push(
      {
        id: "twinIntro",
        theme: "ink",
        body: (
          <div
            className={`o-stars absolute inset-0 [background-size:320px_320px] [animation:o-drift_60s_linear_infinite] ${starField}`}
          >
            <Scene layout="center">
              <h2 className={`${big} max-w-[16ch]`}>{t("user.orbitTwinIntro")}</h2>
            </Scene>
          </div>
        ),
      },
      {
        id: "twin",
        theme: "paper",
        body: (
          <Scene layout="flip" visual={<Binary me={name} them={{ name: twin.username, image: twin.image }} />}>
            <p className={kicker}>{t("user.orbitTwinLabel")}</p>
            <h2 className={big} style={fit(`@${twin.username}`)}>
              <Link to={userUrl(twin.username)}>@{twin.username}</Link>
            </h2>
            <p className={sub}>
              {twin.shared.length
                ? t("user.orbitTwinShared", { pct: match, artists: twin.shared.join(", ") })
                : t("user.orbitTwinMatch", { pct: match })}
            </p>
          </Scene>
        ),
      }
    );
  }
  list.push(
    {
      id: "status",
      theme: "sun",
      body: (
        <Scene visual={<Emblem status={o.status} />}>
          <p className={kicker}>{t("user.orbitStatusLabel")}</p>
          <h2 className={huge} style={fit(t(STATUS_TEXT[o.status].title))}>
            {t(STATUS_TEXT[o.status].title)}
          </h2>
          <p className={sub}>{t(STATUS_TEXT[o.status].sub)}</p>
        </Scene>
      ),
    },
    {
      id: "poster",
      theme: "ink",
      hold: true,
      body: <PosterPanel name={name} year={year} consent={consent} onChoose={onChoose} />,
    },
    {
      id: "outro",
      theme: "sun",
      hold: true,
      body: (
        <Scene layout="center">
          <div className="grid aspect-square w-[min(30vh,40vw)] place-items-center rounded-[50%] bg-(--accent) text-(color:--bg) [&>svg]:size-[70%]">
            <Mark />
          </div>
          <h2 className={huge}>{t("user.orbitOutro")}</h2>
        </Scene>
      ),
    }
  );
  return consent === "no" ? list.filter((s) => s.id !== "poster") : list;
}

const CONSENT_KEY = "orbit.wrapped.consent";

function savedConsent(): Consent {
  try {
    const v = sessionStorage.getItem(CONSENT_KEY);
    return v === "yes" || v === "no" ? v : null;
  } catch {
    return null;
  }
}

function Story({ name, year, o, x }: { name: string; year: number; o: Orbit; x: OrbitExtras }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ at: number; timer: number } | null>(null);
  const [consent, setConsent] = useState<Consent>(savedConsent);
  const choose = useCallback((choice: "yes" | "no") => {
    try {
      sessionStorage.setItem(CONSENT_KEY, choice);
    } catch {}
    setConsent(choice);
  }, []);
  const slides = useMemo(() => slidesFor(name, year, o, x, consent, choose), [name, year, o, x, consent, choose]);
  const last = slides.length - 1;
  const slide = slides[Math.min(index, last)]!;
  const stopped = paused || held || !!slide.hold;

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(last, i))), [last]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    if (bar.dataset.slide !== String(index)) bar.dataset.elapsed = "0";
    bar.dataset.slide = String(index);
    let elapsed = Number(bar.dataset.elapsed);
    bar.style.setProperty("--p", slide.hold ? "1" : String(elapsed / DURATION));
    if (stopped) return;
    let raf = 0;
    let from = performance.now() - elapsed;
    const tick = (now: number) => {
      if (document.hidden) from = now - elapsed;
      elapsed = now - from;
      bar.dataset.elapsed = String(elapsed);
      bar.style.setProperty("--p", String(Math.min(1, elapsed / DURATION)));
      if (elapsed >= DURATION) go(index + 1);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, stopped, slide.hold, go]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === " ") setPaused((p) => !p);
      else if (e.key === "Escape") navigate(userUrl(name));
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [index, go, navigate, name]);

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("a, button, [role=radiogroup]")) return;
    press.current = { at: performance.now(), timer: window.setTimeout(() => setHeld(true), HOLD_MS) };
  };
  const up = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    setHeld(false);
    if (performance.now() - p.at >= HOLD_MS) return;
    const box = e.currentTarget.getBoundingClientRect();
    go(e.clientX - box.left < box.width * 0.3 ? index - 1 : index + 1);
  };
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
    setHeld(false);
  };

  return (
    <section
      className={`o-stage absolute inset-0 touch-manipulation overflow-hidden bg-(--bg) text-(color:--fg) select-none [transition:background-color_0.5s] ${themes[slide.theme]}`}
      aria-label={t("user.orbitTitle", { year })}
    >
      <div className="absolute inset-x-[16px] top-[12px] z-4 flex gap-[4px]" ref={barRef}>
        {slides.map((s, i) => (
          <span key={s.id} className="h-[3px] flex-1 overflow-hidden bg-[color-mix(in_srgb,var(--fg)_22%,transparent)]">
            <i
              className={`block h-full bg-(--fg) ${i < index ? "w-full" : i === index ? "w-[calc(var(--p,0)*100%)]" : "w-0"}`}
            />
          </span>
        ))}
      </div>
      <header className="absolute top-[26px] right-[8px] left-[16px] z-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-[8px] [font:700_18px/1_var(--display)] [&>svg]:size-[26px]">
          <Mark /> sonosphere
          <small className="ml-[10px] border-l-2 border-[color-mix(in_srgb,var(--fg)_30%,transparent)] pl-[12px] tracking-[0.08em] uppercase opacity-80 [font:700_12px/1_var(--font)]">
            {t("user.orbitTitle", { year })}
          </small>
        </span>
        <span className="flex">
          {!slide.hold && (
            <button
              type="button"
              className={toolControl}
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? t("user.orbitPlay") : t("user.orbitPause")}
            >
              {paused ? <PlayIcon /> : <PauseIcon />}
            </button>
          )}
          <Link className={toolControl} to={userUrl(name)} aria-label={t("user.orbitClose")}>
            <CloseIcon />
          </Link>
        </span>
      </header>
      <div
        className="absolute inset-0"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            className={`o-slide absolute inset-0 overflow-hidden bg-(--bg) text-(color:--fg) ${themes[s.theme]} ${i === index ? "on visible opacity-100 [transition:opacity_0.5s]" : "invisible opacity-0 [transition:opacity_0.5s,visibility_0s_0.5s]"}`}
            aria-hidden={i !== index}
            inert={i !== index}
            role="group"
            aria-label={t("user.orbitProgress", { n: i + 1, total: slides.length })}
          >
            {Math.abs(i - index) <= 1 && s.body}
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`${navControl} left-[16px]`}
        onClick={() => go(index - 1)}
        disabled={index === 0}
        aria-label={t("user.orbitPrevious")}
      >
        <LeftIcon />
      </button>
      <button
        type="button"
        className={`${navControl} right-[16px]`}
        onClick={() => go(index + 1)}
        disabled={index === last}
        aria-label={t("user.orbitNext")}
      >
        <RightIcon />
      </button>
      {slide.id === "outro" && (
        <div className="absolute inset-x-0 bottom-[9vh] z-4 flex justify-center gap-[12px]">
          <button type="button" className={`${orbitButton} ${orbitPrimaryButton}`} onClick={() => go(0)}>
            {t("user.orbitReplay")}
          </button>
          <Link className={`${orbitButton} bg-transparent`} to={userUrl(name)}>
            {t("user.orbitProfile")}
          </Link>
        </div>
      )}
    </section>
  );
}
