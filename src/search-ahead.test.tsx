import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { searchApi } from "../shared/routes";
import { cancelPrefetch, prefetch } from "./lib";
import { useSearchAhead } from "./search-ahead";
import { setupDom, teardownDom } from "./ui/test-dom";

let root: Root;
let fetchMock: ReturnType<typeof spyOn>;
let signals: Map<string, AbortSignal>;

function Field({ draft, shown }: { draft: string; shown?: string }) {
  useSearchAhead(draft, shown);
  return null;
}

const type = (draft: string, shown?: string) => act(async () => root.render(<Field draft={draft} shown={shown} />));
const pause = () => act(async () => void (await Bun.sleep(350)));
const asked = () => [...signals.keys()];

beforeEach(() => {
  const { document } = setupDom();
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://sonosphere.fm", href: "https://sonosphere.fm/", host: "sonosphere.fm" },
  });
  root = createRoot(document.getElementById("root")!);
  signals = new Map();
  fetchMock = spyOn(globalThis, "fetch").mockImplementation(((url: string, init: RequestInit) => {
    signals.set(url, init.signal!);
    return new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))));
  }) as never);
});

afterEach(async () => {
  await act(async () => root.unmount());
  for (const url of asked()) cancelPrefetch(url.slice("/api".length));
  fetchMock.mockRestore();
  teardownDom();
});

test("searches once typing pauses, not on every key", async () => {
  await type("mo");
  await type("moon s");
  await type("moon safari ");
  expect(asked()).toEqual([]);
  await pause();
  expect(asked()).toEqual([`/api${searchApi("moon safari")}`]);
});

test("drops a search the next word replaces but keeps the one being opened", async () => {
  await type("glass");
  await pause();
  await type("glass animals");
  expect(signals.get(`/api${searchApi("glass")}`)!.aborted).toBe(true);
  await pause();
  await type("");
  expect(signals.get(`/api${searchApi("glass animals")}`)!.aborted).toBe(false);
});

test("skips single letters and the results already on screen", async () => {
  await type("m");
  await pause();
  await type("ocean avenue", "ocean avenue");
  await pause();
  expect(asked()).toEqual([]);
});

test("forgets a guess that was rate limited so opening it asks again", async () => {
  fetchMock.mockImplementation((async () => Response.json({ error: "slow down" }, { status: 429 })) as never);
  const calls = fetchMock.mock.calls.length;
  prefetch(searchApi("winter song"));
  await Bun.sleep(5);
  prefetch(searchApi("winter song"));
  await Bun.sleep(5);
  expect(fetchMock.mock.calls.length - calls).toBe(2);
});
