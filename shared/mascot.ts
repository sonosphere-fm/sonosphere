export type MascotPalette = { hair: string; clothes: string; highlight: string; gold: string };

export const MASCOT_WIDTH = 439;
export const MASCOT_HEIGHT = 567;
export const MASCOT_PLACEHOLDER = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${MASCOT_WIDTH}' height='${MASCOT_HEIGHT}'/%3E`;

export const LIGHT_PALETTE: MascotPalette = {
  hair: "#3060d0",
  clothes: "#2233d0",
  highlight: "#6aa8e8",
  gold: "#ffcf33",
};

type Rgb = [number, number, number];
type Hsl = { h: number; s: number; l: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const wrapHue = (hue: number) => ((hue % 360) + 360) % 360;

function parseHex(value: string): Rgb {
  const hex = value.trim().replace(/^#/, "");
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb
    .map((channel) =>
      Math.round(clamp(channel, 0, 255))
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;
}

function rgbToHsl([r, g, b]: Rgb): Hsl {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (delta) {
    s = delta / (1 - Math.abs(2 * l - 1));
    h =
      max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
    h *= 60;
  }
  return { h: wrapHue(h), s: s * 100, l: l * 100 };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hue = wrapHue(h);
  const saturation = clamp(s, 0, 100) / 100;
  const lightness = clamp(l, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const [r, g, b] =
    hue < 60
      ? [chroma, x, 0]
      : hue < 120
        ? [x, chroma, 0]
        : hue < 180
          ? [0, chroma, x]
          : hue < 240
            ? [0, x, chroma]
            : hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function adjust(hex: string, change: Partial<Record<keyof Hsl, (value: number) => number>>): string {
  const hsl = rgbToHsl(parseHex(hex));
  return toHex(
    hslToRgb({
      h: change.h ? change.h(hsl.h) : hsl.h,
      s: change.s ? change.s(hsl.s) : hsl.s,
      l: change.l ? change.l(hsl.l) : hsl.l,
    })
  );
}

function lighten(hex: string): string {
  return adjust(hex, { s: (s) => Math.max(s, 60), l: (l) => Math.max(l, 68) });
}

export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits = hex[1]!.length === 3 ? [...hex[1]!].map((digit) => digit + digit).join("") : hex[1]!;
    return `#${digits.toLowerCase()}`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return toHex([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]);
  return null;
}

export function derivePalette(
  hairColor: string | null | undefined,
  clothesColor: string | null | undefined,
  highlightColor: string | null | undefined,
  goldColor: string | null | undefined
): MascotPalette {
  const hair = normalizeHex(hairColor) ?? "#17150f";
  const clothes = normalizeHex(clothesColor) ?? adjust(hair, { l: (l) => l * 0.55 });
  const highlight = normalizeHex(highlightColor) ?? lighten(hair);
  const gold = normalizeHex(goldColor) ?? "#ffcf33";
  return { hair, clothes, highlight, gold };
}

export const paletteKey = (palette: MascotPalette) =>
  `${palette.hair}|${palette.clothes}|${palette.highlight}|${palette.gold}`;

const RELEASE = process.env.NODE_ENV === "production" ? process.env.SENTRY_RELEASE : undefined;

export function mascotUrl(palette?: MascotPalette | null): string {
  const params = new URLSearchParams();
  if (palette && paletteKey(palette) !== paletteKey(LIGHT_PALETTE))
    params.set(
      "colors",
      [palette.hair, palette.clothes, palette.highlight, palette.gold].map((color) => color.replace(/^#/, "")).join("-")
    );
  if (RELEASE) params.set("v", RELEASE);
  const query = params.toString();
  return `/mascot.webp${query ? `?${query}` : ""}`;
}
