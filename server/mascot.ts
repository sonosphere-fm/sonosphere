import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { LIGHT_PALETTE, MASCOT_HEIGHT, MASCOT_WIDTH, paletteKey, type MascotPalette } from "../shared/mascot";
import { notModified, weakEtag } from "./etag";
import { ipNetwork, ipOf } from "./ip-network";
import { hits } from "./kv";

type Rgb = [number, number, number];
type Ramp = [number, Rgb][];
type RecolorLayer = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  brightness: Uint8Array;
  role: Uint8Array;
  blue: Uint8Array;
};
type Assets = {
  l3: RecolorLayer;
  l4: RecolorLayer;
  l5: RecolorLayer;
  l6: Image;
  l7: Image;
  l8: Image;
};

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const CACHE_LIMIT = 64;
const MAX_RENDERING = 2;
const MAX_WAITING = 8;
const ASSETS = new URL(process.env.NODE_ENV === "production" ? "../dist/mascot/" : "../brand/sonia/", import.meta.url);
const COLORS = /^[0-9a-f]{6}(?:-[0-9a-f]{6}){3}$/i;
const IMMUTABLE = "public, max-age=31536000, immutable";
const EDGE_IMMUTABLE = "public, max-age=31536000";
const VERSION = process.env.SENTRY_RELEASE ?? "";

export class MascotBusy extends Error {}

let rendering = 0;
const waiting: (() => void)[] = [];

async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (rendering < MAX_RENDERING) rendering++;
  else {
    if (waiting.length >= MAX_WAITING) throw new MascotBusy();
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else rendering--;
  }
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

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

function parseHex(value: string): Rgb {
  const hex = value.trim().replace(/^#/, "");
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as Rgb;
}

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

function readPixels(image: Image): Uint8ClampedArray {
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height).data;
}

function recolorSource(image: Image, map: Image): RecolorLayer {
  const pixels = readPixels(image);
  const mapPixels = readPixels(map);
  const count = image.width * image.height;
  const brightness = new Uint8Array(count);
  const role = new Uint8Array(count);
  const blue = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    brightness[i] = mapPixels[i * 4]!;
    role[i] = Math.min(2, Math.round(mapPixels[i * 4 + 1]! / 85));
    blue[i] = mapPixels[i * 4 + 2]!;
  }
  return { width: image.width, height: image.height, pixels, brightness, role, blue };
}

