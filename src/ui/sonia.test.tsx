import { expect, test } from "bun:test";
import { act } from "react";
import { load } from "cheerio";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { Mascot } from "./sonia";
import { derivePalette, LIGHT_PALETTE, MASCOT_PLACEHOLDER, mascotUrl } from "../../shared/mascot";
import { readPalette } from "./sonia-palette";
import { setupDom, teardownDom } from "./test-dom";

test("keeps the original mascot palette for light mode", () => {
  expect(LIGHT_PALETTE).toEqual({
    hair: "#3060d0",
    clothes: "#2233d0",
    highlight: "#6aa8e8",
    gold: "#ffcf33",
  });
});

test("uses the page's ink, surface, sun and gold colors", () => {
  expect(derivePalette("#08090b", "#141518", "#ffcf33", "#ffcf33")).toEqual({
    hair: "#08090b",
    clothes: "#141518",
    highlight: "#ffcf33",
    gold: "#ffcf33",
  });
});

test("derives explicit page colors", () => {
  expect(derivePalette("#17150f", "#ece7db", "#ffcf33", "#ffcf33")).toEqual({
    hair: "#17150f",
    clothes: "#ece7db",
    highlight: "#ffcf33",
    gold: "#ffcf33",
  });
});

test("falls back to the site ink when the page palette is missing", () => {
  expect(derivePalette(null, null, null, null)).toEqual({
    hair: "#17150f",
    clothes: "#0d0c08",
    highlight: "#dec67c",
    gold: "#ffcf33",
  });
});

test("uses the cached server image for the default palette", () => {
  expect(mascotUrl()).toBe("/mascot.webp");
  expect(mascotUrl(LIGHT_PALETTE)).toBe("/mascot.webp");
});

test("encodes custom colors in the cached server image URL", () => {
  expect(mascotUrl(derivePalette("#08090b", "#141518", "#ffcf33", "#ffcf33"))).toBe(
    "/mascot.webp?colors=08090b-141518-ffcf33-ffcf33"
  );
});

test("server markup uses a blank placeholder until the palette is ready", () => {
  const $ = load(renderToStaticMarkup(<Mascot />));
  expect($("img.mascot").attr("src")).toBe(MASCOT_PLACEHOLDER);
  expect($("img.mascot").attr("width")).toBe("439");
  expect($("img.mascot").attr("height")).toBe("567");
  expect($("canvas.mascot")).toHaveLength(0);
});

test("loads the image after reading the palette", async () => {
  const { document } = setupDom();
  let root: Root | null = null;
  try {
    document.documentElement.dataset.profileShell = "custom";
    const colors: Record<string, string> = {
      "--black": "#112233",
      "--panel": "#445566",
      "--sun": "#778899",
    };
    Object.defineProperty(globalThis, "getComputedStyle", {
      configurable: true,
      value: (element: Element) => {
        const probe = element as HTMLElement;
        const name = /^var\((--[^)]+)\)$/.exec(probe.style?.color ?? "")?.[1];
        return { color: (name && colors[name]) || "rgb(0, 0, 0)", colorScheme: "light" };
      },
    });
    root = createRoot(document.getElementById("root")!);
    await act(async () => root!.render(<Mascot />));
    expect(document.querySelector("img.mascot")?.getAttribute("src")).toBe(
      "/mascot.webp?colors=112233-445566-778899-778899"
    );
  } finally {
    await act(async () => root?.unmount());
    teardownDom();
  }
});

test("reads the palette from a scoped profile theme", () => {
  const { document } = setupDom();
  try {
    document.documentElement.dataset.profileShell = "default";
    const profile = document.createElement("div");
    profile.className = "profile-theme";
    profile.dataset.profileAccent = "custom";
    const scope = document.createElement("div");
    profile.append(scope);
    document.body.append(profile);
    const colors: Record<string, string> = {
      "--black": "#112233",
      "--panel": "#445566",
      "--sun": "#778899",
    };
    Object.defineProperty(globalThis, "getComputedStyle", {
      configurable: true,
      value: (element: Element) => {
        const probe = element as HTMLElement;
        const name = /^var\((--[^)]+)\)$/.exec(probe.style?.color ?? "")?.[1];
        return { color: (name && colors[name]) || "rgb(0, 0, 0)", colorScheme: "light" };
      },
    });
    expect(readPalette(scope)).toEqual({
      hair: "#112233",
      clothes: "#445566",
      highlight: "#778899",
      gold: "#778899",
    });
  } finally {
    teardownDom();
  }
});
