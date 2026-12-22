import { CloseIcon, HeartIcon } from "../../icons";
import { sidebarColumns } from "../../ui/column-classes";
import { lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { Suspense } from "../../suspense";
import { SiteBanner } from "../../banner";
import { t, tx } from "../../i18n";
import { Button } from "../../kit";
import { logger } from "../../../shared/log";
import { Link } from "react-router-dom";
import {
  clock,
  artistUrl,
  date,
  prefetch,
  qs,
  TITLES,
  trackUrl,
  useApi,
  useAuth,
  useFollowingListening,
  userUrl,
  useTitle,
} from "../../lib";
import { Async, Avatar, Empty, Pane, Section, sidebarClass } from "../../ui/base";
import { UserLabels } from "../../ui/user-labels";
import {
  ChartRowsSkeleton,
  RecCard,
  RecCardsSkeleton,
  Grid,
  GridSkeleton,
  NowPlayingLabel,
  RankList,
  TrackList,
  UserListSkeleton,
} from "../../ui/lists";
import { EventList, EventListSkeleton } from "../../ui/events";
import { TagChips, TagChipsSkeleton } from "../../ui/tags";
import { StationRow } from "../../player";
import { ImportPrompt, mixRecs, homeSearchColumnsClass, homeSearchMainClass, homeSearchSideClass } from "./shared";
import type { FriendLove, Friends, Home as HomeData, Recommended } from "../../../shared/home";
import type { Blasts } from "../../../shared/listening";
import type { UserRecent } from "../../../shared/users";
import GuestHero from "./home-hero";

export { HomeFrame } from "./shared";

const Leaderboard = lazy(() => import("./leaderboard").then((m) => ({ default: m.Leaderboard })));

function HomeLeaderboard() {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShown(true);
      observer.disconnect();
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="min-h-px">
      {shown && (
        <Suspense fallback={null}>
          <Leaderboard />
        </Suspense>
      )}
    </div>
  );
}

const WELCOME_KEY = "spin:welcome";
const log = logger("home");

function welcomeHidden() {
  try {
    return localStorage.getItem(WELCOME_KEY) === "0";
  } catch (e) {
    log.debug("could not read welcome dismissal", { error: e });
    return false;
  }
}

const RECOMMENDED = "/recommended";
const recentOf = (name: string) => `/user/recent${qs({ name, limit: 5 })}`;
const recColumns =
  "recs mb-[36px] columns-2 gap-x-[20px] upto-600:gap-x-[10px] [@media(min-width:601px)_and_(max-width:900px)]:columns-3 [@media(min-width:601px)_and_(max-width:900px)]:gap-x-[16px] [@media(width>1000px)]:columns-3";

function Recs() {
  const q = useApi<Recommended>(RECOMMENDED);
  return (
    <Async q={q}>
      {(d) => {
        if (!d.listened) return <ImportPrompt />;
        const recs = mixRecs(d);
        if (!recs.length) return <Empty>{t("music.noRecommendationsYet")}</Empty>;
        return (
          <div className={recColumns}>
            {recs.map((r) => (
              <RecCard key={r.kind + r.item.id} {...r} />
            ))}
          </div>
        );
      }}
    </Async>
  );
}

function HomeFeed({ name }: { name: string }) {
  const [hidden, setHidden] = useState(welcomeHidden);
  const [dismissed, setDismissed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (dismissed) heading.current?.focus();
  }, [dismissed]);

  const dismiss = () => {
    setHidden(true);
    setDismissed(true);
    try {
      localStorage.setItem(WELCOME_KEY, "0");
    } catch (e) {
      log.debug("could not save welcome dismissal", { error: e });
    }
  };

  return (
    <>
      {hidden ? (
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          {t("common.navHome")}
        </h1>
      ) : (
        <div className="welcome relative pe-10 mb-6 [&+.state]:mt-0">
          <Button
            kind="bare welcome-x absolute end-0 top-0 size-7 p-0 text-[#8a8a8a] [&_span]:overflow-visible [&_svg]:size-[18px]"
            aria-label={t("music.dismiss")}
            onClick={dismiss}
          >
            <CloseIcon />
          </Button>
          <h1 className="text-[24px] m-0 mb-2 max-[600px]:text-[20px]">{t("music.welcome", { name })}</h1>
          <p className="m-0 text-site-ink-2 max-w-[62ch]">{t("music.welcomeBody")}</p>
        </div>
      )}
      <Pane fallback={<RecCardsSkeleton className={recColumns} count={6} mixed />}>
        <Recs />
      </Pane>
    </>
  );
}

