import { useState } from "react";
import { Suspense } from "../../suspense";
import { Link } from "react-router-dom";
import type { DuplicateAlbumGroup, DuplicateArtistSearch } from "../../../shared/admin-content";
import { Button, Input, Select } from "../../kit";
import { albumUrl, api, invalidateAll, qs, useApi } from "../../lib";
import { Async, Empty } from "../../ui/base";
import { FILTERBAR, useConfirm, useFlash, useQuery } from "../common";
import { t } from "../i18n";

function ArtistChoices({ query, onPick }: { query: string; onPick: (id: number, name: string) => void }) {
  const artists = useApi<DuplicateArtistSearch>(query ? `/admin/catalogue/artist-search${qs({ q: query })}` : null);
  return (
    <Async q={artists}>
      {(data) => (
        <Select
          label={t("admin.duplicateAlbumsArtist")}
          value=""
          onChange={(value) => {
            const artist = data.items.find(({ id }) => String(id) === value);
            if (artist) onPick(artist.id, artist.name);
          }}
          options={[
            ["", t("admin.duplicateAlbumsChoose")],
            ...data.items.map(({ id, name }): [string, string] => [String(id), name]),
          ]}
        />
      )}
    </Async>
  );
}

function AlbumGroup({ group, saved }: { group: DuplicateAlbumGroup; saved: () => void }) {
  const [target, setTarget] = useState(group.albums.length === 1 ? group.albums[0]!.id : 0);
  const [picked, setPicked] = useState<number[]>([]);
  const [artist, setArtist] = useState<{ id: number; name: string }>();
  const [query, setQuery] = useState("");
  const [modal, ask] = useConfirm();
  const sources = picked.filter((id) => id !== target);
  const action = t(sources.length ? "admin.duplicateAlbumsAction" : "admin.duplicateAlbumsCorrect");

  const confirm = () => {
    if (!target || !artist) return;
    ask({
      title: action,
      action,
      danger: sources.length > 0,
      requireNote: true,
      body: <p>{t("admin.duplicateAlbumsConfirm", { target, artist: artist.name, count: sources.length })}</p>,
      run: async (note) => {
        await api("/admin/catalogue/duplicate-albums/merge", { body: { target, sources, artistId: artist.id, note } });
        saved();
      },
    });
  };

  return (
    <section className="form">
      {modal}
      <h3>{group.title}</h3>
      <label>
        {t("admin.duplicateAlbumsKeep")}
        <Select
          label={t("admin.duplicateAlbumsKeep")}
          value={String(target)}
          onChange={(value) => setTarget(Number(value))}
          options={[
            ["0", t("admin.duplicateAlbumsChoose")],
            ...group.albums.map((album): [string, string] => [String(album.id), `${album.artist} (#${album.id})`]),
          ]}
        />
      </label>
      <ul>
        {group.albums.map((album) => (
          <li key={album.id}>
            <Input
              type="checkbox"
              aria-label={`${t("admin.duplicateAlbumsInclude")} ${album.artist} #${album.id}`}
              disabled={target === album.id}
              checked={sources.includes(album.id)}
              onChange={(event) =>
                setPicked(event.target.checked ? [...picked, album.id] : picked.filter((id) => id !== album.id))
              }
            />{" "}
            <Link to={albumUrl(album.artist, album.title)}>{album.artist}</Link> (#{album.id})
            {album.mbid && <> · {album.mbid}</>}
          </li>
        ))}
      </ul>
      <label>
        {t("admin.duplicateAlbumsArtistSearch")}
        <Input
          value={query}
          onChange={(event) => {
            setArtist(undefined);
            setQuery(event.target.value);
          }}
        />
      </label>
      {!artist && query.trim() && (
        <Suspense fallback={<p>{t("admin.loading")}</p>}>
          <ArtistChoices
            query={query.trim()}
            onPick={(id, name) => {
              setArtist({ id, name });
              setQuery(name);
            }}
          />
        </Suspense>
      )}
      <Button kind="btn" disabled={!target || !artist || sources.length > 50} onClick={confirm}>
        {action}
      </Button>
    </section>
  );
}

export function DuplicateAlbums() {
  const [params, set] = useQuery();
  const query = params.get("q") ?? "";
  const page = Number(params.get("page")) || 1;
  const [draft, setDraft] = useState(query);
  const flash = useFlash();
  const groups = useApi<{ items: DuplicateAlbumGroup[]; more: boolean }>(
    `/admin/catalogue/duplicate-albums${qs({ q: query, page })}`
  );
  const saved = () => {
    invalidateAll();
    flash.set({ ok: true, text: t("admin.duplicateAlbumsSaved") });
  };

  return (
    <>
      <p>{t("admin.duplicateAlbumsHint")}</p>
      <form
        className={FILTERBAR}
        onSubmit={(event) => {
          event.preventDefault();
          set({ q: draft.trim(), page: "" });
        }}
      >
        <Input aria-label={t("admin.search")} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button kind="btn" type="submit">
          {t("admin.search")}
        </Button>
      </form>
      {flash.note}
      <Async q={groups}>
        {(data) => (
          <>
            {data.items.map((group) => (
              <AlbumGroup key={JSON.stringify([group.key, group.albums])} group={group} saved={saved} />
            ))}
            {!data.items.length && <Empty>{t("admin.duplicateAlbumsEmpty")}</Empty>}
            <div className={FILTERBAR}>
              <Button kind="btn ghost" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
                {t("admin.duplicateAlbumsPrevious")}
              </Button>
              <Button kind="btn ghost" disabled={!data.more} onClick={() => set({ page: String(page + 1) })}>
                {t("admin.duplicateAlbumsNext")}
              </Button>
            </div>
          </>
        )}
      </Async>
    </>
  );
}
