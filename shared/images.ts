export type ImageSaved = { image: string };

export const IMAGE_EDGES = { small: 300, large: 1200 } as const;

export const IMAGE_CREDIT_MAX = 300;

export type GalleryKind = "artist" | "album";
export type GalleryVote = -1 | 0 | 1;

export type GalleryImage = {
  id: number;
  image: string;
  width: number | null;
  height: number | null;
  resized: boolean;
  score: number;
  up: number;
  down: number;
  mine: GalleryVote;
  main: boolean;
  favorite?: boolean;
  uploader: string | null;
  uploaderId: number | null;
  createdAt: number;
  credit: string | null;
};

export type GalleryList = { items: GalleryImage[]; main: string | null };
export type FavoriteArtwork = {
  kind: GalleryKind;
  itemId: number;
  artist: string;
  album: string | null;
  main: string | null;
  image: string;
};
