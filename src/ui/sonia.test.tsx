import { expect, test } from "bun:test";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { Mascot } from "./sonia";
import { derivePalette, LIGHT_PALETTE } from "./sonia-render";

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

test("server markup keeps a still mascot until the canvas can follow the palette", () => {
  const $ = load(renderToStaticMarkup(<Mascot />));
  expect($("img.mascot").attr("src")).toContain(".webp");
  expect($("canvas.mascot").attr("style")).toContain("display:none");
});
