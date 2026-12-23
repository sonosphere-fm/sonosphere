import { Arrow, MoreIcon, PlusIcon, RightIcon, ScrobbleIcon } from "../../icons";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { sidebarColumns } from "../../ui/column-classes";
import { FeedLinks } from "../../ui/feed-links";
import { lazy, useMemo, useState } from "react";
import { Suspense } from "../../suspense";
import { DropdownMenuItem } from "@astryxdesign/core/DropdownMenu";
import { Button } from "../../kit";
import { TranslatableMarkdown } from "../../ui/translation";
import { StationButton } from "../../player";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { usernameRedirect } from "../../../shared/username-redirect";
import {
  clock,
  api,
  artistUrl,
  date,
  invalidateAll,
  dec,
  num,
  qs,
  trackUrl,
  useApi,
  useAuth,
  userUrl,
  TITLES,
  useTitle,
  userTitle,
} from "../../lib";
import {
  Art,
  Async,
  DateRange,
  Empty,
  Pane,
  Section,
  Stat,
  Tabs,
  sidebarClass,
  toolbarClass,
  useRange,
} from "../../ui/base";
import { CountryLabel } from "../../ui/country-label";
import { EventList, EventListSkeleton } from "../../ui/events";
import { bannerStyle } from "../../ui/image";
import { ChartRowsSkeleton, FollowButton, Grid, GridSkeleton, TrackList, UserListSkeleton } from "../../ui/lists";
import { Loading } from "../../ui/loading";
import { MoreMenu } from "../../ui/more-menu";
import { ScrobbleMenu } from "../../ui/scrobble-menu";
import { shortUserUrl } from "../../../shared/paths";
import { ReportButton, Shoutbox, ShoutboxSkeleton } from "../../ui/shoutbox";
import { TagChipsSkeleton } from "../../ui/tags";
import { Hero, HeroActionSkeleton } from "../music/shared";
import { ProfileLinkIcon } from "../../ui/profile-link-icon";
import { t, tx } from "../../i18n";
import { UserLabels } from "../../ui/user-labels";
import { Username } from "../../ui/username";
import { CosmeticAvatar } from "../../ui/cosmetics";
import { ProfileCosmetics } from "../../ui/profile-cosmetics";
import { ProfileShellTheme, profileAccentStyle } from "../../ui/profile-accent";
import {
  EarwormsSkeleton,
  JournalSkeleton,
  LibraryArtistSkeleton,
  LibrarySkeleton,
  ProfilePlaylistsSkeleton,
  ReportBodySkeleton,
  ReportNavigation,
} from "./tab-loading";
import type { BlockResult } from "../../../shared/blocks";
import type { UserEvents as UserEventList } from "../../../shared/events";
import { reportType, type RecentTrack, type TopAlbum, type TopArtist, type TopTrack } from "../../../shared/listening";
import type { SuspendResult } from "../../../shared/reports";
import type { ProfileCore as Profile, ProfileDetails, UserRecent, UserTop } from "../../../shared/users";
import type { TasteLabel } from "../../../shared/recommend";

const PROFILE_NOTICE =
  "notice [margin:0_0_20px] border-s-[3px] border-s-site-accent bg-[light-dark(#f6f3ee,#121636)] px-[14px] py-[10px] [.profile-theme[data-profile-accent=custom]_&]:[background:var(--profile-surface)]";

const Journal = lazy(() => import("./journal").then((m) => ({ default: m.Journal })));
const JournalPost = lazy(() => import("./journal").then((m) => ({ default: m.JournalPost })));
const JournalEditor = lazy(() => import("./journal").then((m) => ({ default: m.JournalEditor })));
const Library = lazy(() => import("./library").then((m) => ({ default: m.Library })));
const LibraryArtist = lazy(() => import("./library").then((m) => ({ default: m.LibraryArtist })));
const Report = lazy(() => import("./report").then((m) => ({ default: m.Report })));
const People = lazy(() => import("./social").then((m) => ({ default: m.People })));
const Neighbours = lazy(() => import("./social").then((m) => ({ default: m.Neighbours })));
const Loved = lazy(() => import("./social").then((m) => ({ default: m.Loved })));
const Obsessions = lazy(() => import("./social").then((m) => ({ default: m.Obsessions })));
const Playlists = lazy(() => import("./social").then((m) => ({ default: m.Playlists })));
const UserTags = lazy(() => import("./social").then((m) => ({ default: m.UserTags })));

