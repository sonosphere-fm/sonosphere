import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Suspense } from "../suspense";
import type { FavoriteArtwork, GalleryKind } from "../../shared/images";
import { useApi, useAuth } from "../lib";

const Artwork = createContext<ReadonlyMap<string, string> | null>(null);
const artworkName = (artist: string, album?: string | null) => JSON.stringify([artist, album || null]);

function LoadArtwork({ viewer, onLoad }: { viewer: number; onLoad: (snapshot: ArtworkSnapshot) => void }) {
  const { data } = useApi<FavoriteArtwork[]>("/gallery/favorites");
  useEffect(() => {
    if (data) onLoad({ viewer, data });
  }, [data, viewer, onLoad]);
  return null;
}

type ArtworkSnapshot = { viewer: number; data: FavoriteArtwork[] };

export function FavoriteArtworkProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [snapshot, setSnapshot] = useState<ArtworkSnapshot>();
  const data = snapshot?.viewer === me?.id ? snapshot?.data : undefined;
  const choices = useMemo(() => {
    const images = new Map<string, string>();
    for (const { kind, itemId, artist, album, image } of data ?? []) {
      images.set(`${kind}:${itemId}`, image);
      images.set(artworkName(artist, album), image);
    }
    return images;
  }, [data]);
  return (
    <Artwork.Provider value={choices}>
      {me && (
        <Suspense fallback={null}>
          <LoadArtwork viewer={me.id} onLoad={setSnapshot} />
        </Suspense>
      )}
      {children}
    </Artwork.Provider>
  );
}

export function useFavoriteArtwork(image?: string | null, kind?: GalleryKind, itemId?: number) {
  const choices = useContext(Artwork);
  return (kind && itemId ? choices?.get(`${kind}:${itemId}`) : undefined) ?? image;
}

export function useTrackArtwork(artist?: string, album?: string | null, image?: string | null) {
  const choices = useContext(Artwork);
  if (!artist) return;
  return choices?.get(artworkName(artist, album)) ?? (!album || !image ? choices?.get(artworkName(artist)) : undefined);
}
