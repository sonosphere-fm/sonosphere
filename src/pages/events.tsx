import { lazy, useEffect, useState, type FormEvent } from "react";
import { Suspense } from "../suspense";
import { useSearchParams } from "react-router-dom";
import type { EventList as Events, EventMap as MapData } from "../../shared/events";
import { ListIcon, MapIcon, PlusIcon } from "../icons";
import { t, tx } from "../i18n";
import { Button, Input } from "../kit";
import { qs, TITLES, useApi, useAuth, useParam, useTitle } from "../lib";
import { logger } from "../../shared/log";
import { Async, Empty, Pager, inlineFormClass, toolbarClass, pageTitleClass } from "../ui/base";
import { subTabsClass } from "../ui/tab-classes";
import { CountryLabel } from "../ui/country-label";
import { EventCalendar } from "../ui/event-calendar";
import { EventList, EventListSkeleton } from "../ui/events";

const CountryInput = lazy(() => import("../ui/country").then((m) => ({ default: m.CountryInput })));
const PlaceInput = lazy(() => import("../ui/country").then((m) => ({ default: m.PlaceInput })));

const EventMap = lazy(() => import("../ui/event-map"));

type NearPlace = { country: string; city: string };
const log = logger("events");
const NEAR_KEY = "spin.events.near";

function storedPlace(): NearPlace | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(NEAR_KEY) || "null");
    if (v && typeof v === "object" && "country" in v && typeof v.country === "string" && v.country)
      return { country: v.country, city: "city" in v && typeof v.city === "string" ? v.city : "" };
  } catch (e) {
    log.debug("could not read saved event location", { error: e });
  }
  return null;
}

