import { type CSSProperties, useState } from "react";
import type { OrbitStatus } from "../../../shared/orbit";
import { imageUrl } from "../../lib";
import { Mark } from "../../ui/brand";

export const vars = (v: Record<string, string | number>) => v as CSSProperties;

const squareVisual = "relative aspect-square w-[min(100cqw,100cqh)]";
const squareGraphic = "size-[min(100cqw,100cqh)]";
const systemRank =
  "absolute right-[-4%] bottom-[-4%] grid aspect-square place-items-center rounded-[50%] bg-(--fg) text-(color:--bg)";
const binaryBody =
  "o-binary-body absolute top-1/2 aspect-square w-[36%] [translate:-50%_-50%] [animation:o-turn_16s_linear_infinite_reverse]";
const wheelAccent = "fill-(--accent) [.t-paper_&]:fill-(--blue)";
const emblemLine = "fill-none stroke-(--fg) [stroke-width:2.5]";
const emblemSpin = "origin-center [transform-box:fill-box] [animation:o-turn_30s_linear_infinite]";
const recordGrooves =
  "[background:conic-gradient(from_30deg,transparent_0_10%,rgba(255,255,255,0.12)_14%,transparent_20%_60%,rgba(255,255,255,0.08)_64%,transparent_70%),repeating-radial-gradient(circle,#0d0d0d_0_2px,#1b1b1b_2px_4px)]";

export function Cover({
  image,
  round,
  small,
  label,
  className = "",
}: {
  image: string | null;
  round?: boolean;
  small?: boolean;
  label: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className={`o-cover relative grid place-items-center overflow-hidden text-(color:--bg) [container-type:inline-size] ${round ? "rounded-[50%]" : ""} ${className}`}
    >
      {image && !broken ? (
        <img
          className="absolute inset-0 size-full object-cover [:where(.o-duo)_&]:mix-blend-multiply [:where(.o-duo)_&]:[filter:grayscale(1)_contrast(1.15)] [:where(.o-slide.on_.o-duo)_&]:[animation:o-zoom_9s_ease-out_both]"
          src={imageUrl(image, small ? "small" : "large")}
          alt=""
          onError={() => setBroken(true)}
          draggable={false}
        />
      ) : (
        <b className="[font:700_56cqw/1_var(--display)]">{[...label][0]?.toUpperCase()}</b>
      )}
    </span>
  );
}

export function Backdrop({ image }: { image: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!image || broken) return null;
  return (
    <div className="absolute inset-[-10%] overflow-hidden" aria-hidden="true">
      <img
        className="size-full object-cover blur-[60px] saturate-[1.6] brightness-[0.5]"
        src={imageUrl(image)}
        alt=""
        onError={() => setBroken(true)}
      />
    </div>
  );
}

