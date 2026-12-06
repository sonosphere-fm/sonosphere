import { Suspense, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { imageUrl, useApi } from "../../lib";
import { Planet } from "../../ui/brand";
import type { Step } from "./parts";

export type Album = { id: number; title: string; artist: string; image: string | null };
export const ALBUMS_PATH = "/charts?kind=albums&period=overall&limit=12";

const ORBIT_SIZE = { import: 10, scrobble: 3, connect: 7, done: 12 };

function seeded(n: number) {
  let s = n;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const rand = seeded(42);
const STARS = Array.from({ length: 70 }, () => ({
  left: `${rand() * 100}%`,
  top: `${rand() * 100}%`,
  size: rand() > 0.85 ? 3 : 2,
  opacity: 0.15 + rand() * 0.5,
}));

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

export function Sky() {
  return (
    <div className="ob-stars pointer-events-none absolute inset-0" aria-hidden="true">
      {STARS.map((s, i) => (
        <i
          key={i}
          className="absolute bg-white"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, opacity: s.opacity }}
        />
      ))}
    </div>
  );
}

const SLOTS = 12;

function depth(turn: number) {
  const stops = [0.85, 1, 0.85, 0.55, 0.85];
  const at = turn * 4;
  const i = Math.floor(at);
  return stops[i] + (stops[Math.min(i + 1, 4)] - stops[i]) * (at - i);
}

function Satellites({ count }: { count: number }) {
  const { data } = useApi<{ items: Album[] }>(ALBUMS_PATH);
  const covers = (data?.items ?? []).filter((a) => a.image).slice(0, SLOTS);
  const shown = (i: number) => i === 0 || Math.floor((i * count) / SLOTS) > Math.floor(((i - 1) * count) / SLOTS);
  return covers.map((a, i) => (
    <div
      key={a.id}
      className={shown(i) ? "ob-sat" : "ob-sat off"}
      style={v({ "--ob-a": `${(i / SLOTS) * 360}deg`, filter: `brightness(${depth(i / SLOTS)})` })}
    >
      <img
        className="block size-full object-cover"
        src={imageUrl(a.image as string, "small")}
        alt=""
        draggable={false}
      />
    </div>
  ));
}

function place(el: HTMLElement): Keyframe {
  const css = getComputedStyle(el);
  return { left: css.left, top: css.top, transform: css.transform };
}

export function System({ step }: { step: Step }) {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<Keyframe>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const now = place(el);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (last.current && !still)
      el.animate([last.current, now], { duration: 1200, easing: "cubic-bezier(0.65, 0, 0.25, 1)" });
    last.current = now;
  }, [step]);
  useEffect(() => {
    const el = box.current;
    if (!el?.parentElement) return;
    const watch = new ResizeObserver(() => {
      if (!el.getAnimations().length) last.current = place(el);
    });
    watch.observe(el.parentElement);
    return () => watch.disconnect();
  }, []);
  return (
    <div
      className="ob-system pointer-events-none absolute size-[640px] -mt-[320px] -ml-[320px]"
      ref={box}
      aria-hidden="true"
    >
      <div className="ob-orbit">
        <div className="ob-plane">
          {step === "done" && (
            <div className="ob-burst">
              <i />
              <i />
              <i />
            </div>
          )}
        </div>
      </div>
      <svg
        className="ob-planet absolute top-[110px] left-[110px] size-[420px] overflow-visible text-(--ob-sun)"
        viewBox="-6 -6 52 52"
        aria-hidden="true"
      >
        <Planet />
      </svg>
      {step !== "hello" && step !== "origin" && (
        <div className="ob-orbit">
          <div className="ob-plane">
            <Suspense fallback={null}>
              <Satellites count={ORBIT_SIZE[step]} />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}
