import { expect, test } from "bun:test";
import { loadImage } from "@napi-rs/canvas";
import { LIGHT_PALETTE, MASCOT_HEIGHT, MASCOT_WIDTH } from "../shared/mascot";
import { mascotRoutes, parseMascotColors, renderMascot } from "./mascot";

const request = (query = "") => new Request(`https://sonosphere.test/mascot.webp${query}`);

test("parses four opaque hex colors", () => {
  expect(parseMascotColors("3060d0-2233d0-6aa8e8-ffcf33")).toEqual(LIGHT_PALETTE);
  expect(parseMascotColors("ABCDEF-000000-ffffff-123456")).toEqual({
    hair: "#abcdef",
    clothes: "#000000",
    highlight: "#ffffff",
    gold: "#123456",
  });
});

test("rejects missing, short and non-hex colors", () => {
  for (const value of [
    null,
    "",
    "3060d0",
    "3060d0-2233d0-6aa8e8",
    "3060d0-2233d0-6aa8e8-ffcf3",
    "red-2233d0-6aa8e8-ffcf33",
  ])
    expect(parseMascotColors(value)).toBeNull();
});

test("renders the mascot at its source size", async () => {
  const bytes = await renderMascot(LIGHT_PALETTE);
  expect([...bytes.subarray(0, 4)]).toEqual([82, 73, 70, 70]);
  const image = await loadImage(Buffer.from(bytes));
  expect({ width: image.width, height: image.height }).toEqual({ width: MASCOT_WIDTH, height: MASCOT_HEIGHT });
});

test("caches each palette and distinguishes different ones", async () => {
  const first = await renderMascot(LIGHT_PALETTE);
  const second = await renderMascot(LIGHT_PALETTE);
  expect(second).toBe(first);
  const custom = await renderMascot({
    hair: "#08090b",
    clothes: "#141518",
    highlight: "#ffcf33",
    gold: "#ffcf33",
  });
  expect(custom).not.toEqual(first);
});

test("serves an immutable webp for the default palette", async () => {
  const response = await mascotRoutes["/mascot.webp"](request());
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/webp");
  expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("public, max-age=31536000");
  expect(response.headers.get("cdn-cache-control")).toBe("public, max-age=31536000");
  expect(response.headers.get("etag")).toStartWith('W/"');
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect([...bytes.subarray(8, 12)]).toEqual([87, 69, 66, 80]);
});

test("answers a matching validator without rendering again", async () => {
  const first = await mascotRoutes["/mascot.webp"](request("?colors=08090b-141518-ffcf33-ffcf33"));
  const etag = first.headers.get("etag");
  expect(etag).toBeTruthy();
  const second = await mascotRoutes["/mascot.webp"](
    new Request("https://sonosphere.test/mascot.webp?colors=08090b-141518-ffcf33-ffcf33", {
      headers: { "If-None-Match": etag! },
    })
  );
  expect(second.status).toBe(304);
  expect(second.headers.get("etag")).toBe(etag);
  expect(await second.text()).toBe("");
});

test("serves custom colors from the query", async () => {
  const response = await mascotRoutes["/mascot.webp"](request("?colors=08090b-141518-ffcf33-ffcf33"));
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/webp");
});

test("rejects invalid colors without caching the error", async () => {
  const response = await mascotRoutes["/mascot.webp"](request("?colors=red"));
  expect(response.status).toBe(400);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
