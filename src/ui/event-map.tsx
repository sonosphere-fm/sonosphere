import { useEffect, useMemo, useRef, useState } from "react";
import { LngLatBounds, Map as MapLibre, Marker, setWorkerUrl, type PaddingOptions } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs" with { type: "file" };
import Supercluster from "supercluster";
import { EVENTS_AT_SPOT, type EventSpot, type UserEvents } from "../../shared/events";
import { logger } from "../../shared/log";
import { CloseIcon, MinusIcon, PlusIcon } from "../icons";
import { locale, t } from "../i18n";
import { qs, useApi } from "../lib";
import { Suspense } from "../suspense";
import { Async, Empty } from "./base";
import { eventMapStyle } from "./event-map-style";
import { EventList, EventListSkeleton } from "./events";
import { useDark } from "./use-dark";

const log = logger("event-map");
setWorkerUrl(new URL(workerUrl, location.href).href);

const frameClass =
  "relative mt-4 h-[min(680px,72svh)] min-h-[380px] overflow-hidden border border-site-line bg-site-bg " +
  "[&_.maplibregl-canvas]:absolute [&_.maplibregl-canvas]:top-0 [&_.maplibregl-canvas]:left-0 " +
  "[&_.maplibregl-canvas:focus-visible]:outline-2 [&_.maplibregl-canvas:focus-visible]:-outline-offset-2 " +
  "[&_.maplibregl-canvas:focus-visible]:outline-site-link " +
  "[&_.maplibregl-canvas-container]:size-full [&_.maplibregl-canvas-container]:cursor-grab " +
  "[&_.maplibregl-canvas-container]:touch-none [&_.maplibregl-canvas-container]:select-none " +
  "[&_.maplibregl-canvas-container:active]:cursor-grabbing";
const markerClass = "absolute top-0 left-0 hover:z-1 has-aria-pressed:z-1 has-focus-visible:z-2";
const markerButtonClass =
  "grid place-items-center cursor-pointer rounded-none border border-[#17150f] bg-site-sun p-0 " +
  "font-site font-bold leading-none tabular-nums text-site-on-sun hover:bg-site-ink hover:text-site-bg " +
  "aria-pressed:bg-site-ink aria-pressed:text-site-bg " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-ink";
const controlClass =
  "grid size-9 place-items-center cursor-pointer rounded-none border-0 bg-site-card p-0 text-site-ink hover:bg-site-panel";

type SpotProps = { spot: EventSpot; count: number };
type ClusterProps = { count: number };

const sizeFor = (count: number) => {
  if (count < 10) return 26;
  if (count < 100) return 34;
  return 42;
};

const spotKey = (spot: EventSpot) => `${spot.lat},${spot.lon}`;

const markerLabel = (count: number, city?: string) =>
  city ? t("events.eventsIn", { count, place: city }) : t("events.eventCount", { count });

function panelPadding(map: MapLibre): PaddingOptions {
  const { clientWidth, clientHeight } = map.getContainer();
  const none = { top: 0, bottom: 0, left: 0, right: 0 };
  if (clientWidth < 700) return { ...none, bottom: clientHeight * 0.55 };
  return document.documentElement.dir === "rtl" ? { ...none, left: 360 } : { ...none, right: 360 };
}

