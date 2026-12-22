import { ChevronIcon, LeftIcon, RightIcon } from "../../icons";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Suspense } from "../../suspense";
import { t } from "../../i18n";
import { Button, pagerClass, SearchField } from "../../kit";
import { useNavigate, useSearchParams } from "react-router-dom";
import { searchTitle, useApi, useParam, useTitle } from "../../lib";
import { Async, Empty, Section, sectionMoreFooterClass, pageTitleClass } from "../../ui/base";
import { ChartRowsSkeleton, Grid, GridSkeleton, TrackList, UserList, UserListSkeleton } from "../../ui/lists";
import { TagChips, TagChipsSkeleton } from "../../ui/tags";
import { useSearchAhead } from "../../search-ahead";
import { searchApi } from "../../../shared/routes";
import type { SearchResults } from "../../../shared/search";
import { TopTabs, homeSearchColumnsClass, homeSearchMainClass, homeSearchSideClass } from "./shared";

const types = () => [
  ["all", t("music.topResults")],
  ["artists", t("music.artists")],
  ["albums", t("music.albums")],
  ["tracks", t("music.tracks")],
  ["tags", t("music.tags")],
  ["users", t("music.listeners")],
];

const noMusic = (d: SearchResults) => !d.artists.length && !d.albums.length && !d.tracks.length;

function SearchForm({ term, className }: { term: string; className: string }) {
  const nav = useNavigate();
  const [draft, setDraft] = useState(term);
  useEffect(() => setDraft(term), [term]);
  useSearchAhead(draft, term);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const query = draft.trim();
    if (query) nav(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <form className={className} onSubmit={submit} role="search">
      <SearchField
        clearable
        value={draft}
        onChange={setDraft}
        label={t("music.searchHeading")}
        placeholder={t("music.searchPlaceholder")}
        autoFocus={!term}
      />
    </form>
  );
}

export function SearchPage() {
  const [sp] = useSearchParams();
  const term = sp.get("q") || "";
  const [type, setType] = useParam("type", "all");
  const page = type === "all" ? 1 : Number(sp.get("page")) || 1;
  useTitle(searchTitle(term));

  if (!term) {
    return (
      <div className="wrap page">
        <h1 className={`${pageTitleClass} center mt-[28px] mb-[22px] text-center`}>{t("music.searchHeading")}</h1>
        <div className="max-w-[640px] mx-auto">
          <SearchForm term={term} className="max-w-[720px] mb-6" />
        </div>
      </div>
    );
  }

  const results = (d: SearchResults) => {
    const allType = type === "all";
    const more = (k: keyof NonNullable<SearchResults["more"]>, label: string) => {
      if (!allType || !d.more?.[k]) return null;
      return (
        <p className={sectionMoreFooterClass}>
          <Button
            kind="link text-[14px] font-semibold normal-case tracking-normal text-site-link [font-family:var(--mono)]"
            onClick={() => setType(k)}
          >
            {label} <ChevronIcon />
          </Button>
        </p>
      );
    };
    const social = !allType || noMusic(d);
    return (
      <>
        {[d.artists, d.albums, d.tracks, d.tags, d.users].every((x) => !x.length) && (
          <Empty>{allType ? t("music.noMusicFound", { term }) : t("music.noResultsFound", { term })}</Empty>
        )}
        {d.artists.length > 0 && (
          <Section title={t("music.artists")}>
            <Grid flush kind="artist" items={d.artists} />
            {more("artists", t("music.moreArtists"))}
          </Section>
        )}
        {d.albums.length > 0 && (
          <Section title={t("music.albums")}>
            <Grid flush kind="album" items={d.albums} />
            {more("albums", t("music.moreAlbums"))}
          </Section>
        )}
        {d.tracks.length > 0 && (
          <Section title={t("music.tracks")}>
            <TrackList items={d.tracks} showDuration />
            {more("tracks", t("music.moreTracks"))}
          </Section>
        )}
        {social && d.tags.length > 0 && (
          <Section title={t("music.tags")}>
            <TagChips tags={d.tags} />
          </Section>
        )}
        {social && d.users.length > 0 && (
          <Section title={t("music.listeners")}>
            <UserList items={d.users} />
          </Section>
        )}
        {!allType && (
          <div className={pagerClass}>
            <PagerSimple page={page} more={Object.values(d.more ?? {}).some(Boolean)} />
          </div>
        )}
      </>
    );
  };
  const path = searchApi(term, type, page);

  return (
    <>
      <div className="wrap">
        <h1 className={`${pageTitleClass} mt-7 mb-2`}>{t("music.searchResultsFor", { term })}</h1>
      </div>
      <TopTabs>
        {types().map(([k, l]) => (
          <Button key={k} kind={k === type ? "active" : ""} aria-pressed={k === type} onClick={() => setType(k)}>
            {l}
          </Button>
        ))}
      </TopTabs>
      <div className="wrap search-page py-0">
        <div className={homeSearchColumnsClass}>
          <div className={homeSearchMainClass}>
            <SearchForm term={term} className="mb-7" />
            <Suspense fallback={<SearchResultsSkeleton type={type} />}>
              <SearchResultsData path={path}>{results}</SearchResultsData>
            </Suspense>
          </div>
          <aside className={homeSearchSideClass}>
            {type === "all" && (
              <Suspense fallback={null}>
                <SearchSidebarResults path={path} />
              </Suspense>
            )}
            <Section title={t("music.cantFindIt")}>
              <p className="muted">{t("music.catalogueGrowsTracks")}</p>
              <Button kind="btn ghost" href="/scrobble">
                {t("music.scrobbleTrack")}
              </Button>
            </Section>
          </aside>
        </div>
      </div>
    </>
  );
}

