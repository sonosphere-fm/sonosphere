import l3 from "../../brand/sonia/l3.webp";
import l3d from "../../brand/sonia/l3d.webp";
import l4 from "../../brand/sonia/l4.webp";
import l4d from "../../brand/sonia/l4d.webp";
import l5 from "../../brand/sonia/l5.webp";
import l5d from "../../brand/sonia/l5d.webp";
import l6 from "../../brand/sonia/l6.webp";
import l7 from "../../brand/sonia/l7.webp";
import l8 from "../../brand/sonia/l8.webp";

export const MASCOT_WIDTH = 439;
export const MASCOT_HEIGHT = 567;

type Rgb = [number, number, number];
type Ramp = [number, Rgb][];
type Hsl = { h: number; s: number; l: number };

export type MascotPalette = { hair: string; clothes: string; highlight: string; gold: string };

export const LIGHT_PALETTE: MascotPalette = {
  hair: "#3060d0",
  clothes: "#2233d0",
  highlight: "#6aa8e8",
  gold: "#ffcf33",
};

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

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

function normalizeColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits = hex[1]!.length === 3 ? [...hex[1]!].map((digit) => digit + digit).join("") : hex[1]!;
    return `#${digits.toLowerCase()}`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return toHex([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]);
  if (typeof document === "undefined") return null;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.fillStyle = "#000";
  context.fillStyle = text;
  const resolved = String(context.fillStyle);
  const normalized = /^#([0-9a-f]{6})$/i.exec(resolved);
  return normalized ? `#${normalized[1]!.toLowerCase()}` : null;
}

export function derivePalette(
  hairColor: string | null | undefined,
  clothesColor: string | null | undefined,
  highlightColor: string | null | undefined,
  goldColor: string | null | undefined
): MascotPalette {
  const hair = normalizeColor(hairColor) ?? "#17150f";
  const clothes = normalizeColor(clothesColor) ?? adjust(hair, { l: (l) => l * 0.55 });
  const highlight = normalizeColor(highlightColor) ?? lighten(hair);
  const gold = normalizeColor(goldColor) ?? "#ffcf33";
  return { hair, clothes, highlight, gold };
}

function themeColor(name: string, scope: Element): string | null {
  if (!scope.isConnected) return null;
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  scope.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return normalizeColor(color);
}

function prefersDark(scope: Element): boolean {
  const scheme = getComputedStyle(scope).colorScheme;
  if (scheme === "dark") return true;
  if (scheme === "light") return false;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}

export function readPalette(scope?: Element | null): MascotPalette {
  const host = scope ?? document.body;
  const sun = themeColor("--sun", host);
  const custom = document.documentElement.dataset.profileShell === "custom";
  if (!custom && !prefersDark(host)) return { ...LIGHT_PALETTE, gold: normalizeColor(sun) ?? LIGHT_PALETTE.gold };
  return derivePalette(themeColor("--black", host), themeColor("--panel", host), sun, sun);
}

const mix = (a: Rgb, b: Rgb, amount: number): Rgb => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount,
];

const darken = (color: Rgb, amount: number) => mix(color, BLACK, amount);

const smoothstep = (value: number, low: number, high: number) => {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};

function interpolate(ramp: Ramp, value: number): Rgb {
  if (value <= ramp[0]![0]) return ramp[0]![1];
  for (let i = 1; i < ramp.length; i++) {
    const [stop, color] = ramp[i]!;
    if (value <= stop) {
      const [previousStop, previousColor] = ramp[i - 1]!;
      return mix(previousColor, color, (value - previousStop) / (stop - previousStop));
    }
  }
  return ramp[ramp.length - 1]![1];
}

function table(read: (value: number) => Rgb): Float32Array {
  const lut = new Float32Array(256 * 3);
  for (let value = 0; value < 256; value++) {
    const color = read(value);
    lut[value * 3] = color[0];
    lut[value * 3 + 1] = color[1];
    lut[value * 3 + 2] = color[2];
  }
  return lut;
}

function buildLuts(palette: MascotPalette): {
  flat: [Float32Array, Float32Array, Float32Array];
  fx: [Float32Array, Float32Array, Float32Array];
} {
  const hair = parseHex(palette.hair);
  const clothes = parseHex(palette.clothes);
  const highlight = parseHex(palette.highlight);
  const gold = parseHex(palette.gold);
  const hairRamp: Ramp = [
    [0, darken(hair, 0.85)],
    [30, darken(hair, 0.75)],
    [60, darken(hair, 0.45)],
    [94, hair],
    [125, mix(hair, WHITE, 0.15)],
    [160, mix(hair, WHITE, 0.3)],
    [255, mix(hair, WHITE, 0.5)],
  ];
  const clothesRamp: Ramp = [
    [0, darken(clothes, 0.7)],
    [30, darken(clothes, 0.5)],
    [56, clothes],
    [80, mix(clothes, WHITE, 0.1)],
    [120, mix(clothes, WHITE, 0.2)],
    [255, mix(clothes, WHITE, 0.4)],
  ];
  const goldRamp: Ramp = [
    [0, darken(gold, 0.7)],
    [40, darken(gold, 0.5)],
    [80, gold],
    [130, mix(gold, WHITE, 0.18)],
    [190, mix(gold, WHITE, 0.35)],
    [255, mix(gold, WHITE, 0.55)],
  ];
  const shade = (color: Rgb): Ramp => [
    [0, darken(color, 0.8)],
    [42, darken(color, 0.5)],
    [71, darken(color, 0.42)],
    [105, darken(color, 0.22)],
    [255, darken(color, 0.22)],
  ];
  const fx = (color: Rgb, accent: Rgb) => {
    const ramp = shade(color);
    const accentDark = darken(accent, 0.1);
    const accentLight = mix(accent, WHITE, 0.35);
    return table((value) =>
      mix(
        interpolate(ramp, value),
        mix(accentDark, accentLight, smoothstep(value, 135, 195)),
        smoothstep(value, 100, 135)
      )
    );
  };
  return {
    flat: [
      table((value) => interpolate(hairRamp, value)),
      table((value) => interpolate(clothesRamp, value)),
      table((value) => interpolate(goldRamp, value)),
    ],
    fx: [fx(hair, highlight), fx(clothes, highlight), fx(gold, gold)],
  };
}

