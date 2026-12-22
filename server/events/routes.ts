import { SITE_URL } from "../mail";
import { calendar } from "./calendar";
import * as feeds from "./calendar-repo";
import { requireItem } from "../catalog/service";
import { confirmed, need, owner, poster } from "../guards";
import { bad, fail, missing, oneOf, paging, Router, throttle, type Ctx } from "../http";
import { requireVisibleUser } from "../users/service";
import { clean, norm, now } from "../util";
import * as repo from "./repo";
import { whereFrom, type Place } from "./where";
import { countryName } from "../../shared/countries";
import { addEvent, editEvent, eventPage } from "./service";
import {
  EVENTS_AT_SPOT,
  type AttendResult,
  type EventCreated,
  type EventList,
  type EventMap,
  type EventOk,
  type EventPage,
  type EventPlaces,
  type UserEvents,
} from "../../shared/events";

export const router = new Router();

const MAX_ID = 2_147_483_647;
const ANSWERS = ["going", "interested"] as const;

router.get<UserEvents>("/api/user/events", async (c) => {
  const u = await requireVisibleUser(c.q.get("name"), c.user);
  return { items: await repo.listEvents({ attendee: u.id }, c.user?.id, "desc", 100) };
});

/** A place picked by hand wins over the connection's, which can be missing or wrong. */
function chosenPlace(q: URLSearchParams): Place | null {
  const country = countryName(clean(q.get("country"), 80));
  if (!country) return null;
  return { lat: null, lon: null, city: clean(q.get("city"), 80), country };
}

/** Within 150 km, else 400 km (or the same city, for a place picked by hand), else anywhere in the same country. */
async function nearFilter(f: repo.Filter, at: Place | null, manual: boolean) {
  if (!at) return { filter: { ...f, id: -1 }, near: null, total: 0 };
  const tries: repo.Filter[] = [];
  if (at.lat !== null && at.lon !== null) {
    tries.push({ ...f, near: { lat: at.lat, lon: at.lon, km: 150 } });
    tries.push({ ...f, near: { lat: at.lat, lon: at.lon, km: 400 } });
  } else if (at.city) {
    tries.push({ ...f, country: at.country, city: at.city });
  }
  tries.push({ ...f, country: at.country });
  const counts = await repo.countEventsMany(tries);
  const found = counts.findIndex((count) => count > 0);
  const pick = found === -1 ? tries.length - 1 : found;
  return {
    filter: tries[pick]!,
    near: { city: at.city, country: at.country, wide: pick > 0, manual },
    total: counts[pick]!,
  };
}

async function eventFilter(c: Ctx): Promise<{ filter: repo.Filter; near?: EventList["near"]; total?: number }> {
  const when = c.q.get("when");
  // upcoming lists keep an event for six hours after it starts
  const filter: repo.Filter = when === "past" ? { before: now() } : { from: now() - 6 * 3600 };
  filter.text = norm(c.q.get("q") || "");
  if (c.q.get("mine") && c.user) filter.fanOf = c.user.id;
  if (when !== "near") return { filter };
  const picked = chosenPlace(c.q);
  return nearFilter(filter, picked ?? whereFrom(c.req.headers), !!picked);
}

router.get<EventList>("/api/events", async (c) => {
  const pg = paging(c.q, 30);
  const { filter, near, total: knownTotal } = await eventFilter(c);
  const [items, total] = await Promise.all([
    repo.listEvents(filter, c.user?.id, c.q.get("when") === "past" ? "desc" : "asc", pg.limit, pg.offset),
    knownTotal ?? repo.countEvents(filter),
  ]);
  return { items, total, near, ...pg };
});

router.get<EventMap>("/api/events/map", async (c) => {
  const { filter, near } = await eventFilter(c);
  return { ...(await repo.eventSpots(filter)), near };
});

router.get<UserEvents>("/api/events/at", async (c) => {
  const ids = (c.q.get("ids") ?? "").split(",").map(Number);
  if (ids.length > EVENTS_AT_SPOT || !ids.every((id) => Number.isInteger(id) && id > 0 && id <= MAX_ID))
    return bad("eventNotFound");
  return {
    items: await repo.listEvents({ ids }, c.user?.id, c.q.get("when") === "past" ? "desc" : "asc", EVENTS_AT_SPOT),
  };
});

router.get<EventPlaces>("/api/events/places", async (c) => {
  const field = oneOf(c.q.get("field"), ["venue", "city", "country"] as const) ?? fail(400, "unknownField");
  return { items: await repo.places(field, norm(c.q.get("q") || "").slice(0, 80)) };
});

router.get<EventPage>("/api/event/:id", (c) => eventPage(Number(c.params[0]), c.user));

router.post<EventCreated>("/api/events", async (c) => {
  const u = confirmed(poster(c));
  await throttle(`event:${u.id}`, 10, 86_400, "tooManyEventsToday");
  return { id: await addEvent(c.body, u) };
});

router.patch<EventOk>("/api/event/:id", async (c) => {
  const u = confirmed(poster(c));
  const updated = await editEvent(Number(c.params[0]), c.body, u);
  if (!updated) fail(403, "onlyCreatorEditEvent");
  return { ok: true };
});

router.delete<EventOk>("/api/event/:id", async (c) => {
  const deleted = await repo.deleteOwnEvent(Number(c.params[0]), need(c).id);
  if (!deleted) fail(403, "onlyCreatorDeleteEvent");
  return { ok: true };
});

router.post<AttendResult>("/api/event/:id/attend", async (c) => {
  const u = confirmed(poster(c));
  const answer = c.body.status;
  const status = answer === null ? null : (oneOf(answer, ANSWERS) ?? bad("invalidAttendanceStatus"));
  const e = (await requireItem("event", c.params[0], ["event"])).row;
  await repo.setAttendance(e.id, u.id, status);
  return { status };
});

const site = new URL(SITE_URL);

function calendarResponse(data: Parameters<typeof calendar>[0], filename: string): Response {
  return new Response(calendar(data, site), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

router.get(
  "/api/event/:id/calendar\\.ics",
  async (c) => {
    const id = Number(c.params[0]);
    if (!Number.isInteger(id) || id < 1 || id > MAX_ID) return missing("eventNotFound");
    const event = await feeds.calendarEvent(id);
    if (!event) return missing("eventNotFound");
    return calendarResponse([event], `event-${id}.ics`);
  },
  { sessionless: true }
);

router.get("/api/me/event-calendar", async (c) => ({ active: await feeds.hasCalendarFeed(owner(c).id) }));

router.post("/api/me/event-calendar", async (c) => {
  const token = await feeds.createCalendarFeed(owner(c).id);
  const url = new URL("/api/calendar/attending.ics", site);
  url.searchParams.set("token", token);
  return { url: url.href };
});

router.delete("/api/me/event-calendar", async (c) => {
  await feeds.revokeCalendarFeed(owner(c).id);
  return { ok: true };
});

router.get(
  "/api/calendar/attending\\.ics",
  async (c) => {
    const token = c.q.get("token");
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return missing("notFound");
    const events = await feeds.attendingCalendar(token);
    if (!events) return missing("notFound");
    return calendarResponse(events, "sonosphere-attending.ics");
  },
  { sessionless: true }
);
