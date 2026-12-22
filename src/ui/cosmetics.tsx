import { Suspense, useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import type { UserAppearance } from "../../shared/username-fonts";
import { pixelCollection } from "../../shared/pixel-cosmetics";
import { imageUrl, useApi } from "../lib";
import { ImageWithFallback, artFallbackClass } from "./image";
import { PixelSprite } from "./pixel-sprite";

type Equipped = NonNullable<UserAppearance["cosmetics"]>[number];

/* ------------------------------------------------------------------ */
/* Palettes                                                            */
/* ------------------------------------------------------------------ */

interface Fur {
  base: string;
  inner: string;
  /** Fox ear tips. */
  tip?: string;
}

const FUR: Record<string, Fur> = {
  black: { base: "#3d3846", inner: "#8d6478" },
  white: { base: "#fbf3e6", inner: "#f0b7c4" },
  orange: { base: "#e98b38", inner: "#f6c0a0" },
  grey: { base: "#9aa0ab", inner: "#e3b9c3" },
  calico: { base: "#fbf3e6", inner: "#f0b7c4" },
  pink: { base: "#f2a6c7", inner: "#fbd5e4" },
  brown: { base: "#8a5a3c", inner: "#d9b196" },
  golden: { base: "#dcb365", inner: "#f3dca8" },
  spotted: { base: "#f1e3c8", inner: "#f1e3c8" },
  red: { base: "#de6a40", inner: "#fff0cb", tip: "#7c3a2a" },
  arctic: { base: "#eef6ff", inner: "#cfe0f3", tip: "#8394a8" },
  silver: { base: "#b9c6d4", inner: "#f1f5f9", tip: "#6d7a8b" },
  panda: { base: "#3b3942", inner: "#8b8794" },
  polar: { base: "#fbf6ec", inner: "#d9b8b8" },
};
const HALO: Record<string, string> = {
  gold: "#f2cd5c",
  silver: "#d4dbe4",
  pink: "#f4a9c9",
};
const HORNS: Record<string, string> = {
  red: "#d8452f",
  purple: "#9b6be0",
  black: "#3d3846",
};
const PHONES: Record<string, { band: string; cup: string; pad: string }> = {
  black: { band: "#34313a", cup: "#2b2830", pad: "#5a5563" },
  white: { band: "#e9e1d3", cup: "#fbf3e6", pad: "#cfc4b2" },
  neon: { band: "#2fc8ad", cup: "#6af4db", pad: "#1d8f7c" },
};
const SOLID: Record<string, string> = {
  black: "#2b2830",
  charcoal: "#393640",
  cream: "#efe4c9",
  red: "#de6a40",
  cobalt: "#4a63c9",
  mustard: "#d6a328",
  olive: "#7e8b4d",
  oak: "#8a6a3f",
  birch: "#d8c9ae",
  velvet: "#6e3b52",
  lime: "#7ed04c",
  pink: "#f2a6c7",
  rust: "#b65a34",
  teal: "#2f8f88",
  crimson: "#a52a3a",
  gold: "#f2cd5c",
  silver: "#b9c6d4",
  plaid: "#6b4a3f",
  wildflower: "#9a7fc9",
  rose: "#d76c8a",
  daisy: "#e9be3d",
  lavender: "#b7a0dd",
};
const FLOWERS: Record<string, { petals: string[]; center: string }> = {
  wildflower: { petals: ["#a78bd6", "#f0a6c0", "#f2d05a"], center: "#f6e6a8" },
  rose: { petals: ["#d76c8a", "#e78ba4", "#c95b78"], center: "#7b3b4e" },
  daisy: { petals: ["#f5efe0", "#f0e6cf", "#fff8e6"], center: "#e8b53a" },
  lavender: { petals: ["#b8a1df", "#c9b7ea", "#a58bd4"], center: "#6d5a94" },
};
const ANTLER: Record<string, { fill: string; line: string }> = {
  oak: { fill: "#8a6a3f", line: "#5c4529" },
  birch: { fill: "#d8c9ae", line: "#8f7a58" },
  velvet: { fill: "#8a4d63", line: "#5a2d3b" },
};

/** Swatch colours for the settings picker. */
export const COSMETIC_COLORS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(FUR).map(([k, v]) => [k, v.base])),
  purple: HORNS.purple,
  neon: PHONES.neon.cup,
  ...SOLID,
  gold: HALO.gold,
  wildflower: FLOWERS.wildflower.petals[0],
  rose: FLOWERS.rose.petals[0],
  daisy: FLOWERS.daisy.center,
  lavender: FLOWERS.lavender.petals[0],
};

const LINE = {
  stroke: "#2a2130",
  strokeOpacity: 0.6,
  strokeWidth: 1.3,
  strokeLinejoin: "round",
} as const;
const MIRROR = "translate(100 0) scale(-1 1)";

/* ------------------------------------------------------------------ */
/* Accessories                                                         */
/* ------------------------------------------------------------------ */
/* The avatar is the circle (0,0)-(100,100) in this viewBox. Accessories
   are drawn for the left side only and mirrored for the right. */

interface EarShape {
  outer: string;
  inner?: string;
  tip?: string;
  /** Static outward lean in degrees. */
  tilt?: number;
}

