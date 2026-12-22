import { mkdir, readdir, rename, stat, statfs, unlink, utimes } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { logger } from "../../shared/log";
import type { Store } from "./index";
import { checked } from "./key";

const log = logger("storage");
const TOUCH_MS = 24 * 60 * 60_000;
const STAT_BATCH = 64;
const FREE_RESERVE = 15_000_000_000;

export interface CachedStore extends Store {
  /** What the local cache holds, without asking the store behind it. */
  near(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  prune(maxBytes: number, reserve?: number): Promise<void>;
}

const absent = (error: unknown) => (error as { code?: string }).code === "ENOENT";

/** Keeps files read from a remote store on local disk. A broken or full disk only costs the speedup. */
export function diskCached(store: Store, root: string): CachedStore {
  const at = (key: string) => join(root, checked(key));

  const near = async (key: string) => {
    try {
      const path = at(key);
      const data = new Uint8Array(await Bun.file(path).arrayBuffer());
      if (!data.length) return null;
      const { mtimeMs } = await stat(path);
      const now = new Date();
      if (now.getTime() - mtimeMs > TOUCH_MS) await utimes(path, now, now);
      return data;
    } catch (error) {
      if (!absent(error)) log.warn("Disk cache read failed", { key, error: String(error) });
      return null;
    }
  };

  const keep = async (key: string, data: Uint8Array) => {
    const path = at(key);
    const partial = join(dirname(path), `.${crypto.randomUUID()}-${basename(path)}`);
    try {
      await mkdir(dirname(path), { recursive: true });
      await Bun.write(partial, data);
      await rename(partial, path);
    } catch (error) {
      log.warn("Disk cache write failed", { key, error: String(error) });
      await unlink(partial).catch(() => {});
    }
  };

  const drop = (key: string) =>
    unlink(at(key)).catch((error) => {
      if (!absent(error)) throw error;
    });

  return {
    near,
    async put(key, data, type) {
      await store.put(key, data, type);
      await keep(key, data);
    },
    async get(key) {
      const local = await near(key);
      if (local) return local;
      const data = await store.get(key);
      if (data) void keep(key, data);
      return data;
    },
    async delete(key) {
      await Promise.all([store.delete(key), drop(key)]);
    },
    async prune(maxBytes, reserve = FREE_RESERVE) {
      await mkdir(root, { recursive: true });
      const names = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
      const files: { path: string; size: number; used: number }[] = [];
      for (let i = 0; i < names.length; i += STAT_BATCH) {
        const batch = names.slice(i, i + STAT_BATCH).map(async (entry) => {
          const path = join(entry.parentPath, entry.name);
          const info = await stat(path).catch(() => null);
          if (info) files.push({ path, size: info.size, used: info.mtimeMs });
        });
        await Promise.all(batch);
      }
      let total = files.reduce((sum, file) => sum + file.size, 0);
      const disk = await statfs(root);
      const limit = Math.min(maxBytes, total + disk.bavail * disk.bsize - reserve);
      if (total <= limit) return;
      files.sort((a, b) => a.used - b.used);
      for (const file of files) {
        if (total <= limit * 0.9) break;
        await unlink(file.path).catch(() => {});
        total -= file.size;
      }
    },
  };
}
