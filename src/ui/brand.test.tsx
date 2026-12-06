import { expect, test } from "bun:test";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import master from "../../brand/logo-on-blue.svg" with { type: "text" };
import { Lockup, Mark } from "./brand";

test("the decorative planet has a shaded rear ring and a separate front ring", () => {
  const $ = load(renderToStaticMarkup(<Mark />));
  const svg = $("svg");
  expect(svg.attr("class")).toBe("brand-mark");
  expect(svg.attr("viewBox")).toBe("0 0 40 40");
  expect(svg.attr("aria-hidden")).toBe("true");
  expect(svg.attr("fill")).toBe("currentColor");
  expect(svg.find("circle[fill='currentColor']").attr("r")).toBe("11");
  const gradient = svg.find("stop").parent();
  expect(gradient.find("stop").length).toBe(5);
  expect(svg.find(`path[stroke="url(#${gradient.attr("id")})"]`).attr("d")).toContain("0 0 1 38.5");
  expect(svg.find('path[stroke="currentColor"]').attr("d")).toContain("0 0 0 38.5");
});

test("lockup combines the mark with the wordmark and accepts a custom class", () => {
  const $ = load(renderToStaticMarkup(<Lockup className="hero-brand" />));
  const svg = $("svg");
  expect(svg.attr("class")).toBe("hero-brand");
  expect(svg.attr("viewBox")).toBe("0 0 6076 935");
  expect(svg.find("stop").parent().length).toBe(1);
  expect(svg.children("path").attr("d")).toBe(load(master)("svg > path").attr("d"));
});

test("each logo resolves its own shading and cutouts when several share a page", () => {
  const $ = load(
    renderToStaticMarkup(
      <>
        <Lockup />
        <Mark />
        <Mark />
      </>
    )
  );
  const ids = $("[id]")
    .map((_, el) => el.attribs.id)
    .get();
  expect(new Set(ids).size).toBe(ids.length);
  for (const svg of $("svg")) {
    for (const attribute of ["stroke", "mask"]) {
      for (const el of $(svg).find(`[${attribute}^="url"]`)) {
        expect($(svg).find(`[id="${el.attribs[attribute].slice(5, -1)}"]`).length).toBe(1);
      }
    }
  }
});