function NearNote({
  near,
  picked,
  onPick,
}: {
  near: Events["near"];
  picked: NearPlace | null;
  onPick: (p: NearPlace | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  let line: React.ReactNode = t("events.nearUnknown");
  if (near) {
    const place = (
      <>
        {near.city && `${near.city}, `}
        <CountryLabel country={near.country} />
      </>
    );
    const message = near.manual
      ? near.wide
        ? "events.nearPickedWide"
        : "events.nearPicked"
      : near.wide
        ? "events.nearWide"
        : "events.near";
    line = tx(message, { place });
  }
  const toggle = () => {
    if (!editing) {
      setCountry(picked?.country ?? "");
      setCity(picked?.city ?? "");
    }
    setEditing(!editing);
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!country.trim()) return;
    onPick({ country: country.trim(), city: city.trim() });
    setEditing(false);
  };
  return (
    <div className="near-note">
      <p className="muted small">
        {line}{" "}
        <Button kind="link small" onClick={toggle}>
          {t(near ? "events.changePlace" : "events.choosePlace")}
        </Button>
        {picked && (
          <>
            {" · "}
            <Button
              kind="link small"
              onClick={() => {
                setEditing(false);
                onPick(null);
              }}
            >
              {t("events.useConnection")}
            </Button>
          </>
        )}
      </p>
      {editing && (
        <form className="form card near-form" onSubmit={save}>
          <div className="row">
            <label className="grow">
              {t("events.cityOptional")}
              <PlaceInput
                field="city"
                label={t("events.cityOptional")}
                value={city}
                onChange={setCity}
                onPick={(p) => {
                  if (p.country) setCountry(p.country);
                }}
                maxLength={80}
              />
            </label>
            <label className="grow">
              {t("events.country")}
              <CountryInput eventCounts value={country} onChange={setCountry} />
            </label>
          </div>
          <div>
            <Button kind="btn small" disabled={!country.trim()}>
              {t("events.showEventsThere")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function EventsPage() {
  const [sp, setSp] = useSearchParams();
  const { me } = useAuth();
  const [when, setWhen] = useParam("when", "upcoming");
  const [view, setView] = useParam("view", "list");
  const onMap = view === "map";
  const [mine, setMine] = useParam("mine");
  const [term, setTerm] = useParam("q");
  const [text, setText] = useState(term);
  useEffect(() => setText(term), [term]);
  const [saved, setSaved] = useState(storedPlace);
  // a place in the link wins, then one picked before on this device, then the connection's
  const picked = sp.get("country") ? { country: sp.get("country")!, city: sp.get("city") || "" } : saved;
  const at = when === "near" ? picked : null;
  const path = `/events${onMap ? "/map" : ""}${qs({ when: when === "upcoming" ? undefined : when, mine, q: term, page: onMap ? undefined : sp.get("page"), country: at?.country, city: at?.city || undefined })}`;
  const pickPlace = (p: NearPlace | null) => {
    try {
      if (p) localStorage.setItem(NEAR_KEY, JSON.stringify(p));
      else localStorage.removeItem(NEAR_KEY);
    } catch (e) {
      log.debug("could not save event location", { error: e });
    }
    setSaved(p);
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.delete("country");
        n.delete("city");
        n.delete("page");
        return n;
      },
      { preventScrollReset: true }
    );
  };
  useTitle(TITLES.events);

  const filter = (e: FormEvent) => {
    e.preventDefault();
    setTerm(text.trim());
  };

  return (
    <div className="wrap page">
      <div className={toolbarClass}>
        <h1 className={`${pageTitleClass} mb-0`}>{t("events.title")}</h1>
        <div className="flex flex-wrap gap-2">
          <Button kind="btn ghost" onClick={() => setView(onMap ? "list" : "map")}>
            {onMap ? <ListIcon /> : <MapIcon />} {onMap ? t("events.list") : t("events.map")}
          </Button>
          <Button kind="btn" href="/events/add">
            <PlusIcon /> {t("events.addEvent")}
          </Button>
        </div>
      </div>
      <div className={toolbarClass}>
        <nav className={subTabsClass}>
          <Button kind={when !== "past" && when !== "near" ? "active" : ""} onClick={() => setWhen("upcoming")}>
            {t("events.upcoming")}
          </Button>
          <Button kind={when === "near" ? "active" : ""} onClick={() => setWhen("near")}>
            {t("events.nearYou")}
          </Button>
          <Button kind={when === "past" ? "active" : ""} onClick={() => setWhen("past")}>
            {t("events.past")}
          </Button>
        </nav>
        <form className={inlineFormClass} onSubmit={filter}>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("events.filterPlaceholder")}
            aria-label={t("events.filterLabel")}
          />
          <Button kind="btn ghost small">{t("events.filter")}</Button>
          {me && (
            <label className="check ms-[10px] items-center gap-[8px] leading-[24px] upto-640:ms-0">
              <Input type="checkbox" checked={!!mine} onChange={(e) => setMine(e.target.checked ? "1" : "")} />{" "}
              {t("events.artistsIListenTo")}
            </label>
          )}
        </form>
      </div>
      {me && !me.impersonating && <EventCalendar key={me.id} />}
      {onMap ? (
        <Suspense fallback={<div className="mt-4 h-[min(680px,72svh)] min-h-[380px] bg-site-panel" />}>
          <MapResults path={path} when={when} picked={picked} onPick={pickPlace} />
        </Suspense>
      ) : (
        <Suspense fallback={<EventListSkeleton count={8} />}>
          <EventResults path={path} near={when === "near"} picked={picked} onPick={pickPlace} />
        </Suspense>
      )}
    </div>
  );
}

function MapResults({
  path,
  when,
  picked,
  onPick,
}: {
  path: string;
  when: string;
  picked: NearPlace | null;
  onPick: (place: NearPlace | null) => void;
}) {
  const q = useApi<MapData>(path);
  return (
    <Async q={q}>
      {(d) => (
        <>
          {when === "near" && <NearNote near={d.near} picked={picked} onPick={onPick} />}
          {d.spots.length || d.unplaced ? (
            <EventMap spots={d.spots} past={when === "past"} />
          ) : (
            <Empty>{t("events.noEvents")}</Empty>
          )}
          {d.unplaced > 0 && <p className="muted small mt-2">{t("events.unplaced", { count: d.unplaced })}</p>}
        </>
      )}
    </Async>
  );
}

function EventResults({
  path,
  near,
  picked,
  onPick,
}: {
  path: string;
  near: boolean;
  picked: NearPlace | null;
  onPick: (place: NearPlace | null) => void;
}) {
  const q = useApi<Events>(path);
  return (
    <Async q={q}>
      {(d) => (
        <>
          {near && <NearNote near={d.near} picked={picked} onPick={onPick} />}
          <EventList items={d.items} />
          <Pager total={d.total} limit={d.limit} />
        </>
      )}
    </Async>
  );
}
