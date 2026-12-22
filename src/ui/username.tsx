import { useEffect, useImperativeHandle, useRef, useState, type ComponentProps } from "react";
import { Suspense } from "../suspense";
import { pixelCollection } from "../../shared/pixel-cosmetics";
import { PixelSprite } from "./pixel-sprite";
import { USERNAME_FONTS, type UserAppearance } from "../../shared/username-fonts";
import { useApi, useAuth } from "../lib";

type NamedUser = UserAppearance & { username: string | null };

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@?";

const gradientName =
  "bg-clip-text [-webkit-text-fill-color:transparent] [text-shadow:none] [background-size:200%_100%]";

const nameClasses: Record<string, string> = {
  rainbow: `${gradientName} [background-image:linear-gradient(100deg,light-dark(#d81e4e,#ff416c),light-dark(#c95a00,#ff922b),light-dark(#a87d00,#ffe34d),light-dark(#0e8f49,#38e884),light-dark(#0881b8,#34cfff),light-dark(#4152e0,#7480ff),light-dark(#a62bd0,#d85cff),light-dark(#d81e4e,#ff416c))]
    data-[name-palette=pastel]:[background-image:linear-gradient(100deg,light-dark(#c4628a,#f4a9c4),light-dark(#a57a2c,#f5d69b),light-dark(#46916a,#afe0c2),light-dark(#4a86b8,#a9d3f5),light-dark(#8a68b8,#cfb5ed),light-dark(#c4628a,#f4a9c4))]`,
  wave: `${gradientName} [background-image:linear-gradient(100deg,var(--ink),var(--accent),var(--ink))]`,
  fire: `${gradientName} [background-image:linear-gradient(100deg,light-dark(#96320f,#ffc47c),light-dark(#b9600d,#ff9475))]`,
  frost: `${gradientName} [background-image:linear-gradient(100deg,light-dark(#116273,#b7f1ff),light-dark(#48589e,#cdd0ff))]`,
  chrome: `bg-clip-text [-webkit-text-fill-color:transparent] [text-shadow:none] bg-no-repeat
    [background-image:linear-gradient(100deg,transparent_42%,#fff_50%,transparent_58%),linear-gradient(180deg,light-dark(#3a4350,#ffffff)_15%,light-dark(#6f7a8c,#aeb9c9)_48%,light-dark(#1f242d,#697586)_54%,light-dark(#6b7687,#eef2f8)_88%)]
    [background-size:200%_100%,100%_100%] [background-position:150%_0,0_0]`,
  glitch: "[text-shadow:-1px_0_#cd5587,1px_0_#318995]",
  neon: `text-[color:var(--_lit)] [text-shadow:var(--_glow)]
    [--_lit:light-dark(color-mix(in_srgb,var(--link)_45%,var(--ink)),color-mix(in_srgb,#fff_70%,var(--link)))]
    [--_glow:0_0_1px_light-dark(transparent,#fff),0_0_3px_light-dark(color-mix(in_srgb,var(--link)_50%,transparent),var(--link)),0_0_8px_light-dark(color-mix(in_srgb,var(--link)_45%,transparent),color-mix(in_srgb,var(--link)_75%,transparent)),0_0_18px_color-mix(in_srgb,var(--link)_45%,transparent),0_0_36px_color-mix(in_srgb,var(--link)_20%,transparent)]`,
  vapor: "[text-shadow:-0.06em_0_0.05em_#f27bb5cc,0.06em_0_0.05em_#43c4f0cc]",
  halo: `text-[color:light-dark(color-mix(in_srgb,var(--accent)_75%,var(--ink)),color-mix(in_srgb,#fff_80%,var(--accent)))]
    [text-shadow:0_0_2px_color-mix(in_srgb,var(--accent)_80%,transparent),0_0_8px_color-mix(in_srgb,var(--accent)_45%,transparent),0_0_22px_color-mix(in_srgb,var(--accent)_20%,transparent)]`,
  echo: "[text-shadow:0.06em_0.06em_0_color-mix(in_srgb,var(--accent)_50%,transparent),0.12em_0.12em_0_color-mix(in_srgb,var(--accent)_22%,transparent)]",
  shimmer: `bg-clip-text [-webkit-text-fill-color:transparent] [text-shadow:none] bg-no-repeat
    [background-image:linear-gradient(100deg,transparent_40%,#ffcf33_47%,#fff3b0_50%,#ffcf33_53%,transparent_60%),linear-gradient(var(--ink),var(--ink))]
    [background-size:200%_100%,100%_100%] [background-position:150%_0,0_0]`,
  spotlight: `bg-clip-text [-webkit-text-fill-color:transparent] [text-shadow:none] bg-no-repeat
    [background-image:radial-gradient(circle_at_var(--cos-spot)_50%,var(--ink)_0_16%,var(--muted)_46%)]`,
  candy: `bg-clip-text [-webkit-text-fill-color:transparent] [text-shadow:none] [background-size:0.6em_0.6em]
    [background-image:linear-gradient(45deg,light-dark(#d02a55,#ff6f91)_25%,light-dark(#8a1c3d,#ffeef2)_25%_50%,light-dark(#d02a55,#ff6f91)_50%_75%,light-dark(#8a1c3d,#ffeef2)_75%)]`,
  decrypt: "inline-block",
  eq: "[.hero-name_&]:inline-block",
  "pixel-mixtape": "[--pixel-color:light-dark(#af3858,#f27683)] [--pixel-y:-0.2em] [--pixel-x:0em]",
  "pixel-orbit": "[--pixel-color:light-dark(#4056b3,#aabaff)] [--pixel-y:0em] [--pixel-x:0.17em]",
  "pixel-garden": "[--pixel-color:light-dark(#316c44,#74cb8f)] [--pixel-y:-0.29em] [--pixel-x:0em]",
  "pixel-arcade": "[--pixel-color:light-dark(#9b36ae,#ed80f4)] [--pixel-y:0.12em] [--pixel-x:-0.15em]",
};

