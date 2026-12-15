import { expect, mock, test } from "bun:test";

const store = new Map<string, unknown>();
mock.module("./kv", () => ({
  getJson: async (key: string) => store.get(key) ?? null,
  setJson: async (key: string, value: unknown) => {
    store.set(key, value);
  },
}));

const { getOrRefresh } = await import("./refresh");

test("waits only when nothing is stored, then answers from the old value while reloading", async () => {
  let loads = 0;
  const load = async () => ++loads;
  expect(await getOrRefresh("k", 1000, 5000, load)).toBe(1);
  expect(await getOrRefresh("k", 1000, 5000, load)).toBe(1);
  expect(loads).toBe(1);

  store.set("k", { at: Date.now() - 2000, value: 1 });
  const slow = Promise.withResolvers<number>();
  const reload = () => slow.promise;
  expect(await getOrRefresh("k", 1000, 5000, reload)).toBe(1);
  expect(await getOrRefresh("k", 1000, 5000, load)).toBe(1);
  expect(loads).toBe(1);
  slow.resolve(2);
  await Bun.sleep(0);
  expect(await getOrRefresh("k", 1000, 5000, load)).toBe(2);
});

test("keeps the old value when a reload fails", async () => {
  store.set("f", { at: Date.now() - 2000, value: "old" });
  const failing = async (): Promise<string> => {
    throw new Error("down");
  };
  expect(await getOrRefresh("f", 1000, 5000, failing)).toBe("old");
  await Bun.sleep(0);
  expect(await getOrRefresh("f", 1000, 5000, async () => "new")).toBe("old");
  await Bun.sleep(0);
  expect(await getOrRefresh("f", 1000, 5000, failing)).toBe("new");
});
