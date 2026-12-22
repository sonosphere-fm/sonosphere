import { memo, useMemo } from "react";
import { Suspense } from "../../suspense";
import { Link } from "react-router-dom";
import { clock, artistUrl, date, num, qs, trackUrl, useApi, userUrl } from "../../lib";
import { locale, t, tx } from "../../i18n";
import { Button } from "../../kit";
import { Art, Empty, Section, Stat, boxedStatsClass } from "../../ui/base";
import { BarChart } from "../../ui/charts";
import { Username } from "../../ui/username";
import {
  type DayCount,
  type ListeningStats,
  type Milestones,
  type RecentTrack,
  streaks,
} from "../../../shared/listening";

function makeCalendar(language: string) {
  const weekday = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(language, { month: "short", timeZone: "UTC" });
  return {
    longDate: new Intl.DateTimeFormat(language, { day: "numeric", month: "long", timeZone: "UTC" }),
    weekdays: Array.from({ length: 7 }, (_, i) => weekday.format(Date.UTC(2024, 0, 1 + i))),
    months: Array.from({ length: 12 }, (_, i) => month.format(Date.UTC(2024, i, 1))),
  };
}

const calendars = new Map<string, ReturnType<typeof makeCalendar>>();
function calendar(language: string) {
  const cached = calendars.get(language);
  if (cached) return cached;
  const next = makeCalendar(language);
  calendars.set(language, next);
  return next;
}

const weekday = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;

const pixelClass = "pixel block aspect-square rounded-[2px]";
const pixelShades = [
  "bg-[var(--fill)]",
  "bg-[color-mix(in_oklab,var(--accent)_35%,var(--fill))]",
  "bg-[color-mix(in_oklab,var(--accent)_60%,var(--fill))]",
  "bg-[color-mix(in_oklab,var(--accent)_80%,var(--fill))]",
  "bg-[var(--accent)]",
];

// Thresholds split the year's listening days into four equal-sized shades.
function levels(days: DayCount[]) {
  const counts = days.map((d) => d.count).sort((a, b) => a - b);
  const at = (q: number) => counts[Math.floor((counts.length - 1) * q)] ?? 0;
  const cuts = [at(0.25), at(0.5), at(0.75)];
  return (count: number) => (count ? 1 + cuts.filter((c) => count > c).length : 0);
}

const PixelGrid = memo(function PixelGrid({
  name,
  year,
  today,
  days,
  language,
}: {
  name: string;
  year: number;
  today: string;
  days: DayCount[];
  language: string;
}) {
  const { longDate, months, weekdays } = calendar(language);
  const grid = useMemo(() => {
    const counts = new Map(days.map((d) => [d.date, d.count]));
    const level = levels(days);
    const jan1 = Date.UTC(year, 0, 1);
    const lead = (new Date(jan1).getUTCDay() + 6) % 7;
    const total = Math.round((Date.UTC(year + 1, 0, 1) - jan1) / 86400000);
    const library = `${userUrl(name)}/library`;
    const cells = Array.from({ length: total }, (_, i) => {
      const day = new Date(jan1 + i * 86400000);
      const date = day.toISOString().slice(0, 10);
      const count = counts.get(date) ?? 0;
      const place = { gridRow: 2 + ((lead + i) % 7), gridColumn: 2 + Math.floor((lead + i) / 7) };
      if (date > today) return <span key={date} className={`${pixelClass} future bg-transparent`} style={place} />;
      const tip = count
        ? t("user.pixelTip", { date: longDate.format(day), count })
        : t("user.pixelTipNone", { date: longDate.format(day) });
      if (!count) return <span key={date} className={`${pixelClass} ${pixelShades[0]}`} style={place} title={tip} />;
      const shade = level(count);
      return (
        <Link
          key={date}
          className={`${pixelClass} ${pixelShades[shade]} [&:hover]:brightness-[1.15]`}
          data-level={shade}
          style={place}
          title={tip}
          aria-label={tip}
          to={`${library}?from=${date}&to=${date}`}
        />
      );
    });
    return { jan1, lead, weeks: Math.ceil((lead + total) / 7), cells };
  }, [name, year, today, days, longDate]);
  return (
    <div className="overflow-x-auto">
      <div
        className="pixels grid min-w-[640px] gap-[3px] text-[12px] text-site-muted"
        style={{ gridTemplateColumns: `2.25rem repeat(${grid.weeks}, minmax(0, 1fr))` }}
      >
        {months.map((m, i) => (
          <span
            key={m}
            className="pixels-month row-[1] whitespace-nowrap"
            style={{ gridColumn: 2 + Math.floor((grid.lead + (Date.UTC(year, i, 1) - grid.jan1) / 86400000) / 7) }}
          >
            {m}
          </span>
        ))}
        {weekdays.map((d, i) => (
          <span key={d} className="pixels-day col-[1] [line-height:1] self-center" style={{ gridRow: 2 + i }}>
            {i % 2 ? "" : d}
          </span>
        ))}
        {grid.cells}
      </div>
      <div className="muted small mt-[8px] flex items-center justify-end gap-[3px]">
        {t("user.less")}
        {pixelShades.map((shade, l) => (
          <span
            key={shade}
            className={`${pixelClass} ${shade} w-[12px] first-of-type:ms-[4px] last-of-type:me-[4px]`}
            data-level={l || undefined}
          />
        ))}
        {t("user.more")}
      </div>
    </div>
  );
});