type RecolorLayer = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  brightness: Uint8Array;
  role: Uint8Array;
  blue: Uint8Array;
};

type LayerSet = {
  l3: RecolorLayer;
  l4: RecolorLayer;
  l5: RecolorLayer;
  l6: HTMLImageElement;
  l7: HTMLImageElement;
  l8: HTMLImageElement;
};

function readPixels(image: HTMLImageElement): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas is unavailable");
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

async function recolorSource(src: string, map: string): Promise<RecolorLayer> {
  const [image, mapImage] = await Promise.all([loadImage(src), loadImage(map)]);
  const pixels = readPixels(image);
  const mapPixels = readPixels(mapImage);
  const count = pixels.width * pixels.height;
  const brightness = new Uint8Array(count);
  const role = new Uint8Array(count);
  const blue = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    brightness[i] = mapPixels.data[i * 4]!;
    role[i] = Math.min(2, Math.round(mapPixels.data[i * 4 + 1]! / 85));
    blue[i] = mapPixels.data[i * 4 + 2]!;
  }
  return { width: pixels.width, height: pixels.height, pixels: pixels.data, brightness, role, blue };
}

let layers: Promise<LayerSet> | null = null;

function loadLayers(): Promise<LayerSet> {
  layers ??= Promise.all([
    recolorSource(l3, l3d),
    recolorSource(l4, l4d),
    recolorSource(l5, l5d),
    loadImage(l6),
    loadImage(l7),
    loadImage(l8),
  ])
    .then(([flat, shading, highlights, shadow, line, light]) => ({
      l3: flat,
      l4: shading,
      l5: highlights,
      l6: shadow,
      l7: line,
      l8: light,
    }))
    .catch((error) => {
      layers = null;
      throw error;
    });
  return layers;
}

function recolorLayer(layer: RecolorLayer, luts: [Float32Array, Float32Array, Float32Array]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = layer.width;
  canvas.height = layer.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas is unavailable");
  const output = context.createImageData(layer.width, layer.height);
  const source = layer.pixels;
  const target = output.data;
  for (let i = 0; i < layer.brightness.length; i++) {
    const offset = i * 4;
    const weight = layer.blue[i]! / 255;
    if (weight === 0) {
      target[offset] = source[offset]!;
      target[offset + 1] = source[offset + 1]!;
      target[offset + 2] = source[offset + 2]!;
      target[offset + 3] = source[offset + 3]!;
      continue;
    }
    const lut = luts[layer.role[i]!]!;
    const index = layer.brightness[i]! * 3;
    const remainder = 1 - weight;
    target[offset] = source[offset]! * remainder + lut[index]! * weight;
    target[offset + 1] = source[offset + 1]! * remainder + lut[index + 1]! * weight;
    target[offset + 2] = source[offset + 2]! * remainder + lut[index + 2]! * weight;
    target[offset + 3] = source[offset + 3]!;
  }
  context.putImageData(output, 0, 0);
  return canvas;
}

type PaintedLayers = { l3: HTMLCanvasElement; l4: HTMLCanvasElement; l5: HTMLCanvasElement };

const painted = new Map<string, PaintedLayers>();
const CACHE_LIMIT = 4;
const paletteKey = (palette: MascotPalette) =>
  `${palette.hair}|${palette.clothes}|${palette.highlight}|${palette.gold}`;

async function paintedLayers(palette: MascotPalette): Promise<PaintedLayers> {
  const key = paletteKey(palette);
  const cached = painted.get(key);
  if (cached) return cached;
  const luts = buildLuts(palette);
  const source = await loadLayers();
  const layers = {
    l3: recolorLayer(source.l3, luts.flat),
    l4: recolorLayer(source.l4, luts.fx),
    l5: recolorLayer(source.l5, luts.fx),
  };
  painted.set(key, layers);
  if (painted.size > CACHE_LIMIT) painted.delete(painted.keys().next().value!);
  return layers;
}

function drawFixed(context: CanvasRenderingContext2D, image: HTMLImageElement, mode: GlobalCompositeOperation) {
  context.globalCompositeOperation = mode;
  context.globalAlpha = 1;
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}

export async function paintMascot(canvas: HTMLCanvasElement, palette: MascotPalette): Promise<void> {
  canvas.width = MASCOT_WIDTH;
  canvas.height = MASCOT_HEIGHT;
  const layers = await paintedLayers(palette);
  const context = canvas.getContext("2d");
  if (!context) return;
  const source = await loadLayers();
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.clearRect(0, 0, MASCOT_WIDTH, MASCOT_HEIGHT);
  context.drawImage(layers.l3, 0, 0);
  context.drawImage(layers.l4, 0, 0);
  context.drawImage(layers.l5, 0, 0);
  drawFixed(context, source.l6, "overlay");
  drawFixed(context, source.l7, "source-over");
  drawFixed(context, source.l8, "soft-light");
}