type Tab =
  | "overview"
  | "library"
  | "library-artist"
  | "report"
  | "following"
  | "followers"
  | "loved"
  | "obsessions"
  | "playlists"
  | "events"
  | "neighbours"
  | "tags"
  | "shoutbox"
  | "cosmetics"
  | "journal"
  | "journal-new"
  | "journal-post"
  | "journal-edit";

const TITLE_TABS: Partial<Record<Tab, string>> = { "library-artist": "library", report: "listening-report" };

function pageTitle(name: string, tab: Tab) {
  if (tab === "journal-post") return null;
  if (tab === "journal-new" || tab === "journal-edit") return TITLES.editJournal;
  return userTitle(name, TITLE_TABS[tab] ?? tab);
}

function selectedReport(type?: string) {
  return type === "stats" || type === "blasts" || type === "compare" ? type : reportType(type);
}

const LISTENING_TABS: Tab[] = ["library", "library-artist", "report", "loved", "neighbours", "obsessions"];

const setBlock = (username: string, block: boolean) => api<BlockResult>("/block", { body: { username, block } });

function profileTabs(u: Profile | undefined, base: string, locked: boolean) {
  const tabs: [string, string, boolean?][] = [
    [base, t("user.tabOverview"), true],
    [`${base}/listening-report`, t("user.tabReports")],
    [`${base}/library`, t("user.tabLibrary")],
    [`${base}/following`, t("user.tabFollowing", { count: u?.following ?? "…" })],
    [`${base}/followers`, t("user.tabFollowers", { count: u?.followers ?? "…" })],
    [`${base}/loved`, t("user.tabLoved")],
    [`${base}/journal`, t("user.tabJournal")],
    [`${base}/earworms`, t("user.tabEarworms")],
    [`${base}/playlists`, t("user.tabPlaylists")],
    [`${base}/events`, t("user.tabEvents")],
    [`${base}/soundalikes`, t("user.tabSoundalikes")],
    [`${base}/tags`, t("user.tabTags")],
    [`${base}/wall`, t("user.tabWall", { count: u?.shoutCount ?? "…" })],
  ];
  if (!locked) return tabs;
  // A private listener's profile has no listening tabs, numbers or station for anyone else.
  const listening = new Set([
    `${base}/listening-report`,
    `${base}/library`,
    `${base}/loved`,
    `${base}/soundalikes`,
    `${base}/earworms`,
  ]);
  return tabs.filter((t) => !listening.has(t[0]));
}

function useProfileDetails(name: string, overview: boolean) {
  const q = useApi<ProfileDetails>(`/user/details${qs({ name, overview: overview ? 1 : 0, ...clock() })}`);
  return q.loading ? null : q.data;
}

function ProfileStreak({ name, base, overview }: { name: string; base: string; overview: boolean }) {
  const streak = useProfileDetails(name, overview)?.streak ?? 0;
  if (!streak) return null;
  return (
    <Stat
      label={t("user.statStreak")}
      value={<Link to={`${base}/listening-report/stats`}>{t("user.dayCount", { count: streak })}</Link>}
    />
  );
}

function ProfileStats({ u, base, locked, overview }: { u: Profile; base: string; locked: boolean; overview: boolean }) {
  const followers = (
    <Stat label={t("user.statFollowers")} value={<Link to={`${base}/followers`}>{num(u.followers)}</Link>} />
  );
  if (locked) return followers;
  return (
    <>
      <Stat label={t("user.statScrobbles")} value={<Link to={`${base}/library`}>{num(u.playcount)}</Link>} />
      <Stat label={t("user.statArtists")} value={<Link to={`${base}/library/artists`}>{num(u.artistCount)}</Link>} />
      <Stat label={t("user.statLovedTracks")} value={<Link to={`${base}/loved`}>{num(u.lovedCount)}</Link>} />
      <Suspense fallback={null}>
        <ProfileStreak name={u.username} base={base} overview={overview} />
      </Suspense>
      {followers}
    </>
  );
}

