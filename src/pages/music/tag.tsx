import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Suspense } from "../../suspense";
import { useParams } from "react-router-dom";
import { sidebarColumns } from "../../ui/column-classes";
import { t } from "../../i18n";
import { dec, num, qs, tagTitle, tagUrl, TITLES, useApi, useTitle } from "../../lib";
import { Async, Section, Stat, Tabs, Pane, sidebarClass } from "../../ui/base";
import { ChartRowsSkeleton, Grid, GridSkeleton, TrackList } from "../../ui/lists";
import { Loading } from "../../ui/loading";
import { Shoutbox } from "../../ui/shoutbox";
import { TagChips, TagChipsSkeleton } from "../../ui/tags";
import { WikiPage, WikiPageSkeleton, WikiSummary } from "../../ui/wiki";
import { PlayIcon, ScrobbleIcon } from "../../icons";
import { PlayButton, StationButton } from "../../player";
import { Hero, HeroActionSkeleton } from "./shared";
import type { TagPage as TagData } from "../../../shared/tags";

type TagTab = "overview" | "wiki";

function TagTabs({ base }: { base: string }) {
  return (
    <Tabs
      items={[
        [base, t("music.overview"), true],
        [`${base}/+wiki`, t("music.wiki")],
      ]}
    />
  );
}

function TagBodySkeleton({ tab }: { tab: TagTab }) {
  if (tab === "wiki") return <WikiPageSkeleton />;
  return (
    <div className={sidebarColumns}>
      <div className="main">
        <Loading className="mb-[26px] grid max-w-[72ch] gap-2">
          <Skeleton width="97%" height={16} radius="none" />
          <Skeleton width="93%" height={16} radius="none" />
          <Skeleton width="58%" height={16} radius="none" />
        </Loading>
        <Section title={t("music.topArtists")}>
          <GridSkeleton cols={6} count={12} />
        </Section>
        <Section title={t("music.topTracks")}>
          <ChartRowsSkeleton rows={15} />
        </Section>
        <Section title={t("music.topAlbums")}>
          <GridSkeleton cols={6} count={12} />
        </Section>
      </div>
      <aside className={sidebarClass}>
        <Section title={t("music.relatedTags")}>
          <TagChipsSkeleton count={14} />
        </Section>
      </aside>
    </div>
  );
}

export function TagPage({ tab }: { tab: TagTab }) {
  const name = dec(useParams().tag);
  return (
    <Suspense
      fallback={
        <>
          <Hero
            title={name}
            kicker={t("music.tag")}
            tabs={<TagTabs base={tagUrl(name)} />}
            stats={[t("music.timesUsed"), t("music.taggers"), t("music.artists")].map((label) => (
              <Stat
                key={label}
                label={label}
                value={
                  <div className="grid h-[29px] items-center">
                    <Skeleton width={45} height={18} radius="none" />
                  </div>
                }
              />
            ))}
            actions={
              <>
                <HeroActionSkeleton kind="btn">
                  <PlayIcon /> {t("music.playName", { name })}
                </HeroActionSkeleton>
                <HeroActionSkeleton>
                  <ScrobbleIcon /> {t("music.tagRadio")}
                </HeroActionSkeleton>
              </>
            }
          />
          <div className="wrap page">
            <TagBodySkeleton tab={tab} />
          </div>
        </>
      }
    >
      <TagPageContent name={name} tab={tab} />
    </Suspense>
  );
}

function TagPageContent({ name, tab }: { name: string; tab: TagTab }) {
  const base = tagUrl(name);
  const q = useApi<TagData>(`/tag${qs({ name })}`);
  useTitle(q.error?.status === 404 ? TITLES.notFound : tagTitle(q.data?.name ?? name, tab === "wiki"));
  return (
    <Async q={q}>
      {(tag) => (
        <>
          <Hero
            tabs={<TagTabs base={base} />}
            kicker={t("music.tag")}
            title={tag.name}
            stats={
              <>
                <Stat label={t("music.timesUsed")} value={num(tag.taggings)} />
                <Stat label={t("music.taggers")} value={num(tag.taggers)} />
                <Stat label={t("music.artists")} value={num(tag.artists.length)} />
              </>
            }
            actions={
              <>
                <PlayButton queue={tag.tracks} label={t("music.playName", { name: tag.name })} />
                <StationButton type="tag" name={tag.name} label={t("music.tagRadio")} ghost />
              </>
            }
          />
          <div className="wrap page">
            <Pane fallback={<TagBodySkeleton tab={tab} />}>
              {tab === "wiki" ? (
                <WikiPage key={tag.id} type="tag" id={tag.id} title={tag.name} />
              ) : (
                <div className={sidebarColumns}>
                  <div className="main">
                    <WikiSummary wiki={tag.wiki} to={`${base}/+wiki`} />
                    <Section title={t("music.topArtists")}>
                      <Grid
                        kind="artist"
                        items={tag.artists.slice(0, 12)}
                        sub={(a) => t("music.listenerCount", { count: a.listeners })}
                      />
                    </Section>
                    <Section title={t("music.topTracks")}>
                      <TrackList items={tag.tracks.slice(0, 15)} rank={1} count="listeners" />
                    </Section>
                    <Section title={t("music.topAlbums")}>
                      <Grid kind="album" items={tag.albums.slice(0, 12)} />
                    </Section>
                    <Section title={t("music.wall")}>
                      <Shoutbox type="tag" id={tag.id} limit={10} />
                    </Section>
                  </div>
                  <aside className={sidebarClass}>
                    <Section title={t("music.relatedTags")}>
                      {tag.related.length ? (
                        <TagChips tags={tag.related} />
                      ) : (
                        <p className="muted">{t("music.noneYet")}</p>
                      )}
                    </Section>
                  </aside>
                </div>
              )}
            </Pane>
          </div>
        </>
      )}
    </Async>
  );
}
