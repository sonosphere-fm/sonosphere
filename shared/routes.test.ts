import { expect, test } from "bun:test";
import { artistUrl, qs } from "./paths";
import { apiFor, routeEntryFor } from "./routes";

const api = (url: string) => {
  const { pathname, searchParams } = new URL(url, "https://sonosphere.test");
  return apiFor(pathname, searchParams);
};

test("names the first request of each page", () => {
  expect(api("/")).toBe("/home");
  for (const name of ["AC/DC", "C++", "100% Pure", "Simon & Garfunkel", "宇多田ヒカル"])
    expect(api(`${artistUrl(name)}/+tracks`)).toBe(`/artist${qs({ name })}`);
  expect(api("/music/Radiohead/OK+Computer")).toBe("/album?artist=Radiohead&album=OK+Computer");
  expect(api("/music/Radiohead/_/Airbag")).toBe("/track?artist=Radiohead&track=Airbag");
  expect(api("/user/Foo/library")).toBe("/user?name=Foo&core=1");
  expect(api("/settings")).toBeNull();
});

test("names chart and leaderboard requests only for the views that make them", () => {
  expect(api("/charts")).toBe("/charts/overview?period=overall");
  expect(api("/music?period=7day")).toBe("/charts/overview?period=7day");
  expect(api("/charts?kind=tracks")).toBeNull();
  expect(api("/charts/maker")).toBeNull();
  expect(api("/leaderboards")).toBe("/leaderboard?period=7day");
  expect(api("/leaderboards?period=bogus")).toBe("/leaderboard?period=7day");
  expect(api("/leaderboards/hours")).toBeNull();
});

test("names the search request with the type and page the results use", () => {
  expect(api("/search?q=moon+safari")).toBe("/search?q=moon+safari&type=all&page=1");
  expect(api("/search?q=moon&page=3")).toBe("/search?q=moon&type=all&page=1");
  expect(api("/search?q=moon&type=tracks&page=3")).toBe("/search?q=moon&type=tracks&page=3");
  expect(api("/search")).toBeNull();
});

test("maps addresses to page modules", () => {
  expect(routeEntryFor("/")).toBe("music/home");
  expect(routeEntryFor("/music/Radiohead/+albums")).toBe("music/artist");
  expect(routeEntryFor("/user/Foo/full-orbit")).toBe("orbit");
  expect(routeEntryFor("/constructor")).toBeUndefined();
});