function ProfileActions({ u, mine, onChange }: { u: Profile; mine: boolean; onChange: () => void }) {
  const { me } = useAuth();
  if (mine) {
    return (
      <>
        <Button kind="btn ghost" href="/settings">
          {t("user.editProfile")}
        </Button>
        <Button kind="btn ghost" href="/settings/appearance#cosmetics">
          {t("user.cosmetics")}
        </Button>
        <Button kind="btn ghost" href="/scrobble">
          {t("user.scrobbleManually")}
        </Button>
        <MoreMenu label={t("user.moreActions", { name: u.username })} link={shortUserUrl(u.id)} />
      </>
    );
  }
  return (
    <>
      {!u.blocked && <FollowButton username={u.username} following={u.isFollowing} onChange={onChange} />}
      {!u.hidden && <StationButton type="library" name={u.username} label={t("user.playLibrary")} ghost />}
      {me && !u.blocked && (
        <Button kind="btn ghost" href={`/messages/to/${encodeURIComponent(u.username)}`}>
          {t("user.message")}
        </Button>
      )}
      <ProfileMenu u={u} onChange={onChange} />
    </>
  );
}

export function UserPage({ tab }: { tab: Tab }) {
  const p = useParams();
  const name = p.name!;
  return (
    <Suspense fallback={<ProfileSkeleton name={name} tab={tab} />}>
      <ProfileContent tab={tab} name={name} />
    </Suspense>
  );
}

function ProfileSkeleton({ name, tab }: { name: string; tab: Tab }) {
  const { me } = useAuth();
  const base = userUrl(name);
  return (
    <>
      <Hero
        art={
          <div className="aspect-square overflow-hidden rounded-[50%]">
            <Skeleton radius="none" />
          </div>
        }
        kicker={t("user.listener")}
        title={name}
        sub={
          <div className="h-[25px] content-center upto-600:h-[44px]">
            <Skeleton width="min(60%, 16rem)" height={14} radius="none" />
          </div>
        }
        stats={[t("user.statScrobbles"), t("user.statArtists"), t("user.statLovedTracks"), t("user.statFollowers")].map(
          (label) => (
            <Stat
              key={label}
              label={label}
              value={
                <div className="h-[29px] content-center upto-600:h-[23px]">
                  <Skeleton width={45} height={18} radius="none" />
                </div>
              }
            />
          )
        )}
        actions={
          <>
            {me?.username === name ? (
              <>
                <HeroActionSkeleton>{t("user.editProfile")}</HeroActionSkeleton>
                <HeroActionSkeleton>{t("user.cosmetics")}</HeroActionSkeleton>
                <HeroActionSkeleton>{t("user.scrobbleManually")}</HeroActionSkeleton>
              </>
            ) : (
              <>
                <HeroActionSkeleton kind="btn">
                  <PlusIcon /> {t("user.follow")}
                </HeroActionSkeleton>
                <HeroActionSkeleton>
                  <ScrobbleIcon /> {t("user.playLibrary")}
                </HeroActionSkeleton>
                {me && <HeroActionSkeleton>{t("user.message")}</HeroActionSkeleton>}
              </>
            )}
            <HeroActionSkeleton kind="btn ghost sq">
              <MoreIcon />
            </HeroActionSkeleton>
          </>
        }
        tabs={<Tabs items={profileTabs(undefined, base, false)} />}
      />
      <div className="wrap page">
        <ProfileBodySkeleton tab={tab} base={base} name={name} mine={me?.username === name} />
      </div>
    </>
  );
}

