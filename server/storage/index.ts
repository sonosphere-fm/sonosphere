import { S3Client } from "bun";
import { mkdir, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { logger } from "../../shared/log";
import { diskCached } from "./disk-cache";
import { checked } from "./key";
import { retryS3, retryS3Delete } from "./retry";

const log = logger("storage");

export interface Store {
  put(key: string, data: Uint8Array, type: string): Promise<void>;
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  delete(key: string): Promise<void>;
}

function s3Store(env: NodeJS.ProcessEnv, prefix: string): Store {
  const region = env[`${prefix}REGION`];
  const endpoint = env[`${prefix}ENDPOINT`] || `https://s3.${region || "us-east-1"}.amazonaws.com`;
  const accessKeyId = env[`${prefix}ACCESS_KEY_ID`];
  const secretAccessKey = env[`${prefix}SECRET_ACCESS_KEY`];
  if (!accessKeyId || !secretAccessKey)
    throw new Error(`${prefix}BUCKET is set but ${prefix}ACCESS_KEY_ID or ${prefix}SECRET_ACCESS_KEY is missing`);
  const client = new S3Client({
    endpoint,
    bucket: env[`${prefix}BUCKET`],
    region: region || "auto",
    accessKeyId,
    secretAccessKey,
  });
  return {
    async put(key, data, type) {
      await retryS3(() => client.write(checked(key), data, { type }));
    },
    async get(key) {
      const f = client.file(checked(key));
      try {
        return new Uint8Array(await retryS3(() => f.arrayBuffer()));
      } catch (e) {
        if ((e as { code?: string }).code === "NoSuchKey") return null;
        throw e;
      }
    },
    async delete(key) {
      const validKey = checked(key);
      await retryS3Delete(() => client.delete(validKey));
    },
  };
}

function localStore(env: NodeJS.ProcessEnv): Store {
  const root = join(env.DATA_DIR || "data", "media");
  const at = (key: string) => join(root, checked(key));
  return {
    async put(key, data) {
      await mkdir(dirname(at(key)), { recursive: true });
      await Bun.write(at(key), data);
    },
    async get(key) {
      const f = Bun.file(at(key));
      return (await f.exists()) ? new Uint8Array(await f.arrayBuffer()) : null;
    },
    async delete(key) {
      await unlink(at(key)).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    },
  };
}

const COOLDOWN_MS = 30_000;

/** Reads from the primary and falls back to the backup, copying what it finds back. Writes need one copy to land. */
export function mirrored(primary: Store, backup: Store): Store {
  let downUntil = 0;
  const failed = (message: string, key: string, error: unknown) => {
    log.warn(message, { key, error: String(error) });
    downUntil = Date.now() + COOLDOWN_MS;
    return null;
  };
  const fromPrimary = (key: string) =>
    primary.get(key).catch((error) => failed("Storage primary get failed", key, error));
  const both = async (op: string, key: string, run: (s: Store) => Promise<void>) => {
    const [main, copy] = await Promise.allSettled([run(primary), run(backup)]);
    if (main.status === "rejected" && copy.status === "rejected") throw main.reason;
    for (const [which, r] of [
      ["primary", main],
      ["backup", copy],
    ] as const) {
      if (r.status === "rejected") log.warn(`Storage ${which} ${op} failed`, { key, error: String(r.reason) });
    }
  };
  return {
    put: (key, data, type) => both("put", key, (s) => s.put(key, data, type)),
    async get(key) {
      const skipped = Date.now() < downUntil;
      const found = skipped ? null : await fromPrimary(key);
      if (found) return found;
      const copy = await backup.get(key);
      if (!copy) return skipped ? fromPrimary(key) : null;
      if (Date.now() >= downUntil)
        void primary
          .put(key, copy, Bun.file(key).type)
          .catch((error) => failed("Storage primary backfill failed", key, error));
      return copy;
    },
    delete: (key) => both("delete", key, (s) => s.delete(key)),
  };
}

function remoteStore(env: NodeJS.ProcessEnv): Store | null {
  if (!env.S3_BUCKET) return null;
  const primary = s3Store(env, "S3_");
  return env.S3_BACKUP_BUCKET ? mirrored(primary, s3Store(env, "S3_BACKUP_")) : primary;
}

const CACHE_MAX_BYTES = 8_000_000_000;
const remote = remoteStore(process.env);
const cached = remote && diskCached(remote, join(process.env.DATA_DIR || "data", "image-cache"));

export const store: Store = cached ?? localStore(process.env);
export const cachedFile = async (key: string) => (cached ? cached.near(key) : null);
export const pruneFileCache = async () => cached?.prune(CACHE_MAX_BYTES);
