import { t } from "../i18n";

export function FeedLinks({ name, hidden, locked }: { name: string; hidden: boolean; locked: boolean }) {
  const kinds = [
    "journal",
    ...(!hidden ? ["recent"] : []),
    ...(!locked ? ["artists", "albums", "tracks"] : []),
  ] as const;
  const labels = {
    journal: "features.journal",
    recent: "features.recent",
    artists: "features.artists",
    albums: "features.albums",
    tracks: "features.tracks",
  } as const;
  return (
    <nav
      className="feed-links mt-12 flex flex-wrap gap-[4px_16px] text-[14px] text-site-muted"
      aria-label={t("features.feeds")}
    >
      <span>{t("features.feeds")}</span>
      {kinds.map((kind) => (
        <a
          className="text-site-ink-2"
          key={kind}
          href={`/api/feeds/${encodeURIComponent(name)}/${kind}`}
          type="application/rss+xml"
        >
          {t(labels[kind as keyof typeof labels])}
        </a>
      ))}
    </nav>
  );
}