const EAR_SHAPES: Record<string, EarShape> = {
  cat: {
    outer: "M12 26C9 10 11 -6 17 -18C19 -21.5 22.5 -20.5 25 -18C32 -10 39 -1 44 11Z",
    inner: "M18 22C16 10 17.5 -1 20.5 -9C21.5 -11 23 -10.5 24.5 -9C29 -4 33 2 36 11Z",
  },
  fox: {
    outer: "M10 26C8 6 12 -14 19 -30C21 -33.5 25 -32 27.5 -28C34 -15 41 -3 46 12Z",
    inner: "M17 22C15 8 18 -6 22 -18C23 -20.5 25 -20 26 -18C30 -10 35 -1 38 12Z",
    tip: "M4 -40H44V-6C36 -9 30 -15 24 -13C18 -15 12 -11 4 -4Z",
  },
  wolf: {
    outer: "M8 28C6 8 8 -8 12 -22L21 -15L24 -26C32 -17 40 -6 45 12Z",
    inner: "M16 22C14 10 16 -2 18 -10L23 -6L25 -14C30 -8 34 0 37 12Z",
    tilt: -4,
  },
  bunny: {
    outer: "M16 24C8 4 6 -22 14 -40C18 -49 28 -49 31 -40C37 -22 37 4 34 20Z",
    inner: "M20 16C15 0 14 -20 19 -34C21 -38 25 -38 27 -34C31 -20 31 -2 30 14Z",
    tilt: -7,
  },
  dog: {
    outer: "M34 2C24 -9 5 -7 -4 7C-14 23 -17 44 -9 55C-3 63 8 58 11 46C14 32 22 17 34 2Z",
  },
  bear: { outer: "" },
};

function Ears({ kind, color, uid }: { kind: string; color: string; uid: string }) {
  const fur = FUR[color] ?? FUR.black;
  const shape = EAR_SHAPES[kind] ?? EAR_SHAPES.cat;
  const bear = kind === "bear";
  const clip = `${uid}c`;
  const outline = bear ? <circle cx="20" cy="12" r="16" /> : <path d={shape.outer} />;
  const origin = kind === "dog" ? "origin-[30px_8px]" : kind === "bunny" ? "origin-[26px_22px]" : "origin-[28px_18px]";

  const ear = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <g transform={shape.tilt ? `rotate(${shape.tilt} 26 20)` : undefined}>
        <g className={`cos-ear cos-ear-${side} [transform-box:view-box] ${origin}`}>
          <g fill={fur.base}>{outline}</g>
          <g clipPath={`url(#${clip})`}>
            {color === "calico" && (
              <>
                <ellipse cx="22" cy="-6" rx="10" ry="14" fill="#e98b38" />
                <circle cx="38" cy="8" r="7" fill="#2b2830" />
              </>
            )}
            {color === "spotted" && kind === "dog" && <ellipse cx="-4" cy="42" rx="11" ry="17" fill="#7a4f33" />}
          </g>
          {shape.tip && <path d={shape.tip} fill={fur.tip ?? "#2b2830"} clipPath={`url(#${clip})`} />}
          {bear ? (
            <circle cx="20" cy="12" r="8" fill={fur.inner} />
          ) : (
            shape.inner && <path d={shape.inner} fill={fur.inner} />
          )}
          <g fill="none" {...LINE}>
            {outline}
          </g>
        </g>
      </g>
    </g>
  );

  return (
    <>
      <defs>
        <clipPath id={clip}>{outline}</clipPath>
      </defs>
      {ear("l")}
      {ear("r")}
    </>
  );
}

const HORN = "M21 15C11 5 6 -9 14 -25C17 -14 24 -6 37 -1C33 5 29 11 27 16Z";
const HORN_SHINE = "M16 -2C16 -9 17 -14 18 -17C20 -11 24 -7 29 -4C24 -4 19 -3 16 -2Z";

function Horns({ color, uid }: { color: string; uid: string }) {
  const fill = HORNS[color] ?? HORNS.red;
  const horn = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <circle
        className="cos-horn-glow opacity-0 transition-opacity duration-250 ease-[ease]"
        cx="27"
        cy="12"
        r="15"
        fill={`url(#${uid}g)`}
      />
      <path d={HORN} fill={fill} {...LINE} />
      <path d={HORN_SHINE} fill="#fff" fillOpacity="0.28" />
    </g>
  );
  return (
    <>
      <defs>
        <radialGradient id={`${uid}g`}>
          <stop offset="0" stopColor="#ffab55" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ff6a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {horn("l")}
      {horn("r")}
    </>
  );
}

