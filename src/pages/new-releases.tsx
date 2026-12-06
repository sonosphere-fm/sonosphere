import { t } from "../i18n";
import { releaseDate, TITLES, useApi, useTitle } from "../lib";
import { Async, Empty, Section, pageTitleClass } from "../ui/base";
import { Grid } from "../ui/lists";
import { HomeTabs, ImportPrompt } from "./music/shared";
import type { NewRelease, NewReleases as NewReleasesData } from "../../shared/releases";

function releaseSub(x: NewRelease) {
  const date = releaseDate(x.releaseDate);
  return <span>{x.releaseType === "ep" ? `${date} · ${t("music.releaseEp")}` : date}</span>;
}

function ReleasesBody({ d }: { d: NewReleasesData }) {
  if (!d.listened) return <ImportPrompt />;
  return (
    <>
      <Section title={t("music.releasesOutNow")}>
        {d.recent.length ? (
          <Grid items={d.recent} kind="album" sub={releaseSub} cols={4} />
        ) : (
          <Empty>{t("music.noNewReleases")}</Empty>
        )}
      </Section>
      {d.upcoming.length > 0 && (
        <Section title={t("music.releasesComingSoon")}>
          <Grid items={d.upcoming} kind="album" sub={releaseSub} cols={4} />
        </Section>
      )}
    </>
  );
}

export function NewReleases() {
  const q = useApi<NewReleasesData>("/recommended/releases");
  useTitle(TITLES.recommended);
  return (
    <>
      <HomeTabs at="releases" />
      <div className="wrap page home-page pt-0 pb-[48px] [@media(max-width:600px)]:pt-[18px]">
        <h1 className={`${pageTitleClass} mt-[28px] mb-[18px]`}>{t("music.newReleases")}</h1>
        <Async q={q}>{(d) => <ReleasesBody d={d} />}</Async>
      </div>
    </>
  );
}