function MilestoneList({ name }: { name: string }) {
  const { data } = useApi<Milestones>(`/user/milestones${qs({ name })}`);
  if (!data) return null;
  const trackLink = (track: RecentTrack) => <Link to={trackUrl(track.artist, track.title)}>{track.title}</Link>;
  return (
    <>
      {data.items.length > 0 && (
        <Section title={t("user.milestones")}>
          <ul className="feed m-0 list-none p-0 [&_.art]:w-[44px] [&_.art]:flex-none">
            {data.items.map(({ n, track }) => (
              <li key={n} className="flex items-center gap-3 border-b border-site-line py-2.5">
                <Art image={track.image} />
                <div className="grow [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
                  <span className="strong">
                    {n === 1 ? t("user.firstScrobble") : t("user.scrobbleNumber", { n: num(n) })}
                  </span>
                  <span className="muted">
                    {tx("music.trackByArtist", {
                      track: trackLink(track),
                      artist: <Link to={artistUrl(track.artist)}>{track.artist}</Link>,
                    })}
                  </span>
                </div>
                <span className="muted small">{date(track.playedAt)}</span>
              </li>
            ))}
          </ul>
          {data.next && (
            <p className="muted small">
              {t("user.nextMilestone", { n: num(data.next), left: num(data.next - data.total) })}
            </p>
          )}
        </Section>
      )}
      {data.firsts.length > 0 && (
        <Section title={t("user.firstPlays")}>
          <ul className="feed m-0 list-none p-0 [&_.art]:w-[44px] [&_.art]:flex-none">
            {data.firsts.map(({ plays, track }) => (
              <li key={track.id} className="flex items-center gap-3 border-b border-site-line py-2.5">
                <Art image={track.image} />
                <div className="grow [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
                  <Link className="strong" to={artistUrl(track.artist)}>
                    {track.artist}
                  </Link>
                  <span className="muted">
                    {tx("user.startedWith", { track: trackLink(track) })} · {t("music.chartPlays", { count: plays })}
                  </span>
                </div>
                <span className="muted small">{date(track.playedAt)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

export function StatsBody({ s, name }: { s: ListeningStats; name: string }) {
  const language = locale();
  const plays = s.days.reduce((sum, d) => sum + d.count, 0);
  const title = (
    <h2 className="report-title mb-[16px] text-[26px] [.profile-theme[data-profile-accent=custom]_&]:text-(color:--profile-text)">
      {tx("user.statsTitle", { name: <Username name={name} /> })} <span className="muted">· {s.year}</span>
    </h2>
  );
  if (!plays) {
    return (
      <>
        {title}
        <Empty>{t("user.noScrobblesIn", { year: s.year })}</Empty>
      </>
    );
  }
  const yearStreak = streaks(s.days.map((d) => d.date)).longest;
  const busiest = s.days.reduce((a, b) => (b.count > a.count ? b : a));
  const { weekdays, longDate } = calendar(language);
  const formatDate = (day: string) => longDate.format(new Date(`${day}T00:00:00Z`));
  const byWeekday = weekdays.map((label) => ({ label, value: 0 }));
  for (const d of s.days) byWeekday[weekday(d.date)].value += d.count;
  const favourite = byWeekday.reduce((a, b) => (b.value > a.value ? b : a));
  const card = `/api/user/year-card${qs({ name, year: s.year, ...clock() })}`;
  return (
    <div className="report">
      <div className="flex flex-wrap items-baseline justify-between gap-[12px]">
        {title}
        <Button kind="btn ghost small" href={card} download>
          {t("user.yearCard")}
        </Button>
      </div>
      <Section title={t("user.scrobblesByDay")}>
        <PixelGrid name={name} year={s.year} today={s.today} days={s.days} language={language} />
      </Section>
      <div
        className={`${boxedStatsClass} [.profile-theme[data-profile-accent=custom]_&]:[background:var(--profile-surface)]`}
      >
        <Stat
          label={t("user.daysListened")}
          value={num(s.days.length)}
          hint={t("user.scrobblesPerDay", { count: Math.round(plays / s.days.length) })}
        />
        <Stat label={t("user.busiestDay")} value={num(busiest.count)} hint={formatDate(busiest.date)} />
        <Stat
          label={t("user.longestStreakIn", { year: s.year })}
          value={t("user.dayCount", { count: yearStreak.days })}
          hint={yearStreak.end ? t("user.streakEnded", { date: formatDate(yearStreak.end) }) : undefined}
        />
        <Stat
          label={t("user.longestStreakEver")}
          value={t("user.dayCount", { count: s.longestStreak.days })}
          hint={s.currentStreak ? t("user.streakRunning", { count: s.currentStreak }) : t("user.noStreak")}
        />
        <Stat
          label={t("user.top10Artists")}
          value={s.topShare.toLocaleString(language, { style: "percent", maximumFractionDigits: 0 })}
          hint={t("user.ofYearScrobbles", { year: s.year })}
        />
      </div>
      <Section title={t("user.scrobblesByWeekday")}>
        <BarChart data={byWeekday} height={140} />
        <p className="muted small">
          {t("user.favouriteWeekday", { day: favourite.label })} ·{" "}
          {t("user.listeningDaysAllTime", { count: s.activeDays })}
        </p>
      </Section>
      <Suspense fallback={null}>
        <MilestoneList name={name} />
      </Suspense>
    </div>
  );
}