function recolorLayer(layer: RecolorLayer, luts: [Float32Array, Float32Array, Float32Array]): Canvas {
  const canvas = createCanvas(layer.width, layer.height);
  const context = canvas.getContext("2d");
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

function drawFixed(context: SKRSContext2D, image: Image, mode: "overlay" | "source-over") {
  context.globalCompositeOperation = mode;
  context.globalAlpha = 1;
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}

// Clip the white highlight layer to the character so transparent edges do not glow.
function drawSoftLight(context: SKRSContext2D, canvas: Canvas, image: Image) {
  const mask = createCanvas(MASCOT_WIDTH, MASCOT_HEIGHT);
  mask.getContext("2d").drawImage(canvas, 0, 0);
  const highlight = createCanvas(MASCOT_WIDTH, MASCOT_HEIGHT);
  const highlightContext = highlight.getContext("2d");
  highlightContext.drawImage(image, 0, 0);
  highlightContext.globalCompositeOperation = "destination-in";
  highlightContext.drawImage(mask, 0, 0);
  context.globalCompositeOperation = "soft-light";
  context.drawImage(highlight, 0, 0);
  context.globalCompositeOperation = "source-over";
}

async function imageFile(name: string): Promise<Image> {
  const bytes = await Bun.file(new URL(`${name}.webp`, ASSETS)).arrayBuffer();
  return loadImage(Buffer.from(bytes));
}

let assets: Promise<Assets> | null = null;

function loadAssets(): Promise<Assets> {
  assets ??= Promise.all([
    imageFile("l3"),
    imageFile("l3d"),
    imageFile("l4"),
    imageFile("l4d"),
    imageFile("l5"),
    imageFile("l5d"),
    imageFile("l6"),
    imageFile("l7"),
    imageFile("l8"),
  ])
    .then(([l3, l3d, l4, l4d, l5, l5d, l6, l7, l8]) => ({
      l3: recolorSource(l3, l3d),
      l4: recolorSource(l4, l4d),
      l5: recolorSource(l5, l5d),
      l6,
      l7,
      l8,
    }))
    .catch((error) => {
      assets = null;
      throw error;
    });
  return assets;
}

const images = new Map<string, Uint8Array<ArrayBuffer>>();
const pending = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

async function paint(palette: MascotPalette): Promise<Uint8Array<ArrayBuffer>> {
  const luts = buildLuts(palette);
  const source = await loadAssets();
  const canvas = createCanvas(MASCOT_WIDTH, MASCOT_HEIGHT);
  const context = canvas.getContext("2d");
  context.drawImage(recolorLayer(source.l3, luts.flat), 0, 0);
  context.drawImage(recolorLayer(source.l4, luts.fx), 0, 0);
  context.drawImage(recolorLayer(source.l5, luts.fx), 0, 0);
  drawFixed(context, source.l6, "overlay");
  drawFixed(context, source.l7, "source-over");
  drawSoftLight(context, canvas, source.l8);
  const encoded = await canvas.encode("webp", 95);
  const bytes = new Uint8Array(encoded.byteLength);
  bytes.set(encoded);
  return bytes;
}

export async function renderMascot(palette: MascotPalette): Promise<Uint8Array<ArrayBuffer>> {
  const key = paletteKey(palette);
  const cached = images.get(key);
  if (cached) {
    images.delete(key);
    images.set(key, cached);
    return cached;
  }
  let work = pending.get(key);
  if (!work) {
    work = slot(() => paint(palette)).finally(() => pending.delete(key));
    pending.set(key, work);
  }
  const bytes = await work;
  images.set(key, bytes);
  if (images.size > CACHE_LIMIT) {
    const oldest = images.keys().next().value;
    if (oldest !== undefined) images.delete(oldest);
  }
  return bytes;
}

export function parseMascotColors(value: string | null): MascotPalette | null {
  if (!value || !COLORS.test(value)) return null;
  const [hair, clothes, highlight, gold] = value.split("-").map((color) => `#${color.toLowerCase()}`);
  return { hair: hair!, clothes: clothes!, highlight: highlight!, gold: gold! };
}

async function mascot(req: Request): Promise<Response> {
  const colors = new URL(req.url).searchParams.get("colors");
  const palette = colors === null ? LIGHT_PALETTE : parseMascotColors(colors);
  if (!palette) return new Response("Invalid colors", { status: 400, headers: { "Cache-Control": "no-store" } });
  const etag = weakEtag(`${paletteKey(palette)}|${VERSION}`);
  const headers = {
    "Content-Type": "image/webp",
    "Cache-Control": IMMUTABLE,
    "Cloudflare-CDN-Cache-Control": EDGE_IMMUTABLE,
    "CDN-Cache-Control": EDGE_IMMUTABLE,
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  };
  const cached = notModified(req, etag, headers);
  if (cached) return cached;
  const key = paletteKey(palette);
  if (!images.has(key) && !pending.has(key)) {
    const wait = await hits(`mascot:${ipNetwork(ipOf(req))}`, 8, 60);
    if (wait)
      return new Response(null, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(wait) } });
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await renderMascot(palette);
  } catch (error) {
    if (!(error instanceof MascotBusy)) throw error;
    return new Response("Mascot is busy", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "1" },
    });
  }
  return new Response(bytes, {
    headers: { ...headers, "Content-Length": String(bytes.byteLength) },
  });
}

export const mascotRoutes = { "/mascot.webp": mascot };
