import { Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { PlayIcon, ScrobbleIcon } from "../icons";
import { t } from "../i18n";
import { TITLES, useApi, useTitle } from "../lib";
import { Async, Empty, Section, pageTitleClass } from "../ui/base";
import { EventList, EventListSkeleton } from "../ui/events";
import {
  ChartRowsSkeleton,
  Dismiss,
  RecCard,
  RecCardsSkeleton,
  TrackList,
  recommendationReasonText,
  type TrackRow,
} from "../ui/lists";
import { PlayButton, StationButton } from "../player";
import { HeroActionSkeleton, HomeTabs, ImportPrompt, type HomeTab } from "./music/shared";
import { DismissedRecommendations } from "./dismissed-recommendations";
import { NewReleases } from "./new-releases";
import type { Recommended as RecommendedData } from "../../shared/home";
import type { RecommendedTrack } from "../../shared/recommend";

type RecTab = Exclude<HomeTab, "home" | "dismissed" | "releases">;

const recommendationGrid =
  "recs four mb-[36px] columns-2 gap-x-[20px] upto-600:gap-x-[10px] [@media(min-width:601px)_and_(max-width:900px)]:columns-3 [@media(min-width:601px)_and_(max-width:900px)]:gap-x-[16px] [@media(width>1000px)]:columns-4";

const RECOMMENDED_TITLES: Record<RecTab, () => string> = {
  artists: () => t("music.recommendedArtists"),
  albums: () => t("music.recommendedAlbums"),
  tracks: () => t("music.recommendedTracks"),
  events: () => t("music.recommendedEvents"),
};

const renderTrackDismiss = (row: TrackRow<RecommendedTrack>) => row.id && <Dismiss kind="track" id={row.id} />;

function trackReason(row: RecommendedTrack) {
  const why = recommendationReasonText(row.reason);
  return (
    why && (
      <div className="track-rec-reason muted small wrap-anywhere [&_a]:inline [&_a]:whitespace-normal [&_a]:text-site-link [&_span]:inline [&_span]:whitespace-normal">
        {why}
      </div>
    )
  );
}

function RecommendedBody({ d, at }: { d: RecommendedData; at: HomeTab }) {
  if (at === "events") {
    return d.events.length ? <EventList items={d.events} /> : <Empty>{t("music.noUpcomingEvents")}</Empty>;
  }
  if (!d.listened) return <ImportPrompt />;
  if (at === "tracks") {
    if (!d.tracks.length) return <Empty>{t("music.noRecommendationsYet")}</Empty>;
    const aside = (
      <span className="row">
        <PlayButton queue={d.tracks} label={t("music.playAll")} />
        <StationButton type="recommended" label={t("music.recommendationsRadio")} ghost />
      </span>
    );
    return (
      <Section title={t("music.tracksToTry")} aside={aside}>
        <TrackList items={d.tracks} count="listeners" actions={renderTrackDismiss} description={trackReason} />
      </Section>
    );
  }
  if (at === "albums") {
    if (!d.albums.length) return <Empty>{t("music.noRecommendationsYet")}</Empty>;
    return (
      <div className={recommendationGrid}>
        {d.albums.map((x) => (
          <RecCard key={x.id} kind="album" item={x} />
        ))}
      </div>
    );
  }
  if (!d.artists.length) return <Empty>{t("music.noRecommendationsYet")}</Empty>;
  return (
    <div className={recommendationGrid}>
      {d.artists.map((x) => (
        <RecCard key={x.id} kind="artist" item={x} />
      ))}
    </div>
  );
}

function RecommendedPicks({ at }: { at: RecTab }) {
  useTitle(TITLES.recommended);
  return (
    <>
      <HomeTabs at={at} />
      <div className="wrap page home-page pt-0 pb-[48px] upto-600:pt-[18px]">
        <h1 className={`${pageTitleClass} mt-[28px] mb-[18px]`}>{RECOMMENDED_TITLES[at]()}</h1>
        <Suspense fallback={<RecommendedSkeleton at={at} />}>
          <RecommendedResults at={at} />
        </Suspense>
      </div>
    </>
  );
}

function RecommendedResults({ at }: { at: RecTab }) {
  const q = useApi<RecommendedData>("/recommended");
  return <Async q={q}>{(d) => <RecommendedBody d={d} at={at} />}</Async>;
}

function RecommendedSkeleton({ at }: { at: RecTab }) {
  if (at === "events") return <EventListSkeleton count={6} />;
  if (at === "tracks") {
    return (
      <Section
        title={t("music.tracksToTry")}
        aside={
          <span className="row">
            <HeroActionSkeleton kind="btn">
              <PlayIcon /> {t("music.playAll")}
            </HeroActionSkeleton>
            <HeroActionSkeleton>
              <ScrobbleIcon /> {t("music.recommendationsRadio")}
            </HeroActionSkeleton>
          </span>
        }
      >
        <ChartRowsSkeleton rows={12} ranked={false} />
      </Section>
    );
  }
  return <RecCardsSkeleton count={8} className={recommendationGrid} />;
}

export function Recommended() {
  const show = useSearchParams()[0].get("show");
  if (show === "dismissed") return <DismissedRecommendations />;
  if (show === "releases") return <NewReleases />;
  const at = show === "tracks" || show === "albums" || show === "events" ? show : "artists";
  return <RecommendedPicks at={at} />;
}