const particleClasses: Record<string, string> = {
  sparkle: `size-[0.24em] [background:light-dark(#a46c0b,#ffe7a1)]
    [clip-path:polygon(50%_0,62%_38%,100%_50%,62%_62%,50%_100%,38%_62%,0_50%,38%_38%)]
    [filter:drop-shadow(0_0_1px_#fff8)_drop-shadow(0_0_3px_#ffcf33aa)]`,
  frost: `size-[0.12em] rotate-45 [border:1px_solid_light-dark(#367ca5,#d5f7ff)]
    [box-shadow:0_0_1px_#fff,0_0_4px_#8bdfff99,0_0_9px_#8bdfff40]`,
  fire: `top-[80%] size-[0.16em] rounded-[50%] [background:light-dark(#d35d1d,#ffb85c)]
    [box-shadow:0_0_1px_#ffe2b0,0_0_4px_#ff7529aa,0_0_10px_#ff752944]`,
};

const visibleNames = new Map<Element, () => void>();
let fontObserver: IntersectionObserver | undefined;

function whenNameVisible(element: Element, load: () => void) {
  if (typeof IntersectionObserver === "undefined") {
    load();
    return;
  }
  fontObserver ??= new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      visibleNames.get(target)?.();
      visibleNames.delete(target);
    }
  });
  visibleNames.set(element, load);
  const observer = fontObserver;
  observer.observe(element);
  return () => {
    observer.unobserve(element);
    visibleNames.delete(element);
  };
}

function registerFont(selected: (typeof USERNAME_FONTS)[number]) {
  const id = `username-font-${selected.id}`;
  if (document.getElementById(id)) return;
  const url = "url" in selected ? selected.url : `https://cdn.fonts.coollabs.io/${selected.id}/normal/400-latin.woff2`;
  const format = "format" in selected ? selected.format : "woff2";
  const style = document.createElement("style");
  style.id = id;
  style.textContent = `@font-face{font-family:'${selected.family}';src:url('${url}') format('${format}');font-display:swap}`;
  document.head.append(style);
}

/** Loads a profile font once `element` scrolls into view; returns the cleanup. */
export function loadFontWhenVisible(element: Element, font: string) {
  const selected = USERNAME_FONTS.find((entry) => entry.id === font);
  if (selected?.family) return whenNameVisible(element, () => registerFont(selected));
}

function scrambled(text: string) {
  let changed = 0;
  return Array.from(text)
    .map((char, i) => {
      if (changed >= 2 || i % 3 !== 1 || !/[a-z0-9]/i.test(char)) return char;
      changed += 1;
      return GLYPHS[(char.charCodeAt(0) + i * 7) % GLYPHS.length];
    })
    .join("");
}

function ResolvedUsername({ name }: { name: string }) {
  const appearance = useApi<UserAppearance>(`/user/appearance?name=${encodeURIComponent(name)}`);
  return <Username user={{ username: name, ...appearance.data }} font={appearance.data?.usernameFont ?? "default"} />;
}