export default function EventMap({ spots, past }: { spots: EventSpot[]; past: boolean }) {
  const dark = useDark();
  const frame = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<EventSpot | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closePanel = () => {
    setSelected(null);
    opener.current?.focus();
  };

  useEffect(() => {
    let created: MapLibre;
    try {
      created = new MapLibre({
        container: frame.current!,
        style: eventMapStyle(dark, locale()),
        center: [10, 30],
        zoom: 1,
        maxZoom: 17,
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
        locale: { "Map.Title": t("events.map") },
      });
    } catch (error) {
      log.warn("could not start the event map", { error });
      setFailed(true);
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.keyboard.disableRotation();
    created.on("error", ({ error }) => log.debug("event map request failed", { error }));
    setMap(created);
    return () => created.remove();
  }, []);

  useEffect(() => {
    map?.setStyle(eventMapStyle(dark, locale()));
  }, [map, dark]);

  const index = useMemo(() => {
    const clusters = new Supercluster<SpotProps, ClusterProps>({
      radius: 46,
      maxZoom: 14,
      map: ({ count }) => ({ count }),
      reduce: (total, { count }) => {
        total.count += count;
      },
    });
    return clusters.load(
      spots.map((spot) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [spot.lon, spot.lat] },
        properties: { spot, count: spot.ids.length },
      }))
    );
  }, [spots]);

  useEffect(() => {
    setSelected(null);
    if (!map || !spots.length) return;
    const bounds = new LngLatBounds();
    for (const { lon, lat } of spots) bounds.extend([lon, lat]);
    map.fitBounds(bounds, { padding: 48, maxZoom: 11, animate: false });
  }, [map, spots]);

  const selectedKey = selected && spotKey(selected);
  const markers = useRef(new Map<string, { marker: Marker; button: HTMLButtonElement; spot?: EventSpot }>());
  useEffect(() => {
    if (!map) return;
    const shown = markers.current;
    const draw = () => {
      const bounds = map.getBounds();
      const found = index.getClusters(
        [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
        Math.floor(map.getZoom())
      );
      const wanted = new Set<string>();
      for (const { geometry, properties } of found) {
        const [lon, lat] = geometry.coordinates as [number, number];
        const spot = "spot" in properties ? properties.spot : undefined;
        const key = spot ? spotKey(spot) : `cluster ${lon},${lat},${properties.count}`;
        wanted.add(key);
        if (shown.has(key)) continue;
        // the site drops the transform of a pressed button, which is what holds a marker in place
        const holder = document.createElement("div");
        holder.className = markerClass;
        holder.role = "presentation";
        const button = document.createElement("button");
        holder.append(button);
        const size = sizeFor(properties.count);
        button.type = "button";
        button.className = markerButtonClass;
        button.style.width = button.style.height = `${size}px`;
        button.style.fontSize = size > 26 ? "14px" : "13px";
        button.textContent = properties.count.toLocaleString(locale());
        button.title = markerLabel(properties.count, spot?.city);
        button.setAttribute("aria-label", button.title);
        button.onclick = () => {
          if (spot) {
            opener.current = button;
            setSelected(spot);
            map.easeTo({ center: [lon, lat], padding: panelPadding(map) });
          } else if ("cluster_id" in properties) {
            map.easeTo({ center: [lon, lat], zoom: index.getClusterExpansionZoom(properties.cluster_id) });
          }
        };
        shown.set(key, { marker: new Marker({ element: holder }).setLngLat([lon, lat]).addTo(map), button, spot });
      }
      for (const [key, { marker }] of shown)
        if (!wanted.has(key)) {
          marker.remove();
          shown.delete(key);
        }
    };
    draw();
    map.on("move", draw);
    map.on("resize", draw);
    return () => {
      map.off("move", draw);
      map.off("resize", draw);
      for (const { marker } of shown.values()) marker.remove();
      shown.clear();
    };
  }, [map, index]);

  useEffect(() => {
    if (!map) return;
    const mark = () => {
      for (const [key, { button, spot }] of markers.current)
        if (spot) button.setAttribute("aria-pressed", String(key === selectedKey));
    };
    mark();
    map.on("move", mark);
    return () => void map.off("move", mark);
  }, [map, index, selectedKey]);

  if (failed) return <Empty>{t("events.mapUnavailable")}</Empty>;
  return (
    <div className={frameClass}>
      <div ref={frame} className="absolute inset-0" />
      <div className="absolute start-3 top-3 z-3 grid gap-px border border-site-line bg-site-line">
        <button type="button" className={controlClass} aria-label={t("events.zoomIn")} onClick={() => map?.zoomIn()}>
          <PlusIcon />
        </button>
        <button type="button" className={controlClass} aria-label={t("events.zoomOut")} onClick={() => map?.zoomOut()}>
          <MinusIcon />
        </button>
      </div>
      <p
        dir="ltr"
        className="absolute start-0 bottom-0 z-3 m-0 bg-site-bg px-1.5 py-0.5 text-[11px] leading-[16px] text-site-muted [&_a]:text-site-muted"
      >
        <a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a>{" "}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
      </p>
      {selected && <SpotPanel key={selectedKey} spot={selected} past={past} onClose={closePanel} />}
    </div>
  );
}

function SpotPanel({ spot, past, onClose }: { spot: EventSpot; past: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const title = markerLabel(spot.ids.length, spot.city);
  return (
    <div
      role="region"
      aria-label={title}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className={
        "absolute inset-y-0 end-0 z-4 flex w-[360px] flex-col border-s border-site-line bg-site-bg " +
        "upto-700:inset-x-0 upto-700:top-auto upto-700:h-[55%] upto-700:w-auto upto-700:border-s-0 upto-700:border-t"
      }
    >
      <div className="flex items-center gap-2 border-b border-site-line ps-4">
        <h2 className="m-0 min-w-0 grow truncate text-[16px]">{title}</h2>
        <button
          ref={close}
          type="button"
          className="grid size-11 flex-none cursor-pointer place-items-center rounded-none border-0 bg-transparent p-0 text-site-ink hover:bg-site-panel focus-visible:-outline-offset-2"
          aria-label={t("events.closeSpot")}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="grow overflow-y-auto overscroll-contain px-4">
        <Suspense fallback={<EventListSkeleton count={Math.min(spot.ids.length, 6)} />}>
          <SpotEvents spot={spot} past={past} />
        </Suspense>
      </div>
    </div>
  );
}

function SpotEvents({ spot, past }: { spot: EventSpot; past: boolean }) {
  const ids = past ? spot.ids.slice(-EVENTS_AT_SPOT) : spot.ids.slice(0, EVENTS_AT_SPOT);
  const q = useApi<UserEvents>(`/events/at${qs({ ids: ids.join(","), when: past ? "past" : undefined })}`);
  return <Async q={q}>{(d) => <EventList items={d.items} />}</Async>;
}