function ProfileBodySkeleton({ tab, base, name, mine }: { tab: Tab; base: string; name: string; mine: boolean }) {
  const { type } = useParams();
  const [params] = useSearchParams();
  if (tab === "cosmetics") return null;
  if (tab === "library") return <LibrarySkeleton base={base} mine={mine} />;
  if (tab === "library-artist") return <LibraryArtistSkeleton base={base} />;
  if (tab === "report") {
    const report = selectedReport(type);
    return (
      <>
        <ReportNavigation base={base} type={report} />
        <ReportBodySkeleton name={name} type={report} />
      </>
    );
  }
  if (tab === "following" || tab === "followers") return <UserListSkeleton count={12} />;
  if (tab === "neighbours")
    return (
      <>
        <p className="muted">{tx("user.soundalikesIntro", { name: <Username name={name} /> })}</p>
        <UserListSkeleton count={12} />
      </>
    );
  if (tab === "loved")
    return (
      <>
        <Loading className="mb-4 grid h-6 items-center">
          <Skeleton width={160} height={16} radius="none" />
        </Loading>
        <ChartRowsSkeleton rows={15} time />
      </>
    );
  if (tab === "events") return <EventListSkeleton count={5} />;
  if (tab === "playlists") return <ProfilePlaylistsSkeleton mine={mine} />;
  if (tab === "obsessions") return <EarwormsSkeleton />;
  if (tab === "shoutbox") return <ShoutboxSkeleton />;
  if (tab === "journal" || tab === "journal-post" || tab === "journal-edit" || tab === "journal-new") {
    return <JournalSkeleton view={tab} mine={mine} base={base} name={name} />;
  }
  if (tab === "tags") {
    const tag = params.get("tag");
    if (!tag) return <TagChipsSkeleton count={30} />;
    return (
      <>
        <div className={toolbarClass}>
          <h2>{tx("user.taggedBy", { tag, name: <Username name={name} /> })}</h2>
        </div>
        <Loading>
          <ul className="plain" aria-hidden="true">
            {Array.from({ length: 10 }, (_, row) => (
              <li key={row} className="flex items-center gap-2">
                <Skeleton width={54} height={17} radius="none" />
                <Skeleton width={`${35 + (row % 4) * 7}%`} height={16} radius="none" />
              </li>
            ))}
          </ul>
        </Loading>
      </>
    );
  }
  return (
    <div className={sidebarColumns}>
      <div className="main">
        <Section title={t("user.recentTracks")} more={`${base}/library`} moreLabel={t("user.moreTracks")}>
          <ChartRowsSkeleton rows={10} time />
        </Section>
        <div className={toolbarClass}>
          <h2>{t("user.topMusic")}</h2>
          <DateRange def="7day" />
        </div>
        <Section sub title={t("music.artists")} more={`${base}/library/artists`}>
          <GridSkeleton count={8} />
        </Section>
        <Section sub title={t("music.albums")} more={`${base}/library/albums`}>
          <GridSkeleton count={8} />
        </Section>
        <Section sub title={t("music.tracks")} more={`${base}/library/tracks`}>
          <ChartRowsSkeleton rows={10} />
        </Section>
      </div>
      <aside className={sidebarClass}>
        <Section title={t("user.about")}>
          <div className="grid gap-2">
            <Skeleton width="96%" height={14} radius="none" />
            <Skeleton width="70%" height={14} radius="none" />
          </div>
        </Section>
        <Section title={t("user.library")}>
          <div className="grid gap-2">
            <Skeleton width="60%" height={17} radius="none" />
            <Skeleton width="68%" height={17} radius="none" />
            <Skeleton width="55%" height={17} radius="none" />
          </div>
        </Section>
      </aside>
    </div>
  );
}

