import { Suspense, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { imageUrl, useApi } from "../../lib";
import { Planet } from "../../ui/brand";
import type { Step } from "./parts";

export type Album = { id: number; title: string; artist: string; image: string | null };
export const ALBUMS_PATH = "/charts?kind=albums&period=overall&limit=12";

const ORBIT_SIZE = { import: 10, scrobble: 3, connect: 7, done: 12 };
const systemPosition = {
  hello:
    "left-1/2 top-[26%] [transform:scale(0.46)] [@media(max-width:900px)]:top-[28%] [@media(max-width:900px)]:[transform:scale(0.48)]",
  done: "left-1/2 top-[33%] [transform:scale(0.72)] [@media(max-width:900px)]:top-[30%] [@media(max-width:900px)]:[transform:scale(0.56)]",
  middle:
    "left-3/4 top-1/2 [transform:scale(0.86)] [@media(max-width:900px)]:left-1/2 [@media(max-width:900px)]:top-[16%] [@media(max-width:900px)]:[transform:scale(0.36)]",
};
const orbitClass = "ob-orbit absolute inset-0 [transform:rotate(-22deg)] [perspective:2400px]";
const planeClass = "ob-plane absolute inset-0 [transform-style:preserve-3d] [transform:rotateX(67.8deg)]";
const satelliteClass =
  "ob-sat absolute top-[290px] left-[290px] size-[60px] [transform:rotate(var(--ob-a))_translateX(270px)_rotate(calc(-1*var(--ob-a)))_rotateX(-67.8deg)_rotate(22deg)]";
const planetClass = [
  "ob-planet absolute top-[110px] left-[110px] size-[420px] overflow-visible text-(--ob-sun)",
  "[--ring-mid:#e3b532] [--ring-dark:#cca035]",
  "[&_.planet-sphere]:origin-center [&_.planet-sphere]:[transform-box:fill-box]",
  "[&_.planet-sphere]:animate-[ob-pop_1s_var(--ob-spring)_0.1s_both]",
  "[&_.planet-ring]:[stroke-dasharray:1.02_1.02] [&_.planet-ring]:animate-[ob-draw_1.2s_var(--ob-out)_0.4s_both]",
].join(" ");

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
    <div className="ob-stars pointer-events-none absolute inset-0 animate-[ob-fade_1.6s_ease_both]" aria-hidden="true">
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
  return covers.map((a, i) => {
    const visible = shown(i);
    const animation = visible ? "animate-[ob-show_0.9s_var(--ob-spring)_both]" : "animate-[ob-hide_0.5s_ease_forwards]";
    return (
      <div
        key={a.id}
        className={`${satelliteClass}${visible ? "" : " off"}`}
        style={v({ "--ob-a": `${(i / SLOTS) * 360}deg`, filter: `brightness(${depth(i / SLOTS)})` })}
      >
        <img
          className={`block size-full object-cover ${animation}`}
          src={imageUrl(a.image as string, "small")}
          alt=""
          draggable={false}
        />
      </div>
    );
  });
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
  const position = systemPosition[step === "hello" || step === "done" ? step : "middle"];
  return (
    <div
      className={`ob-system pointer-events-none absolute size-[640px] -mt-[320px] -ml-[320px] ${position}`}
      ref={box}
      aria-hidden="true"
    >
      <div className={orbitClass}>
        <div className={planeClass}>
          {step === "done" && (
            <div className="ob-burst">
              {[0, 0.22, 0.44].map((delay) => (
                <i
                  key={delay}
                  className="absolute top-[30px] left-[30px] box-border size-[580px] animate-[ob-burst_2s_var(--ob-out)_both] rounded-full border-[3px] border-solid border-(--ob-sun) opacity-0"
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <svg className={planetClass} viewBox="-6 -6 52 52" aria-hidden="true">
        <Planet />
      </svg>
      {step !== "hello" && step !== "origin" && (
        <div className={orbitClass}>
          <div className={planeClass}>
            <Suspense fallback={null}>
              <Satellites count={ORBIT_SIZE[step]} />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}