const PLAY_ROWS = [
  "play-rows list-none m-0 mb-7 p-0 [&>li>span]:min-w-0",
  "[&>li]:flex [&>li]:cursor-pointer [&>li]:items-center [&>li]:gap-3 [&>li]:py-3 [&>li]:text-[16px] [&>li]:border-b [&>li]:border-site-line [&>li:first-child]:pt-0",
  "[&_.play-btn]:size-[34px] [&_.play-btn]:rounded-[50%] [&_.play-btn]:border [&_.play-btn]:border-[var(--edge)] [&_.play-btn]:bg-site-card [&_.play-btn]:text-site-ink",
  "[&_li:hover_.play-btn]:bg-site-accent [&_.play-btn.on]:bg-site-accent [&_li:hover_.play-btn]:border-site-accent [&_.play-btn.on]:border-site-accent [&_li:hover_.play-btn]:text-site-on-accent [&_.play-btn.on]:text-site-on-accent",
  "[&_small.form-error]:[margin:2px_0_0] [&_small.form-error]:block [&_small.form-error]:text-[13px] [&_small.form-error]:leading-[1.35] [&_small.form-error]:font-normal",
].join(" ");

function PlayRows() {
  return (
    <ul className={PLAY_ROWS}>
      <StationRow type="library" label={t("music.playLibrary")} />
      <StationRow type="mix" label={t("music.playMix")} />
      <StationRow type="recommended" label={t("music.playRecommendations")} />
    </ul>
  );
}