function ProfileContent({ tab, name }: { tab: Tab; name: string }) {
  const p = useParams();
  const base = userUrl(name);
  const q = useApi<Profile>(`/user${qs({ name, core: 1 })}`);
  const { me } = useAuth();
  useTitle(q.error?.status === 404 ? TITLES.notFound : pageTitle(q.data?.username ?? name, tab));
  const location = useLocation();
  const redirect = q.data
    ? usernameRedirect(
        new URL(location.pathname + location.search + location.hash, window.location.origin),
        q.data.username
      )
    : null;
  if (redirect) return <Navigate to={redirect} replace />;
  return (
    <Async q={q}>
      {(u) => {
        const mine = me?.username === u.username;
        if (tab === "cosmetics") {
          return <Navigate to={mine ? "/settings/appearance#cosmetics" : userUrl(u.username)} replace />;
        }
        const locked = u.locked && !mine;
        const details = [u.realname, u.pronouns].filter(Boolean).join(" · ");
        const since = t("user.scrobblingSince", { date: date(u.registeredAt) });
        return (
          <div
            className="profile-theme"
            data-cos-motion={u.showCosmetics !== false ? "on" : "off"}
            data-now-playing={u.nowPlaying ? "on" : "off"}
            data-scrobble-fx={u.cosmetics?.find((c) => c.slot === "scrobble_fx")?.id}
            data-profile-accent={u.profileAccent ? "custom" : undefined}
            style={profileAccentStyle(u)}
          >
            <ProfileShellTheme user={u} name={name} />
            <ProfileCosmetics user={u} nowPlaying={!!u.nowPlaying} />
            <Hero
              tabs={<Tabs items={profileTabs(u, base, locked)} />}
              banner={u.banner}
              bannerStyle={bannerStyle(u)}
              art={
                <CosmeticAvatar name={u.username} size={180} appearance={u} nowPlaying={!!u.nowPlaying}>
                  <Art image={u.image} kind="user" />
                </CosmeticAvatar>
              }
              kicker={u.followsYou ? t("user.followsYou") : t("user.listener")}
              title={
                <span className="hero-name flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Username user={u} />
                  <UserLabels name={u.username} all large />
                </span>
              }
              sub={
                <>
                  {details && `${details} · `}
                  {u.country && (
                    <>
                      <CountryLabel country={u.country} />
                      {" · "}
                    </>
                  )}
                  {since}
                </>
              }
              stats={<ProfileStats u={u} base={base} locked={locked} overview={tab === "overview"} />}
              actions={<ProfileActions u={u} mine={mine} onChange={q.reload} />}
            />
            <div className="wrap page">
              {u.blocked && (
                <p className={PROFILE_NOTICE}>
                  {tx("user.blockedNotice", { name: <Username user={u} /> })}{" "}
                  <Button kind="link" type="button" onClick={() => setBlock(u.username, false).then(q.reload)}>
                    {t("user.unblock")}
                  </Button>
                </p>
              )}
              {u.suspended && (mine || me?.admin) && (
                <p className={PROFILE_NOTICE}>
                  {mine ? t("user.suspendedSelf") : tx("user.suspendedOther", { name: <Username user={u} /> })}
                </p>
              )}
              <Pane fallback={<ProfileBodySkeleton tab={tab} base={base} name={u.username} mine={mine} />}>
                {tab === "journal" && <Journal name={u.username} mine={mine} />}
                {tab === "journal-post" && <JournalPost name={u.username} id={Number(p.post)} mine={mine} />}
                {tab === "journal-new" &&
                  (mine ? (
                    <JournalEditor name={u.username} />
                  ) : (
                    <Empty>{tx("user.onlyOwnerWrite", { name: <Username user={u} /> })}</Empty>
                  ))}
                {tab === "journal-edit" &&
                  (mine ? (
                    <JournalEditor key={`${u.username}:${p.post}`} name={u.username} id={Number(p.post)} />
                  ) : (
                    <Empty>{tx("user.onlyOwnerEdit", { name: <Username user={u} /> })}</Empty>
                  ))}
                {tab === "overview" && <Overview u={u} mine={mine} locked={locked} />}
                {locked && LISTENING_TABS.includes(tab) && (
                  <Empty>{tx("user.listeningPrivate", { name: <Username user={u} /> })}</Empty>
                )}
                {tab === "library" && !locked && <Library name={u.username} mine={mine} />}
                {tab === "library-artist" && !locked && <LibraryArtist name={u.username} artist={dec(p.artist)} />}
                {tab === "report" && !locked && <Report name={u.username} type={selectedReport(p.type)} />}
                {tab === "following" && (
                  <People
                    list="following"
                    name={name}
                    empty={tx("user.notFollowingAnyone", { name: <Username user={u} /> })}
                  />
                )}
                {tab === "followers" && <People list="followers" name={name} empty={t("user.noFollowers")} />}
                {tab === "loved" && !locked && <Loved name={u.username} />}
                {tab === "obsessions" && <Obsessions name={u.username} mine={mine} />}
                {tab === "playlists" && <Playlists name={u.username} mine={mine} />}
                {tab === "events" && <UserEvents name={u.username} />}
                {tab === "neighbours" && !locked && <Neighbours name={u.username} />}
                {tab === "tags" && <UserTags name={u.username} />}
                {tab === "shoutbox" && <Shoutbox type="user" id={u.id} />}
              </Pane>
              <FeedLinks name={u.username} hidden={u.hidden || u.locked} locked={u.locked} />
            </div>
          </div>
        );
      }}
    </Async>
  );
}

