import { sql, type SQL } from "drizzle-orm";
import { albums, artists, catalogueImageFavorites, catalogueImages, tracks } from "../db/schema";
import type { GalleryKind } from "../../shared/images";

export function favoriteImageFor(userId: SQL, kind: GalleryKind, itemId: SQL) {
  return sql<string | null>`(
    SELECT e.image_id FROM ${catalogueImageFavorites} f
    JOIN ${catalogueImages} e ON e.id = f.entry_id AND e.item_type = f.item_type AND e.item_id = f.item_id
    WHERE f.user_id = ${userId} AND f.item_type = ${kind} AND f.item_id = ${itemId}
  )`;
}

/** For rows with `albums` joined: whoever the album is filed under, who may not be the track's artist. */
export const albumArtist = (): SQL<string | null> =>
  sql<string | null>`(SELECT owner.name FROM ${artists} owner WHERE owner.id = ${albums.artistId})`;

/** For rows with `albums` joined on `tracks.albumId`. */
export const trackImage = (): SQL<string | null> => sql<string | null>`COALESCE(${albums.imageId}, ${artists.imageId})`;

/** For plays, with `albums` joined on the album the play was filed under, which may differ from the track's own. */
export const playImage = (): SQL<string | null> => sql<string | null>`COALESCE(
  ${albums.imageId},
  (SELECT own.image_id FROM ${albums} own WHERE own.id = ${tracks.albumId}),
  ${artists.imageId}
)`;