function SearchResultsData({ path, children }: { path: string; children: (data: SearchResults) => ReactNode }) {
  const q = useApi<SearchResults>(path);
  return <Async q={q}>{children}</Async>;
}

function SearchSidebarResults({ path }: { path: string }) {
  const { data } = useApi<SearchResults>(path);
  if (!data || noMusic(data)) return null;
  return (
    <>
      {data.tags.length > 0 && (
        <Section title={t("music.tags")}>
          <TagChips tags={data.tags} />
        </Section>
      )}
      {data.users.length > 0 && (
        <Section title={t("music.listeners")}>
          <UserList items={data.users.slice(0, 5)} avatar={40} />
        </Section>
      )}
    </>
  );
}

function SearchResultsSkeleton({ type }: { type: string }) {
  const loading = t("common.loading");
  return (
    <>
      <div role="status" aria-label={loading} className="sr-only">
        {loading}
      </div>
      <div aria-hidden="true">
        {(type === "all" || type === "artists") && (
          <Section title={t("music.artists")}>
            <GridSkeleton flush count={8} />
          </Section>
        )}
        {(type === "all" || type === "albums") && (
          <Section title={t("music.albums")}>
            <GridSkeleton flush count={8} />
          </Section>
        )}
        {(type === "all" || type === "tracks") && (
          <Section title={t("music.tracks")}>
            <ChartRowsSkeleton rows={8} ranked={false} duration counts={false} />
          </Section>
        )}
        {type === "tags" && (
          <Section title={t("music.tags")}>
            <TagChipsSkeleton count={12} />
          </Section>
        )}
        {type === "users" && (
          <Section title={t("music.listeners")}>
            <UserListSkeleton count={8} />
          </Section>
        )}
      </div>
    </>
  );
}

function PagerSimple({ page, more }: { page: number; more: boolean }) {
  const [, setPage] = useParam("page", "1");
  return (
    <>
      <Button disabled={page <= 1} onClick={() => setPage(String(page - 1))}>
        <LeftIcon /> {t("music.previous")}
      </Button>
      <Button disabled={!more} onClick={() => setPage(String(page + 1))}>
        {t("music.next")} <RightIcon />
      </Button>
    </>
  );
}