function Halo({ color }: { color: string }) {
  const c = HALO[color] ?? HALO.gold;
  return (
    <g transform="translate(0 -7)">
      <g
        className="cos-halo origin-center [transform-box:fill-box]
        [filter:drop-shadow(0_0_0.5px_#fff)_drop-shadow(0_0_2px_var(--glow,#f2cd5c))_drop-shadow(0_0_6px_color-mix(in_srgb,var(--glow,#f2cd5c)_45%,transparent))]"
        style={{ "--glow": c } as CSSProperties}
      >
        <ellipse cx="50" cy="-7" rx="25" ry="6.5" fill="none" stroke="#2a2130" strokeOpacity="0.35" strokeWidth="6.8" />
        <ellipse cx="50" cy="-7" rx="25" ry="6.5" fill="none" stroke={c} strokeWidth="4.6" />
        <path
          d="M31 -9C36 -13 44 -14.2 50 -14.2"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function Headphones({ color }: { color: string }) {
  const t = PHONES[color] ?? PHONES.white;
  const band = "M-3 48A53 53 0 0 1 103 48";
  const cup = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <g className="cos-cup origin-center [transform-box:fill-box]">
        <rect x="1" y="37" width="8" height="30" rx="4" fill={t.pad} {...LINE} />
        <rect x="-11" y="33" width="15" height="38" rx="7" fill={t.cup} {...LINE} />
        <path d="M-6.5 42V62" stroke={t.pad} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </g>
  );
  return (
    <g
      className={
        color === "neon"
          ? "cos-phones cos-phones-neon [filter:drop-shadow(0_0_0.5px_#fff)_drop-shadow(0_0_2px_#6af4db)_drop-shadow(0_0_6px_#6af4db66)]"
          : "cos-phones"
      }
    >
      <path d={band} fill="none" stroke="#2a2130" strokeOpacity="0.5" strokeWidth="9.6" />
      <path d={band} fill="none" stroke={t.band} strokeWidth="7.4" />
      <path d="M22 5A52 52 0 0 1 78 5" fill="none" stroke={t.pad} strokeWidth="4" strokeLinecap="round" />
      {cup("l")}
      {cup("r")}
    </g>
  );
}

const CROWN = "M31 3L27 -19L41 -8L50 -23L59 -8L73 -19L69 3Q50 -2 31 3Z";

function Crown({ uid }: { uid: string }) {
  return (
    <g transform="translate(-17.5 5) scale(1.35)">
      <defs>
        <clipPath id={`${uid}c`}>
          <path d={CROWN} />
        </clipPath>
      </defs>
      <path d={CROWN} fill="#efc452" stroke="#7e6020" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M31 3L30 -3Q50 -8 70 -3L69 3Q50 -2 31 3Z" fill="#d9a92f" />
      <circle cx="50" cy="-11" r="2.6" fill="#e0475b" stroke="#7e6020" strokeWidth="0.8" />
      <circle cx="38" cy="-7.5" r="1.6" fill="#6ac1e8" />
      <circle cx="62" cy="-7.5" r="1.6" fill="#6ac1e8" />
      <g clipPath={`url(#${uid}c)`}>
        <g className="cos-glint origin-center [transform-box:fill-box]">
          <rect x="-24" y="-30" width="9" height="44" fill="#fff" fillOpacity="0.65" transform="skewX(-20)" />
        </g>
      </g>
    </g>
  );
}

function Beret({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.red;
  return (
    <g transform="rotate(-7 50 10)">
      <g className="cos-hat origin-[50%_10%] [transform-box:view-box]">
        <path d="M54 -20C54 -25 56 -28 60 -30" fill="none" stroke="#2a2130" strokeWidth="5.4" strokeLinecap="round" />
        <path d="M54 -20C54 -25 56 -28 60 -30" fill="none" stroke={c} strokeWidth="3.4" strokeLinecap="round" />
        <path
          d="M10 19C-8 13 -5 -10 24 -17C52 -24 92 -20 104 -3C111 8 100 17 88 19C66 7 32 7 10 19Z"
          fill={c}
          {...LINE}
        />
        <path
          d="M12 -3C24 -11 42 -14 56 -13"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.28"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M10 19C32 7 66 7 88 19L86 25C64 14 34 14 12 25Z" fill={c} {...LINE} />
        <path d="M10 19C32 7 66 7 88 19L86 25C64 14 34 14 12 25Z" fill="#2a2130" fillOpacity="0.25" />
      </g>
    </g>
  );
}

function Beanie({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.rust;
  return (
    <g className="cos-hat origin-[50%_10%] [transform-box:view-box]">
      <circle cx="50" cy="-25" r="9" fill={c} {...LINE} />
      <circle cx="47" cy="-28" r="3" fill="#fff" fillOpacity="0.25" />
      <path d="M11 18C9 -8 26 -21 50 -21C74 -21 91 -8 89 18Z" fill={c} {...LINE} />
      <path
        d="M30 5C30 -6 34 -14 40 -19M50 3V-19M70 5C70 -6 66 -14 60 -19"
        fill="none"
        stroke="#2a2130"
        strokeOpacity="0.2"
        strokeWidth="2"
      />
      <path d="M6 15C30 1 70 1 94 15L95 29C70 15 30 15 5 29Z" fill={c} strokeLinecap="round" {...LINE} />
      <path d="M6 15C30 1 70 1 94 15L95 29C70 15 30 15 5 29Z" fill="#fff" fillOpacity="0.12" />
      <path
        d="M16 11V22M27 7V17M38.5 5.5V15M50 5V14.5M61.5 5.5V15M73 7V17M84 11V22"
        stroke="#2a2130"
        strokeOpacity="0.25"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

function Cap({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.cream;
  return (
    <g transform="rotate(-8 50 10)">
      <g className="cos-hat origin-[50%_10%] [transform-box:view-box]">
        <path d="M9 21C6 -7 23 -22 49 -22C75 -22 92 -7 90 20C64 9 34 10 9 21Z" fill={c} {...LINE} />
        <path
          d="M49 -21C36 -13 30 -2 30 13M49 -21C64 -14 71 -3 71 12"
          fill="none"
          stroke="#2a2130"
          strokeOpacity="0.28"
          strokeWidth="1.6"
        />
        <ellipse cx="49" cy="-22" rx="5" ry="2.6" fill={c} {...LINE} />
        <path
          d="M40 13C62 6 96 5 116 15C122 19 119 25 112 25C90 20 66 22 46 27C38 28 34 17 40 13Z"
          fill={c}
          {...LINE}
        />
        <path
          d="M40 13C62 6 96 5 116 15C122 19 119 25 112 25C90 20 66 22 46 27C38 28 34 17 40 13Z"
          fill="#2a2130"
          fillOpacity="0.2"
        />
        <path
          d="M46 17C66 11 92 11 111 18"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.3"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function Flower({
  x,
  y,
  petal,
  center,
  scale = 1,
}: {
  x: number;
  y: number;
  petal: string;
  center: string;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="0"
          cy="-3.4"
          rx="2.3"
          ry="3.2"
          fill={petal}
          stroke="#2a2130"
          strokeOpacity="0.3"
          strokeWidth="0.5"
          transform={`rotate(${a})`}
        />
      ))}
      <circle cx="0" cy="0" r="1.7" fill={center} />
    </g>
  );
}

function FlowerCrown({ color }: { color: string }) {
  const pal = FLOWERS[color] ?? FLOWERS.wildflower;
  return (
    <g className="cos-flowers origin-center [transform-box:view-box]">
      <path d="M5.5 32A48 48 0 0 1 94.5 32" fill="none" stroke="#5f7a4a" strokeWidth="3.4" strokeLinecap="round" />
      {[-68, -52, -31, -10, 10, 31, 52, 68].map((angle, i) => (
        <ellipse
          key={angle}
          cx="50"
          cy={i % 2 ? 7 : -5}
          rx="3.6"
          ry="7"
          fill="#6f8a55"
          stroke="#3f5d3e"
          strokeWidth="0.7"
          transform={`rotate(${angle} 50 50) rotate(${i % 2 ? 35 : -35} 50 2)`}
        />
      ))}
      {[-61, -41, -21, 0, 21, 41, 61].map((angle, i) => (
        <g key={angle} transform={`rotate(${angle} 50 50)`}>
          <Flower x={50} y={2} petal={pal.petals[i % 3]} center={pal.center} scale={i % 2 ? 1.4 : 1.8} />
        </g>
      ))}
    </g>
  );
}

function Antlers({ color }: { color: string }) {
  const c = ANTLER[color] ?? ANTLER.oak;
  const branch = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <g className="cos-antler origin-[33%_14%] [transform-box:view-box]">
        <path
          d="M33 16C30 4 19 0 15 -13C12 -23 15 -32 21 -40M15 -13C8 -14 2 -19 0 -27M15 -25C10 -29 8 -34 8 -40M25 2C31 -3 34 -11 33 -20"
          fill="none"
          stroke={c.line}
          strokeWidth="7.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33 16C30 4 19 0 15 -13C12 -23 15 -32 21 -40M15 -13C8 -14 2 -19 0 -27M15 -25C10 -29 8 -34 8 -40M25 2C31 -3 34 -11 33 -20"
          fill="none"
          stroke={c.fill}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
  return (
    <>
      {branch("l")}
      {branch("r")}
    </>
  );
}

function Antennae({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.lime;
  const stalk = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <g className="cos-antenna origin-[35%_10%] [transform-box:view-box]">
        <path d="M36 12C35 -2 30 -12 20 -21" fill="none" stroke="#2a2130" strokeOpacity="0.6" strokeWidth="6" />
        <path d="M36 12C35 -2 30 -12 20 -21" fill="none" stroke={c} strokeWidth="3.6" />
        <circle cx="18" cy="-23" r="7" fill={c} {...LINE} />
        <circle cx="15.6" cy="-25.4" r="2.1" fill="#fff" fillOpacity="0.6" />
      </g>
    </g>
  );
  return (
    <>
      {stalk("l")}
      {stalk("r")}
    </>
  );
}

function Scarf({ color, uid }: { color: string; uid: string }) {
  const c = SOLID[color] ?? SOLID.rust;
  const wrap = "M5 69C27 83 73 83 95 69C99 78 95 88 88 93C66 107 34 107 12 93C5 88 1 78 5 69Z";
  const tail = "M64 92L82 88C85 97 87 106 87 116L69 119C69 109 67 100 64 92Z";
  const plaid = color === "plaid";
  return (
    <g>
      <defs>
        <clipPath id={`${uid}w`}>
          <path d={wrap} />
        </clipPath>
        <clipPath id={`${uid}t`}>
          <path d={tail} />
        </clipPath>
      </defs>
      <g className="cos-scarf-tail origin-[72%_90%] [transform-box:view-box]">
        <path
          d="M71 118L71.5 124M75.5 117L76 123M80 116.5L80.5 122.5M84.5 116L85 122"
          stroke={c}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d={tail} fill={c} {...LINE} />
        <g clipPath={`url(#${uid}t)`} fill="none" stroke={plaid ? "#f2dca8" : "#fff"} strokeWidth="2.6">
          <path strokeOpacity={plaid ? 0.6 : 0.35} d="M64 111L90 106" />
          {plaid && <path strokeOpacity="0.6" d="M73 88C76 97 78 107 78 120M64 101L90 96" />}
        </g>
      </g>
      <path d={wrap} fill={c} {...LINE} />
      <g clipPath={`url(#${uid}w)`} fill="none">
        {plaid ? (
          <path
            d="M2 80C28 96 72 96 98 80M14 68L10 100M30 72L28 106M50 74V108M70 72L72 106M86 68L90 100"
            stroke="#f2dca8"
            strokeOpacity="0.6"
            strokeWidth="2.6"
          />
        ) : (
          <path
            d="M4 79C28 93 72 93 96 79M10 89C32 101 68 101 90 89"
            stroke="#2a2130"
            strokeOpacity="0.22"
            strokeWidth="2"
          />
        )}
      </g>
    </g>
  );
}

function BowTie({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.crimson;
  const wing = (side: "l" | "r") => (
    <g transform={side === "r" ? MIRROR : undefined}>
      <path d="M50 92C42 84 32 78 26 79C22 86 22 99 26 106C32 107 42 100 50 92Z" fill={c} {...LINE} />
      <path d="M44 90C38 88 34 86 31 86M44 94.5C38 96 34 98 31 99" fill="none" {...LINE} strokeOpacity={0.35} />
    </g>
  );
  return (
    <g className="cos-bowtie origin-[50%_92%] [transform-box:view-box]">
      {wing("l")}
      {wing("r")}
      <rect x="44.5" y="85.5" width="11" height="13" rx="3.5" fill={c} {...LINE} />
      <path d="M48 89V95" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

function Earring({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.gold;
  return (
    <g className="cos-earring-hoop origin-[4%_66%] [transform-box:view-box]">
      <circle cx="4" cy="79" r="11" fill="none" stroke="#2a2130" strokeOpacity="0.6" strokeWidth="6" />
      <circle cx="4" cy="79" r="11" fill="none" stroke={c} strokeWidth="3.8" />
      <path d="M-4.5 81A9 9 0 0 1 -2 73" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.4" />
      <circle cx="4" cy="66" r="4.4" fill={c} {...LINE} />
    </g>
  );
}

function Pin({ color }: { color: string }) {
  const c = SOLID[color] ?? SOLID.gold;
  const ink = color === "cobalt" || color === "red" ? "#fff6e0" : "#2a2130";
  return (
    <g>
      <circle cx="84" cy="82" r="14" fill={c} {...LINE} />
      <circle cx="84" cy="82" r="11.4" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="1.2" />
      <ellipse cx="81.5" cy="87" rx="3.8" ry="2.9" fill={ink} transform="rotate(-20 81.5 87)" />
      <path d="M84.6 86V74.5C86 78 90 78 89.5 83" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      <path
        className="cos-pin-shine"
        d="M74.5 79A10 10 0 0 1 80 73"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.8"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

function Accessory({ item }: { item: Equipped }) {
  const uid = useId().replace(/\W/g, "");
  const [group, kind] = item.id.split(".");
  const color = item.options?.color ?? "";
  let body: ReactNode = null;
  let layer: "back" | "front" = "back";
  const pixel = pixelCollection(item.id);
  if (pixel) {
    body = (
      <g transform={`translate(20 ${8 - pixel.accessory.length * 5}) scale(60 ${pixel.accessory.length * 5})`}>
        <PixelSprite art={pixel} part="accessory" nested />
      </g>
    );
    layer = "front";
  } else if (group === "ears") {
    body = <Ears kind={kind} color={color} uid={uid} />;
    if (kind === "dog") layer = "front";
  } else if (item.id === "acc.horns") body = <Horns color={color} uid={uid} />;
  else if (item.id === "acc.halo") body = <Halo color={color} />;
  else if (item.id === "acc.headphones") (body = <Headphones color={color} />), (layer = "front");
  else if (item.id === "acc.crown") (body = <Crown uid={uid} />), (layer = "front");
  else if (item.id === "acc.beret") (body = <Beret color={color} />), (layer = "front");
  else if (item.id === "acc.beanie") (body = <Beanie color={color} />), (layer = "front");
  else if (item.id === "acc.cap") (body = <Cap color={color} />), (layer = "front");
  else if (item.id === "acc.flowercrown") (body = <FlowerCrown color={color} />), (layer = "front");
  else if (item.id === "acc.antlers") body = <Antlers color={color} />;
  else if (item.id === "acc.antenna") body = <Antennae color={color} />;
  else if (item.id === "acc.scarf") (body = <Scarf color={color} uid={uid} />), (layer = "front");
  else if (item.id === "acc.bowtie") (body = <BowTie color={color} />), (layer = "front");
  else if (item.id === "acc.earring") (body = <Earring color={color} />), (layer = "front");
  else if (item.id === "acc.pin") (body = <Pin color={color} />), (layer = "front");
  if (!body) return null;
  return (
    <svg
      className={`cos-accessory cos-acc-${group}-${kind} pointer-events-none absolute inset-[0px] size-full overflow-visible ${
        layer === "front" ? "cos-layer-front z-2" : "cos-layer-back z-0"
      }`}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Frames                                                              */
/* ------------------------------------------------------------------ */

function Laurel() {
  const angles = Array.from({ length: 7 }, (_, i) => 172 - i * 10.5);
  const leaf = (a: number, lean: number, key: string) => {
    const x = 50 + 45 * Math.cos((a * Math.PI) / 180);
    const y = 50 + 45 * Math.sin((a * Math.PI) / 180);
    return (
      <ellipse
        key={key}
        cx="7"
        rx="7.5"
        ry="2.8"
        transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(a + 90 + lean).toFixed(1)})`}
        fill="#e2bb4e"
        stroke="#8a6a1f"
        strokeWidth="0.7"
      />
    );
  };
  const branch = (
    <g>
      <path
        d="M32.6 92.3A45 45 0 0 1 5.2 56"
        fill="none"
        stroke="#8a6a1f"
        strokeWidth="1.2"
        strokeLinecap="round"
        transform="translate(0 0)"
      />
      {angles.flatMap((a, i) => [leaf(a, -34, `o${i}`), leaf(a, 34, `i${i}`)])}
    </g>
  );
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="cos-laurel size-full overflow-visible">
      {branch}
      <g transform={MIRROR}>{branch}</g>
    </svg>
  );
}

function Garden() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="cos-garden size-full overflow-visible">
      <circle cx="50" cy="50" r="43" fill="none" stroke="#4f7349" strokeWidth="1.8" />
      <g className="cos-garden-leaves" stroke="#3f5d3e" strokeWidth="0.6">
        {Array.from({ length: 24 }, (_, i) => (
          <ellipse
            key={i}
            cx="50"
            cy={i % 2 ? 4.5 : 9.5}
            rx="5.6"
            ry="2.5"
            fill={i % 3 ? "#5f8a5b" : "#8bb578"}
            transform={`rotate(${i * 15} 50 50) rotate(${i % 2 ? -32 : 32} 50 7)`}
          />
        ))}
      </g>
      {[72, 144, 216, 288].map((angle, i) => (
        <g key={angle} transform={`rotate(${angle} 50 50)`}>
          <Flower x={50} y={7} petal={i % 2 ? "#fff3dc" : "#f0a6c0"} center="#e8b53a" scale={0.95} />
        </g>
      ))}
      <Flower x={50} y={7} petal="#f2c14a" center="#7a5a1e" scale={1.45} />
    </svg>
  );
}

// The logo's tilted ring: it passes behind the avatar on top and in front of it below.
function SonoRing() {
  const back = useId();
  return (
    <svg
      className="cos-sono absolute inset-[calc(var(--cos-ring)*1.2)] overflow-visible"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeWidth="7"
    >
      <mask id={back} maskUnits="userSpaceOnUse" x="-50" y="-50" width="200" height="200">
        <rect x="-50" y="-50" width="200" height="200" fill="#fff" />
        <path d="M-2 50a52 52 0 0 1 104 0z" fill="#000" />
      </mask>
      <g transform="rotate(-22 50 50)">
        <ellipse
          className="cos-sono-ring [filter:drop-shadow(0_1px_1px_#0005)]"
          stroke="var(--accent)"
          cx="50"
          cy="50"
          rx="74"
          ry="24"
          mask={`url(#${back})`}
        />
        <ellipse
          className="cos-sono-glint opacity-55 motion-safe:[.cos-decoration[data-motion=on]_&]:[stroke-dasharray:6_94] motion-safe:[.cos-decoration[data-motion=on]_&]:animate-[cos-sono-glint_9s_linear_infinite]"
          stroke="#fff"
          strokeLinecap="round"
          strokeDasharray="0 100"
          cx="50"
          cy="50"
          rx="74"
          ry="24"
          pathLength="100"
          mask={`url(#${back})`}
        />
      </g>
    </svg>
  );
}

const frameHole = `[--_hole:radial-gradient(farthest-side,transparent_calc(100%_-_var(--cos-ring)*1.2),#000_calc(100%_-_var(--cos-ring)*1.2_+_0.5px))]`;
const vinylHole = `[--_hole:radial-gradient(farthest-side,transparent_calc(100%_-_var(--cos-ring)*2.35),#000_calc(100%_-_var(--cos-ring)*2.2_+_0.5px))]`;
const maskedFrame = `${frameHole} [-webkit-mask:var(--_hole)] [mask:var(--_hole)]`;

const frameClasses: Record<string, string> = {
  vinyl: `${vinylHole} [-webkit-mask:var(--_hole)] [mask:var(--_hole)]
    [background:conic-gradient(from_20deg,transparent_0_2%,rgba(255,255,255,0.42)_10%,transparent_20%_52%,rgba(255,255,255,0.32)_60%,transparent_70%),repeating-radial-gradient(farthest-side,#17161b_0_calc(var(--cos-ring)*0.4),#3a3841_calc(var(--cos-ring)*0.5),#17161b_calc(var(--cos-ring)*0.6))]
    [box-shadow:inset_0_0_0_1px_#5b5864]`,
  tape: `[border:calc(var(--cos-ring)*1.5)_solid_#57525e]
    [box-shadow:inset_0_0_0_calc(var(--cos-ring)*0.22)_#2a2130,0_0_0_calc(var(--cos-ring)*0.16)_#2a2130]`,
  orbit: "[border:max(1px,calc(var(--cos-ring)*0.25))_solid_color-mix(in_srgb,var(--ink)_45%,transparent)]",
  stitch: "opacity-72 [border:var(--cos-ring)_dashed_var(--ink)]",
  ripple: `[border:calc(var(--cos-ring)*1.2)_solid_color-mix(in_srgb,var(--accent)_80%,transparent)]
    before:absolute before:inset-[calc(var(--cos-ring)*-1.2)] before:rounded-[50%] before:opacity-0
    [.cos-decoration[data-motion=on]_&]:before:animate-[cos-ring-pulse_4s_ease-out_infinite]
    before:[border:calc(var(--cos-ring)*0.5)_solid_var(--accent)]
    after:absolute after:inset-[calc(var(--cos-ring)*-2.4)] after:rounded-[50%]
    after:[border:calc(var(--cos-ring)*0.35)_solid_color-mix(in_srgb,var(--accent)_45%,transparent)]`,
  eclipse: `${frameHole} [border:calc(var(--cos-ring)*1.2)_solid_#17161b]
    [box-shadow:0_0_calc(var(--cos-ring)*0.6)_#fff3c066,0_0_calc(var(--cos-ring)*1.6)_#ffcf3355,0_0_calc(var(--cos-ring)*4)_#ffcf331f]
    before:absolute before:inset-[calc(var(--cos-ring)*-1.2)] before:rounded-[50%]
    before:[-webkit-mask:var(--_hole)] before:[mask:var(--_hole)]
    before:[background:conic-gradient(from_-10deg,transparent,#ffcf33_12%,#fff3c0_22%,#ffcf33_32%,transparent_46%)]
    [.cos-decoration[data-motion=on]_&]:before:animate-[cos-eclipse-turn_30s_linear_infinite]
    before:[rotate:-35deg]`,
  arcade: "[border:calc(var(--cos-ring)*1.6)_solid_#2a1d3d]",
  pixel: `${maskedFrame} [background:repeating-conic-gradient(var(--accent,#e9a23b)_0_12deg,#2a2230_12deg_24deg)]`,
  holo: `${maskedFrame} [background:conic-gradient(from_var(--holo-angle),#ff9ad5,#ffe29a,#9affc8,#9ad6ff,#c79aff,#ff9ad5)]
    [.cos-decoration[data-motion=on]_&]:animate-[cos-holo-colors_6s_linear_infinite]`,
  neon: `[--_tube:var(--accent,#6af4db)] [border:var(--cos-ring)_solid_color-mix(in_srgb,#fff_60%,var(--_tube))]
    [.cos-decoration[data-motion=on]_&]:animate-[cos-breathe_3.4s_ease-in-out_infinite]
    [box-shadow:0_0_calc(var(--cos-ring)*0.6)_var(--_tube),0_0_calc(var(--cos-ring)*2)_color-mix(in_srgb,var(--_tube)_60%,transparent),0_0_calc(var(--cos-ring)*5)_color-mix(in_srgb,var(--_tube)_25%,transparent),inset_0_0_calc(var(--cos-ring)*0.6)_var(--_tube),inset_0_0_calc(var(--cos-ring)*2.5)_color-mix(in_srgb,var(--_tube)_35%,transparent)]`,
};

const tapeReel = `absolute bottom-[4%] aspect-square w-[17%] rounded-[50%]
  [background:radial-gradient(closest-side,#2a2130_0_22%,transparent_24%_56%,#7a7280_58%_100%),repeating-conic-gradient(#2a2130_0_24deg,#e6dabd_24deg_120deg)]
  [box-shadow:0_0_0_1px_#2a2130]`;

const pixelFrameLights: Record<string, string> = {
  "pixel-orbit":
    "[.cos-decoration[data-motion=on]_&]:origin-center [.cos-decoration[data-motion=on]_&]:animate-[cos-spin_8s_steps(4)_infinite]",
  "pixel-garden": "[.cos-decoration[data-motion=on]_&]:animate-[cos-breathe_2.8s_steps(4)_infinite]",
  "pixel-arcade": "[.cos-decoration[data-motion=on]_&]:animate-[cos-pixel-meter_1.1s_steps(2)_infinite_alternate]",
};

const frameInsets: Record<string, string> = {
  laurel: "-inset-[9%]",
  garden: "-inset-[10%]",
  tape: "inset-[calc(var(--cos-ring)*-1.5)]",
  arcade: "inset-[calc(var(--cos-ring)*-1.6)]",
  vinyl: "inset-[calc(var(--cos-ring)*-2.2)]",
};

function Frame({ id }: { id: string }) {
  const kind = id.slice(id.indexOf(".") + 1);
  const pixel = pixelCollection(id);
  const inset = frameInsets[kind] ?? "inset-[calc(var(--cos-ring)*-1.2)]";
  const frameClass = `cos-frame cos-frame-${kind} pointer-events-none absolute z-2 rounded-[50%] ${inset} ${frameClasses[kind] ?? ""}`;
  if (pixel) {
    return (
      <span className={frameClass} aria-hidden="true">
        <svg
          className="cos-pixel-frame block size-full overflow-visible"
          viewBox="0 0 32 32"
          shapeRendering="crispEdges"
        >
          <path
            fill={pixel.colors[0]}
            d="M9 0h14v2h4v3h3v4h2v14h-2v4h-3v3h-4v2H9v-2H5v-3H2v-4H0V9h2V5h3V2h4z M10 2v2H6v2H4v4H2v12h2v4h2v2h4v2h12v-2h4v-2h2v-4h2V10h-2V6h-2V4h-4V2z"
            fillRule="evenodd"
          />
          {[0, 90, 180, 270].map((angle) => (
            <g
              key={angle}
              className={`cos-pixel-frame-rail ${kind === "pixel-mixtape" ? "[.cos-decoration[data-motion=on]_&]:animate-[cos-pixel-meter_1.6s_steps(3)_infinite_alternate] [.cos-decoration[data-motion=on]_&:nth-of-type(even)]:[animation-delay:-0.8s]" : ""}`}
              transform={`rotate(${angle} 16 16)`}
            >
              <g transform="translate(10 0) scale(6 3)">
                <PixelSprite art={pixel} part="frame" nested />
              </g>
              <g transform="translate(16 0) scale(6 3)">
                <PixelSprite art={pixel} part="frame" nested />
              </g>
            </g>
          ))}
          <g className="cos-pixel-frame-motif" transform="translate(12 26) scale(8)">
            <PixelSprite art={pixel} part="name" nested />
          </g>
          <g fill={pixel.colors[2]} className={`cos-pixel-frame-lights ${pixelFrameLights[kind] ?? ""}`}>
            {kind === "pixel-orbit" ? (
              <path d="M15-2h2v2h-2zM2 24h2v2H2zM30 24h2v2h-2z" />
            ) : kind === "pixel-garden" ? (
              <path d="M3 4h3v1H3zM4 3h1v3H4zM26 4h3v1h-3zM27 3h1v3h-1zM3 27h3v1H3zM4 26h1v3H4zM26 27h3v1h-3zM27 26h1v3h-1z" />
            ) : (
              <path d="M4 5h2v2H4zM26 5h2v2h-2zM4 25h2v2H4zM26 25h2v2h-2z" />
            )}
          </g>
        </svg>
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={frameClass}>
      {kind === "laurel" && <Laurel />}
      {kind === "garden" && <Garden />}
      {kind === "sono" && <SonoRing />}
      {kind === "tape" && (
        <span
          className="cos-frame-reels absolute inset-[0px] before:absolute before:inset-x-[21%] before:bottom-0
            before:h-[25%] before:bg-[#57525e] before:[box-shadow:0_0_0_1px_#2a2130]
            after:absolute after:inset-x-[43%] after:bottom-[8%] after:h-[9%] after:bg-[#2a2130]"
        >
          <i className={`${tapeReel} left-[25%]`} />
          <i className={`${tapeReel} right-[25%]`} />
        </span>
      )}
      {kind === "orbit" && (
        <span className="cos-frame-arm absolute inset-[0px] origin-center [.cos-decoration[data-motion=on]_&]:animate-[cos-spin_24s_linear_infinite]">
          <i className="absolute top-[14.6%] left-[85.4%] aspect-square w-[13%] rounded-[50%] bg-site-sun [box-shadow:inset_-1px_-1px_2px_#a8630a99,0_0_0_1px_#2a213055] [transform:translate(-50%,-50%)]" />
        </span>
      )}
      {kind === "arcade" && (
        <span className="cos-frame-arm absolute inset-[calc(var(--cos-ring)*-1.35)] origin-center rounded-[50%] [border:calc(var(--cos-ring)*1.1)_dotted_#ffd84d] [filter:drop-shadow(0_0_2px_#ff9a3caa)]" />
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Decoration + avatar                                                 */
/* ------------------------------------------------------------------ */

export function CosmeticDecoration({ appearance }: { appearance: UserAppearance }) {
  const list = appearance.cosmetics ?? [];
  const frame = list.find((c) => c.slot === "frame");
  const accessory = list.find((c) => c.slot === "accessory");
  if (!frame && !accessory) return null;
  return (
    <span
      className="cos-decoration pointer-events-none absolute inset-[0px]"
      data-motion={appearance.showCosmetics === false ? "off" : "on"}
    >
      {frame && <Frame id={frame.id} />}
      {accessory && <Accessory item={accessory} />}
    </span>
  );
}

function LoadedDecoration({ name }: { name: string }) {
  const q = useApi<UserAppearance>(`/user/appearance?name=${encodeURIComponent(name)}`);
  return q.data ? <CosmeticDecoration appearance={q.data} /> : null;
}

/* One shared observer for every avatar on the page: pauses ambient frame
   animation off-screen and while the tab is hidden. */
let io: IntersectionObserver | undefined;
function watchOffscreen(el: Element) {
  if (typeof IntersectionObserver === "undefined") return () => {};
  io ??= new IntersectionObserver((entries) => {
    for (const e of entries) (e.target as HTMLElement).toggleAttribute("data-offscreen", !e.isIntersecting);
  });
  io.observe(el);
  return () => io?.unobserve(el);
}
if (typeof window !== "undefined" && typeof document !== "undefined" && typeof document.hasFocus === "function") {
  const syncFocus = () => {
    document.documentElement.toggleAttribute("data-cos-hidden", document.hidden || !document.hasFocus());
  };
  document.addEventListener("visibilitychange", syncFocus);
  window.addEventListener("blur", syncFocus);
  window.addEventListener("focus", syncFocus);
  syncFocus();
}

export function CosmeticAvatar({
  name,
  image,
  size = 40,
  appearance,
  nowPlaying = false,
  children,
}: {
  name: string;
  image?: string | null;
  size?: number;
  appearance?: UserAppearance;
  /** Spins the vinyl frame while the user is scrobbling. */
  nowPlaying?: boolean;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? watchOffscreen(ref.current) : undefined), []);
  return (
    <span
      ref={ref}
      className="cos-avatar relative isolate inline-block max-w-full flex-none align-middle leading-[0]
        [.hero-art>&]:aspect-square [.hero-art>&]:h-auto! [.hero-art>&]:w-full!
        data-[now-playing=on]:not-has-[.cos-frame]:before:pointer-events-none
        data-[now-playing=on]:not-has-[.cos-frame]:before:absolute
        data-[now-playing=on]:not-has-[.cos-frame]:before:-z-1
        data-[now-playing=on]:not-has-[.cos-frame]:before:inset-[calc(var(--cos-ring)*-1.6)]
        data-[now-playing=on]:not-has-[.cos-frame]:before:rounded-[50%]
        data-[now-playing=on]:not-has-[.cos-frame]:before:[background:conic-gradient(var(--accent),var(--link),var(--accent))]
        data-[now-playing=on]:not-has-[.cos-frame]:before:[-webkit-mask:radial-gradient(farthest-side,transparent_calc(100%-var(--cos-ring)),#000_calc(100%-var(--cos-ring)))]
        data-[now-playing=on]:not-has-[.cos-frame]:before:[mask:radial-gradient(farthest-side,transparent_calc(100%-var(--cos-ring)),#000_calc(100%-var(--cos-ring)))]
        motion-safe:data-[now-playing=on]:not-has-[.cos-frame]:before:animate-[cos-now-ring_4s_linear_infinite]
        [--cos-ring:clamp(2px,calc(var(--avatar-size,40px)*0.06),6px)]"
      data-now-playing={nowPlaying ? "on" : "off"}
      style={{ width: size, height: size, "--avatar-size": `${size}px` } as CSSProperties}
    >
      <span className="cos-media relative z-1 block size-full overflow-hidden rounded-[50%] [&>*]:size-full [&>*]:object-cover">
        {children ?? (
          <ImageWithFallback
            className={`art art-user rounded-[50%] ${artFallbackClass}`}
            src={image ? imageUrl(image, "small") : null}
            alt=""
          />
        )}
      </span>
      {appearance?.cosmetics ? (
        <CosmeticDecoration appearance={appearance} />
      ) : (
        <Suspense fallback={null}>
          <LoadedDecoration name={name} />
        </Suspense>
      )}
    </span>
  );
}