// each digit rolls up from zero when the scene opens
export function Odometer({ value }: { value: string }) {
  let col = 0;
  return (
    <span className="inline-flex" aria-label={value}>
      {[...value].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="inline-block h-[1em] overflow-hidden" aria-hidden="true">
            <span
              className="o-odo-strip flex flex-col [transition:transform_1.8s_cubic-bezier(0.2,0.8,0.2,1)] [transition-delay:calc(0.25s_+_var(--c)*0.09s)] [:where(.o-slide.on)_&]:[transform:translateY(calc(var(--d)*-1em))]"
              style={vars({ "--d": Number(ch), "--c": col++ })}
            >
              {"0123456789".split("").map((d) => (
                <span className="h-[1em] leading-none" key={d}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden="true">
            {ch}
          </span>
        )
      )}
    </span>
  );
}

export function PlanetRing({ items }: { items: { name: string; image: string | null }[] }) {
  const moons = items.slice(0, 6);
  return (
    <div className={`${squareVisual} transform-3d perspective-[1400px]`} aria-hidden="true">
      <div className="o-ring-plane absolute inset-[2%] rounded-[50%] border-2 border-[color-mix(in_srgb,var(--fg)_40%,transparent)] transform-3d [transform:rotateX(70deg)]">
        <div className="o-ring-spin absolute inset-0 transform-3d [animation:o-turn_36s_linear_infinite]">
          {moons.map((m, i) => (
            <div
              key={m.name}
              className="o-ring-arm absolute top-1/2 left-1/2 aspect-square w-[17%] -mt-[8.5%] -ml-[8.5%] transform-3d [transform:rotate(var(--a))_translateY(-283%)]"
              style={vars({ "--a": `${(360 / moons.length) * i}deg` })}
            >
              <div className="o-ring-face size-full transform-3d [animation:o-turn_36s_linear_infinite_reverse]">
                <div className="o-ring-up size-full [transform:rotate(calc(-1*var(--a)))_rotateX(-70deg)]">
                  <Cover
                    image={m.image}
                    label={m.name}
                    round
                    small
                    className="aspect-square w-full bg-(--accent) shadow-[0_0_0_4px_var(--bg)]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute top-[28%] left-[28%] grid aspect-square w-[44%] place-items-center rounded-[50%] bg-(--accent) text-(color:--bg) [&>svg]:size-[72%]">
        <Mark />
      </div>
    </div>
  );
}

export function Vinyl({ image, label }: { image: string | null; label: string }) {
  return (
    <div className="relative aspect-[1.72] w-[min(100cqw,172cqh)]" aria-hidden="true">
      <div className="o-sleeve absolute top-0 left-0 z-2 aspect-square w-[58%] shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
        <Cover image={image} label={label} className="aspect-square w-full bg-(--accent)" />
      </div>
      <div
        className={`o-record absolute top-0 left-0 aspect-square w-[58%] rounded-[50%] shadow-[0_0_0_2px_rgba(255,255,255,0.08),0_20px_60px_rgba(0,0,0,0.5)] [transition:left_1.4s_0.3s_cubic-bezier(0.2,0.8,0.2,1)] after:absolute after:inset-[48.5%] after:rounded-[50%] after:bg-(--ink) after:content-[''] [:where(.o-slide.on)_&]:left-[42%] [:where(.o-slide.on)_&]:[animation:o-turn_3.6s_1.2s_linear_infinite] ${recordGrooves}`}
      >
        <div className="o-record-label absolute inset-[31%]">
          <Cover image={image} label={label} round className="aspect-square w-full bg-(--accent)" />
        </div>
      </div>
    </div>
  );
}

export function Wall({ items }: { items: { name: string; image: string | null }[] }) {
  const rows = [0, 1, 2].map((r) => {
    const shifted = [...items.slice(r * 3), ...items.slice(0, r * 3)];
    return [...shifted, ...shifted];
  });
  return (
    <div
      className="o-wall absolute inset-0 flex flex-col justify-center gap-[2vmin] opacity-55 [transform:rotate(-6deg)_scale(1.2)]"
      aria-hidden="true"
    >
      {rows.map((row, r) => (
        <div
          key={r}
          className={`o-wall-row flex w-max gap-[2vmin] ${r % 2 ? "back [animation:o-marquee_50s_linear_infinite_reverse]" : "[animation:o-marquee_50s_linear_infinite]"}`}
        >
          {row.map((m, i) => (
            <Cover
              key={`${m.name}-${i}`}
              image={m.image}
              label={m.name}
              small
              className="aspect-square w-[24vmin] flex-none bg-(--accent)"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function System({ items }: { items: { name: string; image: string | null }[] }) {
  const [sun, ...moons] = items.slice(0, 5);
  if (!sun) return null;
  return (
    <div className={`o-system ${squareVisual} [container-type:inline-size]`} aria-hidden="true">
      {moons.map((m, i) => (
        <div
          key={m.name}
          className="o-orbit absolute top-1/2 left-1/2 aspect-square w-[calc(44%+var(--r)*17%)] rounded-[50%] border-2 border-dashed border-[color-mix(in_srgb,var(--fg)_30%,transparent)] [translate:-50%_-50%]"
          style={vars({ "--r": i, "--t": `${18 + i * 7}s`, "--a": `${i * 97}deg` })}
        >
          <div className="o-orbit-arm absolute inset-0 [transform:rotate(var(--a))] [animation:o-turn_var(--t)_linear_infinite]">
            <div className="o-orbit-moon absolute top-0 left-1/2 w-[15cqw] [translate:-50%_-50%] [transform:rotate(calc(-1*var(--a)))] [animation:o-turn_var(--t)_linear_infinite_reverse]">
              <Cover
                image={m.image}
                label={m.name}
                round
                small
                className="aspect-square w-full bg-(--accent) shadow-[0_0_0_4px_var(--bg)]"
              />
              <i className={`${systemRank} min-w-[34%] [font:700_4cqw/1_var(--display)]`}>{i + 2}</i>
            </div>
          </div>
        </div>
      ))}
      <div className="o-system-sun absolute top-1/2 left-1/2 w-[30cqw] [translate:-50%_-50%]">
        <Cover
          image={sun.image}
          label={sun.name}
          round
          className="aspect-square w-full bg-(--accent) shadow-[0_0_0_4px_var(--bg)]"
        />
        <i className={`${systemRank} min-w-[30%] [font:700_6cqw/1_var(--display)]`}>1</i>
      </div>
    </div>
  );
}

const FAN = [0, -1, 1, -2, 2];

export function Fan({ items }: { items: { title: string; image: string | null }[] }) {
  const cards = items.slice(0, 5);
  return (
    <div className={squareVisual} aria-hidden="true">
      {cards.map((c, i) => (
        <div
          key={`${c.title}-${i}`}
          className="o-fan-card absolute top-1/2 left-1/2 z-[calc(10-var(--i))] w-[52%] first:w-[58%] shadow-[0_24px_60px_rgba(0,0,0,0.35)] [translate:-50%_-50%] [transition:transform_1.1s_cubic-bezier(0.2,0.8,0.2,1)] [transition-delay:calc(0.3s_+_var(--i)*0.06s)] [:where(.o-slide.on)_&]:[transform:translateX(calc(var(--o)*30%))_translateY(calc(var(--o)*var(--o)*3%))_rotate(calc(var(--o)*9deg))]"
          style={vars({ "--i": i, "--o": FAN[i] ?? 0 })}
        >
          <Cover image={c.image} label={c.title} className="aspect-square w-full bg-(--accent)" />
        </div>
      ))}
    </div>
  );
}

const arc = (r0: number, r1: number, a0: number, a1: number) => {
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}Z`;
};

export function Wheel({ values, peak, labels }: { values: number[]; peak: number; labels: string[] }) {
  const max = Math.max(1, ...values);
  const step = (Math.PI * 2) / values.length;
  const gap = values.length > 12 ? 0.02 : 0.05;
  const inner = 36;
  return (
    <svg className={`o-wheel ${squareGraphic} overflow-visible`} viewBox="-100 -100 200 200" aria-hidden="true">
      <circle r={inner - 6} className={`o-wheel-core ${wheelAccent}`} />
      {values.map((v, i) => {
        const a0 = -Math.PI / 2 + i * step + gap;
        const a1 = -Math.PI / 2 + (i + 1) * step - gap;
        const r1 = inner + 4 + (v / max) * 50;
        return (
          <path
            key={i}
            d={arc(inner, r1, a0, a1)}
            className={`origin-center [transform-box:view-box] [transform:scale(0.4)] motion-reduce:[transform:none] [:where(.o-slide.on)_&]:[animation:o-grow_0.9s_cubic-bezier(0.2,0.8,0.2,1)_calc(0.3s_+_var(--i)*0.035s)_both] ${i === peak ? `peak ${wheelAccent}` : "fill-(--fg) opacity-28"}`}
            style={vars({ "--i": i })}
          />
        );
      })}
      {labels.map((label, i) => {
        if (!label) return null;
        const a = -Math.PI / 2 + (i + 0.5) * step;
        return (
          <text
            key={i}
            x={92 * Math.cos(a)}
            y={92 * Math.sin(a)}
            textAnchor="middle"
            dominantBaseline="middle"
            className={`fill-(--fg) font-(family-name:--font) text-[7px] ${i === peak ? "peak font-extrabold" : "font-semibold opacity-75"}`}
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
}

export function Calendar({
  year,
  days,
  streak,
  end,
}: {
  year: number;
  days: { date: string; count: number }[];
  streak: number;
  end: string | null;
}) {
  const counts = new Map(days.map((d) => [d.date, d.count]));
  const max = Math.max(1, ...days.map((d) => d.count));
  const first = Date.UTC(year, 0, 1);
  const total = (Date.UTC(year + 1, 0, 1) - first) / 86400000;
  const lead = new Date(first).getUTCDay();
  const endAt = end ? Date.parse(`${end}T00:00:00Z`) : null;
  const cells = Array.from({ length: total }, (_, i) => {
    const at = first + i * 86400000;
    const date = new Date(at).toISOString().slice(0, 10);
    const inStreak = endAt !== null && at <= endAt && at > endAt - streak * 86400000;
    return { date, level: (counts.get(date) ?? 0) / max, inStreak, i: i + lead };
  });
  return (
    <div
      className="o-cal mt-[2vh] grid w-full grid-cols-[repeat(53,minmax(0,1fr))] grid-rows-[repeat(7,auto)] gap-[3px] [@media(max-aspect-ratio:1/1)]:gap-px"
      aria-hidden="true"
    >
      {cells.map((c) => (
        <i
          key={c.date}
          className={`aspect-square opacity-0 motion-reduce:opacity-100 [:where(.o-slide.on)_&]:[animation:o-fade_0.4s_calc(0.4s_+_var(--w)*0.02s)_both] ${c.inStreak ? "streak bg-(--accent)" : c.level ? "on bg-[color-mix(in_srgb,var(--fg)_calc(var(--l)*100%),transparent)]" : "bg-[color-mix(in_srgb,var(--fg)_14%,transparent)]"}`}
          style={vars({
            "--l": c.level ? 0.3 + 0.7 * Math.sqrt(c.level) : 0,
            gridColumn: Math.floor(c.i / 7) + 1,
            gridRow: (c.i % 7) + 1,
            "--w": Math.floor(c.i / 7),
          })}
        />
      ))}
    </div>
  );
}

export function Target({ pct }: { pct: number }) {
  const dots = Array.from({ length: 70 }, (_, i) => {
    const a = i * 2.39996;
    const r = 30 + ((i * 37) % 60);
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
  const you = 6 + Math.min(1, pct / 50) * 24;
  return (
    <svg className={squareGraphic} viewBox="-100 -100 200 200" aria-hidden="true">
      {[90, 70, 50, 30].map((r) => (
        <circle
          key={r}
          r={r}
          className="o-target-ring fill-none stroke-(--fg) [stroke-opacity:0.3] [stroke-width:1.5]"
        />
      ))}
      {dots.map((d, i) => (
        <circle
          key={i}
          cx={d.x}
          cy={d.y}
          r={1.6}
          className="o-target-dot fill-(--fg) opacity-45"
          style={vars({ "--i": i })}
        />
      ))}
      <circle
        cx={you * 0.7}
        cy={-you * 0.7}
        r={7}
        className="o-target-you origin-center fill-(--accent) stroke-(--fg) [stroke-width:2] [transform-box:fill-box] [animation:o-pulse_1.6s_ease-in-out_infinite]"
      />
    </svg>
  );
}

export function Binary({ me, them }: { me: string; them: { name: string; image: string | null } }) {
  return (
    <div className={squareVisual} aria-hidden="true">
      <div className="absolute inset-[22%] rounded-[50%] border-2 border-dashed border-[color-mix(in_srgb,var(--fg)_35%,transparent)]" />
      <div className="o-binary-spin absolute inset-0 [animation:o-turn_16s_linear_infinite]">
        <div className={`${binaryBody} a left-[22%]`}>
          <span
            className="o-binary-me grid aspect-square w-full place-items-center rounded-[50%] bg-(--accent) text-(color:--bg) shadow-[0_0_0_6px_var(--bg)] [&>svg]:size-[68%]"
            title={me}
          >
            <Mark />
          </span>
        </div>
        <div className={`${binaryBody} b left-[78%]`}>
          <Cover
            image={them.image}
            label={them.name}
            round
            className="aspect-square w-full bg-(--accent) shadow-[0_0_0_6px_var(--bg)]"
          />
        </div>
      </div>
    </div>
  );
}

export function Emblem({ status }: { status: OrbitStatus }) {
  return (
    <svg
      className={`o-emblem ${squareGraphic} overflow-visible ${status}`}
      viewBox="-100 -100 200 200"
      aria-hidden="true"
    >
      {status === "singleStar" && (
        <>
          <ellipse rx="86" ry="30" className={emblemLine} transform="rotate(-20)" />
          <path className={`fill-(--fg) ${emblemSpin}`} d="M0-52 12-16 50-16 19 6 31 44 0 21-31 44-19 6-50-16-12-16Z" />
          <circle cx="78" cy="-30" r="7" className="fill-(--accent)" />
        </>
      )}
      {status === "nightSide" && (
        <>
          <circle r="52" className="fill-(--fg)" />
          <circle r="52" cx="22" cy="-10" className="fill-(--bg)" />
          {[
            [60, -60],
            [-70, -40],
            [70, 50],
            [-50, 70],
            [20, -80],
          ].map(([x, y]) => (
            <circle
              key={`${x}${y}`}
              cx={x}
              cy={y}
              r="3"
              className="fill-(--fg) [animation:o-blink_2.4s_ease-in-out_infinite]"
            />
          ))}
        </>
      )}
      {status === "explorer" && (
        <>
          <path
            d="M-80 70C-40 70-60 10-10 10S30-50 70-60"
            className={`${emblemLine} [stroke-dasharray:6_8] [animation:o-march_2s_linear_infinite]`}
          />
          <circle cx="-80" cy="70" r="8" className="fill-(--fg)" />
          <circle cx="-10" cy="10" r="12" className="fill-(--fg)" />
          <circle cx="70" cy="-60" r="18" className="fill-(--accent)" />
        </>
      )}
      {status === "onRepeat" && (
        <g className={emblemSpin}>
          {[30, 40, 50, 60, 70].map((r) => (
            <ellipse key={r} rx={r} ry={r * 0.4} className={emblemLine} />
          ))}
          <circle cx="70" r="8" className="fill-(--accent)" />
          <circle r="18" className="fill-(--fg)" />
        </g>
      )}
      {status === "dailyRotation" && (
        <g className={emblemSpin}>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2;
            return (
              <circle
                key={i}
                cx={66 * Math.cos(a)}
                cy={66 * Math.sin(a)}
                r="13"
                className={i ? "fill-(--fg)" : "fill-(--accent)"}
              />
            );
          })}
          <circle r="66" className={emblemLine} />
        </g>
      )}
      {status === "wideOrbit" && (
        <>
          {[40, 62, 84].map((r, i) => (
            <ellipse key={r} rx={r * 1.15} ry={r * 0.5} className={emblemLine} transform={`rotate(${-15 + i * 12})`} />
          ))}
          <circle r="16" className="fill-(--fg)" />
          <circle cx="-90" cy="10" r="6" className="fill-(--accent)" />
          <circle cx="60" cy="-30" r="5" className="fill-(--fg)" />
          <circle cx="20" cy="40" r="7" className="fill-(--fg)" />
        </>
      )}
    </svg>
  );
}