function ProfileMenu({ u, onChange }: { u: Profile; onChange: () => void }) {
  const { me } = useAuth();
  const [reporting, setReporting] = useState(false);

  const done = () => {
    invalidateAll();
    onChange();
  };
  const toggleBlock = () => setBlock(u.username, !u.blocked).then(done);
  const toggleSuspend = () =>
    api<SuspendResult>("/mod/suspend", { body: { username: u.username, suspended: !u.suspended } }).then(done);

  return (
    <>
      <MoreMenu label={t("user.moreActions", { name: u.username })} link={shortUserUrl(u.id)}>
        {me && (
          <DropdownMenuItem label={u.blocked ? t("user.unblockUser") : t("user.blockUser")} onClick={toggleBlock} />
        )}
        {me && <DropdownMenuItem label={t("user.reportProfile")} onClick={() => setReporting(true)} />}
        {me?.admin && (
          <DropdownMenuItem
            label={u.suspended ? t("user.liftSuspension") : t("user.suspendFromPosting")}
            onClick={toggleSuspend}
          />
        )}
      </MoreMenu>
      <ReportButton type="user" id={u.id} open={reporting} onClose={() => setReporting(false)} />
    </>
  );
}

function UserEvents({ name }: { name: string }) {
  const q = useApi<UserEventList>(`/user/events${qs({ name })}`);
  return (
    <Async q={q}>
      {(d) =>
        d.items.length ? (
          <EventList items={d.items} />
        ) : (
          <Empty>
            {t("user.noEvents")}{" "}
            <Link to="/events">
              {t("user.findEvents")} <RightIcon />
            </Link>
          </Empty>
        )
      }
    </Async>
  );
}

function Overview({ u, mine, locked }: { u: Profile; mine: boolean; locked: boolean }) {
  if (!locked) return <OpenOverview u={u} mine={mine} />;
  return (
    <div className={sidebarColumns}>
      <div className="main">
        <Section title={t("user.listening")}>
          <Empty>{tx("user.listeningPrivate", { name: <Username user={u} /> })}</Empty>
        </Section>
        <Section title={t("user.wall")} more={`${userUrl(u.username)}/wall`} moreLabel={t("user.wholeWall")}>
          <Shoutbox type="user" id={u.id} limit={5} />
        </Section>
      </div>
      <aside className={sidebarClass}>
        <About u={u} />
        <Suspense fallback={null}>
          <ProfileSidebarDetails name={u.username} locked />
        </Suspense>
      </aside>
    </div>
  );
}

