import { Link } from "react-router-dom";
import { locale, t } from "../i18n";
import { badgeClass, Empty } from "./base";
import { CountryLabel } from "./country-label";
import type { EventSummary } from "../../shared/events";
import type { EventSummary as ArtistEvent } from "../../shared/catalog";

const calMonth =
  "block font-site text-[11px] font-medium tracking-[.06em] uppercase bg-site-sun text-site-on-sun mb-1.5 py-1";
const calYear = "block font-site text-[10px] font-semibold uppercase text-site-muted mt-[3px]";

export function eventLocation({ venue, city, country }: Pick<EventSummary, "venue" | "city" | "country">) {
  if (!venue && !city && !country) return null;
  return (
    <>
      {venue}
      {venue && (city || country) && " · "}
      {city}
      {city && country && ", "}
      {country && <CountryLabel country={country} />}
    </>
  );
}

export function EventList({ items }: { items: (EventSummary | ArtistEvent)[] }) {
  if (!items.length) return <Empty>{t("events.noEvents")}</Empty>;
  return (
    <ul className="events m-0 list-none p-0">
      {items.map((e) => {
        const part = (opts: Intl.DateTimeFormatOptions) =>
          new Date(e.startsAt * 1000).toLocaleString(locale(), { ...opts, timeZone: e.timezone ?? undefined });
        const year = part({ year: "numeric" });
        return (
          <li
            key={e.id}
            className="flex items-center gap-3 border-b border-site-line py-2.5 [.side_&]:items-start [@media(max-width:600px)]:flex-wrap"
          >
            <div className="w-[50px] flex-none text-center border-none overflow-hidden bg-site-card leading-none pb-1.5">
              <span className={calMonth}>{part({ month: "short" })}</span>
              <b className="block font-site-display text-[22px] font-bold">{part({ day: "numeric" })}</b>
              {year !== new Date().toLocaleString(locale(), { year: "numeric" }) && (
                <span className={calYear}>{year}</span>
              )}
            </div>
            <div className="grow [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
              <Link className="strong" to={`/event/${e.id}`}>
                {e.title}
              </Link>
              <span className="muted">{e.artists.map((a) => a.name).join(", ")}</span>
              <span className="muted small">{eventLocation(e)}</span>
            </div>
            <div className="muted small whitespace-nowrap right">
              {e.status && (
                <span className={badgeClass}>{e.status === "going" ? t("events.going") : t("events.interested")}</span>
              )}
              <br />
              {t("events.goingSmall", { count: e.going })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