function FriendsListening({ me }: { me: string }) {
  const { data, error, loading, reload } = useApi<Friends>("/home/friends");
  useFollowingListening(reload);
  const friends = data?.items ?? [];
  const status = error ? "failed" : loading ? "loading" : "ready";
  return (
    <FriendsSection name={me}>
      <div role="status">
        {status === "loading" && <p className="muted">{t("common.loading")}</p>}
        {status === "failed" && <p>{t("music.friendsListeningFailed")}</p>}
        {status === "ready" && !friends.length && <p className="muted">{t("music.friendsListeningEmpty")}</p>}
      </div>
      {status === "failed" && (
        <Button kind="btn ghost" onClick={reload}>
          {t("common.tryAgain")}
        </Button>
      )}
      {!!friends.length && (
        <ul className="feed m-0 list-none p-0">
          {friends.slice(0, 8).map((f) => (
            <li key={f.user.username} className="flex items-center gap-3 border-b border-site-line py-2.5">
              <Avatar user={f.user} />
              <div className="grow [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
                <span>
                  <Link className="strong" to={userUrl(f.user.username)}>
                    <Username user={f.user} />
                  </Link>
                  <UserLabels name={f.user.username} />
                </span>
                <span className="muted">
                  {tx("music.trackByArtist", {
                    track: <Link to={trackUrl(f.track.artist, f.track.title)}>{f.track.title}</Link>,
                    artist: <Link to={artistUrl(f.track.artist)}>{f.track.artist}</Link>,
                  })}
                </span>
              </div>
              {f.nowPlaying ? (
                <NowPlayingLabel className="small" />
              ) : (
                "playedAt" in f.track && (
                  <span className="muted small">{date(f.track.playedAt, { day: "numeric", month: "short" })}</span>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </FriendsSection>
  );
}

function FriendsSection({ name, children }: { name: string; children: ReactNode }) {
  return (
    <Section title={t("music.friendsListening")} more={`${userUrl(name)}/following`} moreLabel={t("music.following")}>
      {children}
    </Section>
  );
}

function ThisWeekBack({ name }: { name: string }) {
  const { data } = useApi<Blasts>(`/user/blasts${qs({ name, offset: 0, ...clock() })}`);
  const year = data?.years[0];
  if (!year) return null;
  return (
    <Section
      title={t("music.thisWeekIn", { year: year.year })}
      more={`${userUrl(name)}/listening-report/blasts`}
      moreLabel={t("user.scrobbleCount", { count: year.playcount })}
    >
      <RankList kind="artist" items={year.topArtists.slice(0, 3)} compact />
    </Section>
  );
}

function FriendLoves({ items }: { items: FriendLove[] }) {
  return (
    <Section title={t("music.lovedByFriends")}>
      <ul className="plain">
        {items.map((love) => (
          <li key={love.user + love.id}>
            <Link className="strong" to={trackUrl(love.artist, love.title)}>
              {love.title}
            </Link>{" "}
            <span className="muted">- {love.artist}</span>
            <br />
            <span className="muted small">
              <HeartIcon on />{" "}
              <Link to={userUrl(love.user)}>
                <Username name={love.user} />
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Home() {
  const { me } = useAuth();
  const username = me?.username;
  useEffect(() => {
    if (username === undefined) return;
    prefetch(RECOMMENDED);
    prefetch(recentOf(username));
  }, [username]);
  useTitle(me ? TITLES.home : TITLES?.guestHome);
  return (
    <>
      {!me && (
        <>
          <GuestHero />
          <SiteBanner />
        </>
      )}
      <HomeContent name={username} />
    </>
  );
}

function HomeContent({ name }: { name?: string }) {
  return (
    <div className={name ? "wrap page home-page pt-0 pb-0 [&:not(:has(>.cols))]:pb-12" : "wrap page"}>
      <div className={name ? homeSearchColumnsClass : sidebarColumns}>
        <div className={name ? homeSearchMainClass : "main"}>
          {name && (
            <>
              <HomeFeed name={name} />
              <Suspense
                fallback={
                  <HomeRecentSection name={name}>
                    <ChartRowsSkeleton rows={5} time />
                  </HomeRecentSection>
                }
              >
                <HomeRecent name={name} />
              </Suspense>
              <Suspense
                fallback={
                  <FriendsSection name={name}>
                    <UserListSkeleton avatar={40} count={8} tail />
                  </FriendsSection>
                }
              >
                <FriendsListening key={name} me={name} />
              </Suspense>
            </>
          )}
          <Suspense fallback={<HomeCharts />}>
            <HomeDataSection />
          </Suspense>
        </div>
        <aside className={name ? homeSearchSideClass : sidebarClass}>
          {name && (
            <>
              <PlayRows />
              <Suspense fallback={null}>
                <ThisWeekBack name={name} />
              </Suspense>
            </>
          )}
          <Suspense fallback={<HomeSidebar name={name} />}>
            <HomeSidebarData name={name} />
          </Suspense>
        </aside>
      </div>
    </div>
  );
}

function HomeDataSection() {
  const q = useApi<HomeData>("/home");
  return (
    <Async q={q}>
      {(data) => (
        <>
          <HomeCharts data={data} />
          <HomeLeaderboard />
        </>
      )}
    </Async>
  );
}

function HomeCharts({ data }: { data?: HomeData }) {
  const week = data?.trendingPeriod === "week";
  return (
    <>
      <Section title={week ? t("music.trendingArtists") : t("music.topArtists")} more="/charts">
        {data ? <Grid kind="artist" cols={4} items={data.trendingArtists.slice(0, 8)} /> : <GridSkeleton count={8} />}
      </Section>
      <Section title={week ? t("music.topTracksThisWeek") : t("music.topTracks")} more="/charts?kind=tracks">
        {data ? <TrackList items={data.trendingTracks} rank={1} count="listeners" /> : <ChartRowsSkeleton rows={10} />}
      </Section>
      <Section title={week ? t("music.albumsOnTheRise") : t("music.topAlbums")} more="/charts?kind=albums">
        {data ? <Grid kind="album" items={data.trendingAlbums} /> : <GridSkeleton cols={6} />}
      </Section>
    </>
  );
}

function HomeSidebarData({ name }: { name?: string }) {
  const q = useApi<HomeData>("/home");
  return q.data ? <HomeSidebar name={name} data={q.data} /> : null;
}

function HomeSidebar({ name, data }: { name?: string; data?: HomeData }) {
  return (
    <>
      {name && !!data?.friendLoves?.length && <FriendLoves items={data.friendLoves} />}
      <Section title={t("music.popularTags")} more="/charts?kind=tags">
        {data ? <TagChips tags={data.tags} /> : <TagChipsSkeleton count={18} />}
      </Section>
      <Section title={t("music.upcomingEvents")} more="/events">
        {data ? <EventList items={data.events} /> : <EventListSkeleton count={4} />}
      </Section>
    </>
  );
}

function HomeRecentSection({ name, children }: { name: string; children: ReactNode }) {
  return (
    <Section title={t("music.yourRecentTracks")} more={`${userUrl(name)}/library`} moreLabel={t("music.library")}>
      {children}
    </Section>
  );
}

function HomeRecent({ name }: { name: string }) {
  const q = useApi<UserRecent>(recentOf(name));
  if (!q.data?.items.length) return null;
  const nowPlaying = "nowPlaying" in q.data ? q.data.nowPlaying : null;
  return (
    <HomeRecentSection name={name}>
      <TrackList items={q.data.items} nowPlaying={nowPlaying} time />
    </HomeRecentSection>
  );
}
import { Username } from "../../ui/username";
