import { afterAll, beforeEach, expect, mock, test } from "bun:test";

const cache = new Map<string, unknown>();
const state = { overBudget: false, sent: [] as { sourceLang: string; targetLang: string; text: string }[] };
let answer = (text: string): Response => Response.json({ code: 200, data: text.toUpperCase() });

mock.module("../kv", () => ({
  getJson: async (key: string) => cache.get(key) ?? null,
  setJson: async (key: string, value: unknown) => void cache.set(key, value),
  charge: async () => (state.overBudget ? 60 : 0),
}));

mock.module("../http", () => ({
  fail: (status: number, code: string) => {
    throw Object.assign(new Error(code), { status });
  },
}));

const realFetch = globalThis.fetch;
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body));
  state.sent.push(body);
  return answer(body.text);
}) as unknown as typeof fetch;
afterAll(() => {
  globalThis.fetch = realFetch;
  delete process.env.TRANSLATE_TOKEN;
});

const { languageOf } = await import("./language");
const { translate } = await import("./service");

const SPANISH = "Me encanta este disco, lo escucho todos los días cuando voy al trabajo.";

beforeEach(() => {
  process.env.TRANSLATE_TOKEN = "test";
  cache.clear();
  state.overBudget = false;
  state.sent = [];
  answer = (text) => Response.json({ code: 200, data: text.replaceAll("disco", "record") });
});

test("recognizes the language of a post, ignoring its links", async () => {
  expect(await languageOf(SPANISH)).toBe("es");
  expect(await languageOf("このアルバムは本当に素晴らしいです")).toBe("ja");
  expect(await languageOf("Saya sangat suka lagu ini karena liriknya sangat bagus sekali")).toBe("id");
  expect(await languageOf("https://example.com/me-encanta-este-disco 10/10")).toBeNull();
});

test("no language is reported while translation is not set up", async () => {
  delete process.env.TRANSLATE_TOKEN;
  expect(await languageOf(SPANISH)).toBeNull();
});

test("keeps links, tags and line breaks, and remembers the result", async () => {
  const text = `${SPANISH}\n\n[align=center][este disco](https://example.com/disco)[/align]\n`;
  const expected = text.replace("este disco, lo", "este record, lo").replace("[este disco]", "[este record]");
  expect(await translate([text], "zh-Hans")).toEqual([expected]);
  expect(state.sent[0]).toMatchObject({ sourceLang: "ES", targetLang: "ZH" });
  expect(state.sent[0]!.text).not.toContain("example.com");
  await translate([text], "zh-Hans");
  expect(state.sent).toHaveLength(1);
});

test("splits long text without losing any of it", async () => {
  const text = `${SPANISH}\n`.repeat(60);
  expect(await translate([text], "en")).toEqual([text.replaceAll("disco", "record")]);
  expect(state.sent.length).toBeGreaterThan(1);
});

test("a failing service, a lost link and a spent budget are all refused, and nothing is remembered", async () => {
  answer = () => new Response("", { status: 503 });
  await expect(translate([SPANISH], "en")).rejects.toMatchObject({ status: 503 });
  answer = () => Response.json({ code: 200, data: "I love it" });
  await expect(translate([`${SPANISH} https://example.com`], "en")).rejects.toMatchObject({ status: 503 });
  answer = (text) => Response.json({ code: 200, data: text });
  state.overBudget = true;
  await expect(translate([SPANISH], "en")).rejects.toMatchObject({ status: 503 });
  expect(cache.size).toBe(0);
});

test("text already in the reader's language is not sent anywhere", async () => {
  await expect(translate([SPANISH], "es")).rejects.toMatchObject({ status: 503 });
  expect(state.sent).toHaveLength(0);
});