export function Username({
  user,
  name,
  font,
  style,
  className,
  ref,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  user?: NamedUser;
  name?: string | null;
  font?: string | null;
}) {
  const text = name ?? user?.username;
  const { me } = useAuth();
  const known = font ?? user?.usernameFont ?? (text === me?.username ? me?.usernameFont : undefined);
  const resolve = text && (known === undefined || (font === undefined && user?.cosmetics === undefined));
  const selected = resolve ? undefined : USERNAME_FONTS.find((entry) => entry.id === known);
  const family = selected?.family;
  const target = useRef<HTMLSpanElement>(null);
  useImperativeHandle(ref, () => target.current!, []);
  const [activeFamily, setActiveFamily] = useState<string>();
  useEffect(() => {
    if (!family || !selected || !target.current) return;
    return whenNameVisible(target.current, () => {
      registerFont(selected);
      setActiveFamily(family);
    });
  }, [family, selected]);
  const nameEffect = user?.cosmetics?.find((c) => c.slot === "name_fx");
  const effect = nameEffect?.id.replace("name.", "");
  const particleClass = effect && particleClasses[effect];
  const pixel = nameEffect && pixelCollection(nameEffect.id);
  return (
    <span
      {...props}
      ref={target}
      className={effect ? `relative ${nameClasses[effect] ?? ""} ${className ?? ""}`.trim() : className}
      data-name-fx={effect}
      data-name-palette={nameEffect?.options.color}
      style={
        family && family === activeFamily
          ? { fontSizeAdjust: "from-font", ...style, fontFamily: `"${family}", var(--font-body, sans-serif)` }
          : style
      }
    >
      {resolve ? (
        <Suspense fallback={text}>
          <ResolvedUsername name={text} />
        </Suspense>
      ) : pixel && text ? (
        <>
          {Array.from(text).map((letter, index) => (
            <span
              className="cos-pixel-letter relative inline-block"
              key={index}
              style={{ "--letter": index % 14 } as import("react").CSSProperties}
            >
              <span className="inline-block">{letter}</span>
              <i className="absolute inset-[30%_10%] bg-(--pixel-color) opacity-0" aria-hidden="true" />
            </span>
          ))}
          <span className="cos-pixel-name ms-[0.22em] inline-block size-[0.85em] align-[-0.03em]">
            <PixelSprite art={pixel} part="name" />
          </span>
        </>
      ) : (nameEffect?.id === "name.bounce" ||
          nameEffect?.id === "name.cascade" ||
          nameEffect?.id === "name.jelly" ||
          nameEffect?.id === "name.marquee") &&
        text ? (
        <>
          {Array.from(text).map((letter, i) => (
            <span
              className="inline-block whitespace-pre"
              key={i}
              style={{ "--letter": i } as import("react").CSSProperties}
            >
              {letter}
            </span>
          ))}
        </>
      ) : nameEffect?.id === "name.decrypt" && text ? (
        <>
          <span className="cos-decrypt-real relative">{text}</span>
          <span
            className="cos-decrypt-scramble pointer-events-none absolute inset-[0px] opacity-0 whitespace-pre select-none"
            aria-hidden="true"
          >
            {scrambled(text)}
          </span>
        </>
      ) : nameEffect?.id === "name.eq" ? (
        <>
          {text}
          <span
            className="cos-eq pointer-events-none absolute start-[0px] bottom-[-0.3em] hidden h-[0.28em] w-full gap-[3px] [.hero-name_&]:flex"
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4, 5, 6, 7].map((bar) => (
              <i
                className="origin-bottom flex-1 bg-site-link [transform:scaleY(0.5)]"
                key={bar}
                style={{ "--bar-index": bar } as import("react").CSSProperties}
              />
            ))}
          </span>
        </>
      ) : (
        text
      )}
      {text && particleClass && (
        <span
          className="cos-name-particles pointer-events-none absolute inset-[0px] hidden [-webkit-text-fill-color:currentColor] [.hero-name_&]:block"
          aria-hidden="true"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <i
              className={`absolute left-[calc(5%+var(--particle)*11%)] opacity-65 [animation-play-state:paused]
                ${effect === "fire" ? "" : "top-[calc(15%+mod(var(--particle)*37,70)*1%)]"} ${particleClass}`}
              key={i}
              style={{ "--particle": i } as import("react").CSSProperties}
            />
          ))}
        </span>
      )}
    </span>
  );
}