function About({ u }: { u: Profile }) {
  const links = useMemo(
    () =>
      u.links?.length ? (
        <ul className="list-none m-0 p-0 grid [overflow-wrap:anywhere]">
          {u.links.map((link, i) => (
            <li key={i}>
              <a
                className="inline-flex items-center gap-2"
                href={link.url}
                rel="nofollow noopener noreferrer"
                target="_blank"
              >
                <ProfileLinkIcon url={link.url} />
                {link.label || link.url.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
      ) : null,
    [u.links]
  );
  if (!u.about && !u.links?.length) return null;
  return (
    <Section title={t("user.about")}>
      <div className="profile-about min-w-0 wrap-anywhere">
        <TranslatableMarkdown
          type="about"
          id={u.id}
          language={u.aboutLanguage}
          text={u.about}
          className="prose min-w-0 max-w-full leading-[1.6] whitespace-pre-line [&_pre]:whitespace-pre-wrap [&_pre]:wrap-anywhere"
          images
          typography
        />
        {links}
      </div>
    </Section>
  );
}

function ProfileSidebarDetails({ name, locked }: { name: string; locked?: boolean }) {
  const details = useProfileDetails(name, true);
  if (!details) return null;
  return (
    <>
      {!locked && details.taste && <Compatibility taste={details.taste} />}
      <Earworm name={name} obsession={details.obsession} />
    </>
  );
}

function Earworm({ name, obsession: o }: { name: string; obsession: ProfileDetails["obsession"] }) {
  if (!o) return null;
  return (
    <Section title={t("user.currentEarworm")} more={`${userUrl(name)}/earworms`} moreLabel={t("user.all")}>
      <div className="obsession">
        <Link className="w-[72px] flex-none" to={trackUrl(o.artist, o.title)} tabIndex={-1} aria-hidden="true">
          <Art image={o.image} />
        </Link>
        <div className="[&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
          <Link className="strong text-[17px]" to={trackUrl(o.artist, o.title)}>
            {o.title}
          </Link>
          <Link className="muted" to={artistUrl(o.artist)}>
            {o.artist}
          </Link>
          {o.comment && <p className="small">“{o.comment}”</p>}
        </div>
      </div>
    </Section>
  );
}

function tasteLabel(label: TasteLabel) {
  const labels: Record<TasteLabel, string> = {
    Super: t("user.tasteSuper"),
    "Very High": t("user.tasteVeryHigh"),
    High: t("user.tasteHigh"),
    Medium: t("user.tasteMedium"),
    Low: t("user.tasteLow"),
    "Very Low": t("user.tasteVeryLow"),
  };
  return labels[label];
}

function Compatibility({ taste }: { taste: NonNullable<ProfileDetails["taste"]> }) {
  return (
    <Section title={t("user.yourCompatibility")}>
      <div className="taste mb-[8px]">
        <div className="taste-bar mb-[6px] block h-[8px] bg-(--line)">
          <span
            className={
              "block h-full bg-site-accent [.profile-theme[data-profile-accent=custom]_&]:[border-inline-start:3px_solid_var(--profile-text)] " +
              "[.profile-theme[data-profile-accent=custom]_&]:[background:linear-gradient(90deg,var(--profile-accent),var(--profile-accent-end))] " +
              "forced-colors:[.profile-theme[data-profile-accent=custom]_&]:[background:Highlight] " +
              "forced-colors:[.profile-theme[data-profile-accent=custom]_&]:[border-inline-start-color:Highlight]"
            }
            style={{ width: `${Math.min(100, Math.max(4, taste.score * 100))}%` }}
          />
        </div>
        <b>{tasteLabel(taste.label)}</b>
      </div>
      {taste.artists.length > 0 ? (
        <p className="small">
          {tx("user.bothListenTo", {
            artists: taste.artists.map((a, i) => (
              <span key={a.name}>
                {i > 0 && ", "}
                <Link to={artistUrl(a.name)}>{a.name}</Link>
              </span>
            )),
          })}
        </p>
      ) : (
        <p className="muted small">{t("user.noArtistsInCommon")}</p>
      )}
    </Section>
  );
}

const renderScrobbleMenu = (row: RecentTrack) => <ScrobbleMenu row={row} />;

function RecentTracks({ d, u, mine }: { d: UserRecent; u: Profile; mine: boolean }) {
  if ("hidden" in d) return <Empty>{tx("user.recentPrivate", { name: <Username user={u} /> })}</Empty>;
  if (d.items.length || d.nowPlaying)
    return (
      <TrackList items={d.items} nowPlaying={d.nowPlaying} time timeActions={mine ? renderScrobbleMenu : undefined} />
    );
  if (!mine) return <Empty>{t("user.noScrobbles")}</Empty>;
  return (
    <Empty>
      {tx("user.nothingScrobbled", {
        manual: <Link to="/scrobble">{t("user.scrobbleManuallyLink")}</Link>,
        settings: (
          <Link to="/settings/applications">
            {t("user.settingsLink")}
            <Arrow say=", " />
            {t("user.applicationsLink")}
          </Link>
        ),
      })}
    </Empty>
  );
}

function OverviewRecent({ u, mine }: { u: Profile; mine: boolean }) {
  const q = useApi<UserRecent>(`/user/recent${qs({ name: u.username, limit: 10 })}`);
  return <Async q={q}>{(d) => <RecentTracks d={d} u={u} mine={mine} />}</Async>;
}

function OverviewTopGrid({ path, kind }: { path: string; kind: "artist" | "album" }) {
  const q = useApi<UserTop<TopArtist | TopAlbum>>(path);
  return (
    <Async q={q}>
      {(d) => (
        <Grid kind={kind} cols={4} items={d.items} sub={(item) => t("user.scrobbleCount", { count: item.playcount })} />
      )}
    </Async>
  );
}

function OverviewTopTracks({ path }: { path: string }) {
  const q = useApi<UserTop<TopTrack>>(path);
  return <Async q={q}>{(d) => <TrackList items={d.items} rank={1} count="playcount" />}</Async>;
}

function OpenOverview({ u, mine }: { u: Profile; mine: boolean }) {
  const base = userUrl(u.username);
  const [sp] = useSearchParams();
  const range = useRange("7day");
  const top = (kind: "artists" | "albums" | "tracks") =>
    `/user/top${qs({ name: u.username, kind, ...range, limit: kind === "tracks" ? 10 : 8 })}`;
  const library = (kind: string) =>
    `${base}/library/${kind}${qs({ period: range.period, from: sp.get("from"), to: sp.get("to") })}`;
  return (
    <div className={sidebarColumns}>
      <div className="main">
        <Section title={t("user.recentTracks")} more={`${base}/library`} moreLabel={t("user.moreTracks")}>
          <Suspense fallback={<ChartRowsSkeleton rows={10} time />}>
            <OverviewRecent u={u} mine={mine} />
          </Suspense>
        </Section>
        <div className={toolbarClass}>
          <h2 className="[.profile-theme[data-profile-accent=custom]_&]:text-(color:--profile-text)">
            {t("user.topMusic")}
          </h2>
          <DateRange def="7day" />
        </div>
        <Section sub title={t("music.artists")} more={library("artists")}>
          <Suspense fallback={<GridSkeleton count={8} />}>
            <OverviewTopGrid path={top("artists")} kind="artist" />
          </Suspense>
        </Section>
        <Section sub title={t("music.albums")} more={library("albums")}>
          <Suspense fallback={<GridSkeleton count={8} />}>
            <OverviewTopGrid path={top("albums")} kind="album" />
          </Suspense>
        </Section>
        <Section sub title={t("music.tracks")} more={library("tracks")}>
          <Suspense fallback={<ChartRowsSkeleton rows={10} />}>
            <OverviewTopTracks path={top("tracks")} />
          </Suspense>
        </Section>
        <Section title={t("user.wall")} more={`${base}/wall`} moreLabel={t("user.wholeWall")}>
          <Shoutbox type="user" id={u.id} limit={5} />
        </Section>
      </div>
      <aside className={sidebarClass}>
        <About u={u} />
        <Suspense fallback={null}>
          <ProfileSidebarDetails name={u.username} />
        </Suspense>
        <Section title={t("user.library")}>
          <ul className="plain">
            <li>
              <Link to={`${base}/library/artists`}>{t("user.artistCount", { count: u.artistCount })}</Link>
            </li>
            <li>
              <Link to={`${base}/library/albums`}>{t("user.albumCount", { count: u.albumCount })}</Link>
            </li>
            <li>
              <Link to={`${base}/library/tracks`}>{t("user.trackCount", { count: u.trackCount })}</Link>
            </li>
            <li>
              <Link to={`${base}/listening-report/week`}>{t("user.weeklyReport")}</Link>
            </li>
            <li>
              <Link to={`${base}/listening-report/month`}>{t("user.monthlyReport")}</Link>
            </li>
            <li>
              <Link to={`${base}/listening-report/year`}>{t("user.yearlyReport")}</Link>
            </li>
            <li>
              <Link to={`${base}/listening-report/all`}>{t("user.allTimeReport")}</Link>
            </li>
          </ul>
        </Section>
      </aside>
    </div>
  );
}
