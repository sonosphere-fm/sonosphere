import { logger } from "../shared/log";
import { getJson, setJson } from "./kv";

const log = logger("refresh");
const running = new Map<string, Promise<unknown>>();

/**
 * A cached value that is only waited for when there is none. Past `freshMs` the old one is returned at once and
 * reloaded behind the request, until `keepMs` after it was stored.
 */
export async function getOrRefresh<T>(
  key: string,
  freshMs: number,
  keepMs: number,
  load: () => Promise<T>
): Promise<T> {
  const cached = await getJson<{ at: number; value: T }>(key);
  if (cached && Date.now() - cached.at < freshMs) return cached.value;
  let job = running.get(key) as Promise<T> | undefined;
  if (!job) {
    job = load()
      .then(async (value) => {
        await setJson(key, { at: Date.now(), value }, keepMs);
        return value;
      })
      .finally(() => running.delete(key));
    running.set(key, job);
  }
  if (!cached) return job;
  job.catch((e) => log.error("refresh failed", { key, error: e instanceof Error ? e.message : String(e) }));
  return cached.value;
}
