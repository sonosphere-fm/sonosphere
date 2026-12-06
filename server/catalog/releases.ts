import { eq, inArray } from "drizzle-orm";
import type { Tx } from "../db/client";
import { albumReleases } from "../db/schema";

export async function releaseAlbumsTx(tx: Tx, mbids: string[]): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  const unique = [...new Set(mbids)];
  for (let start = 0; start < unique.length; start += 500) {
    const rows = await tx
      .select()
      .from(albumReleases)
      .where(inArray(albumReleases.mbid, unique.slice(start, start + 500)));
    for (const row of rows) found.set(row.mbid, row.albumId);
  }
  return found;
}

export async function releaseAlbumTx(tx: Tx, mbid?: string): Promise<number | null> {
  if (!mbid) return null;
  const [row] = await tx
    .select({ albumId: albumReleases.albumId })
    .from(albumReleases)
    .where(eq(albumReleases.mbid, mbid));
  return row?.albumId ?? null;
}
