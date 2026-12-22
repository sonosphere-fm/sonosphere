import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { diskCached } from "./disk-cache";
import type { Store } from "./index";

let root: string;
let files: Map<string, Uint8Array<ArrayBuffer>>;
let reads: string[];
let remote: Store;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "image-cache-"));
  files = new Map();
  reads = [];
  remote = {
    put: async (key, data) => void files.set(key, new Uint8Array(data)),
    get: async (key) => {
      reads.push(key);
      return files.get(key) ?? null;
    },
    delete: async (key) => void files.delete(key),
  };
});
afterEach(() => rm(root, { recursive: true, force: true }));

const bytes = new Uint8Array([1, 2, 3]);
const until = async (done: () => Promise<boolean>) => {
  while (!(await done())) await Bun.sleep(2);
};

test("a picture is read from the remote store once, even by another process", async () => {
  files.set("img/a.webp", bytes);
  const store = diskCached(remote, root);
  expect(await store.near("img/a.webp")).toBeNull();
  expect(await store.get("img/a.webp")).toEqual(bytes);
  await until(async () => !!(await store.near("img/a.webp")));
  expect(await diskCached(remote, root).get("img/a.webp")).toEqual(bytes);
  expect(reads).toEqual(["img/a.webp"]);
  expect(await readdir(join(root, "img"))).toEqual(["a.webp"]);
});

test("uploads land in the cache and deletes leave neither copy", async () => {
  const store = diskCached(remote, root);
  await store.put("img/a.webp", bytes, "image/webp");
  expect(await store.near("img/a.webp")).toEqual(bytes);
  await store.delete("img/a.webp");
  expect(await store.get("img/a.webp")).toBeNull();
  await store.delete("img/a.webp");
});

test("a failed upload is not cached and an unwritable cache still serves pictures", async () => {
  const failing = diskCached({ ...remote, put: () => Promise.reject(new Error("down")) }, root);
  await expect(failing.put("img/a.webp", bytes, "image/webp")).rejects.toThrow("down");
  expect(await failing.near("img/a.webp")).toBeNull();

  await Bun.write(join(root, "file"), "x");
  files.set("img/b.webp", bytes);
  expect(await diskCached(remote, join(root, "file")).get("img/b.webp")).toEqual(bytes);
});

test("pruning removes the least recently used pictures and respects free space", async () => {
  const store = diskCached(remote, root);
  for (const [i, name] of ["old", "mid", "new"].entries()) {
    await store.put(`img/${name}.webp`, new Uint8Array(100), "image/webp");
    await utimes(join(root, `img/${name}.webp`), new Date(), new Date(Date.now() - (3 - i) * 1000));
  }
  await store.prune(300, 0);
  expect((await readdir(join(root, "img"))).length).toBe(3);
  await store.prune(250, 0);
  expect((await readdir(join(root, "img"))).sort()).toEqual(["mid.webp", "new.webp"]);
  await store.prune(250, Number.MAX_SAFE_INTEGER);
  expect(await readdir(join(root, "img"))).toEqual([]);
});
