import { HeartIcon, LeftIcon } from "../../icons";
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Username } from "../../ui/username";
import { Button, Input } from "../../kit";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ago, albumUrl, api, artistUrl, date, qs, tagUrl, trackUrl, useApi, useParam } from "../../lib";
import { t, tx } from "../../i18n";
import { Art, Async, badgeClass, Empty, Pager, Section, inlineFormClass, toolbarClass, useAction } from "../../ui/base";
import { musicCardClass, sixColumnBelowGridClass, TrackList, UserList } from "../../ui/lists";
import { tagChipClass } from "../../ui/tags";
import { ReportButton } from "../../ui/shoutbox";
import { PlaylistCsvImport } from "../playlist-csv";
import type { ObsessionRemoved, Obsessions as ObsessionList } from "../../../shared/obsessions";
import { type PlaylistCreated, TEMPLATE_IDS, type TemplateId, type UserPlaylists } from "../../../shared/playlists";
import type {
  Neighbours as NeighbourList,
  People as PeopleList,
  TaggedItem,
  UserLoved,
  UserTags as UserTagList,
} from "../../../shared/users";

const sixCols: CSSProperties & { "--cols": number } = { "--cols": 6 };

type Person = PeopleList["items"][number];
type Neighbour = NeighbourList["items"][number];

function LastTrack({ u }: { u: Person }) {
  if (!u.lastTrack) return null;
  const last = u.lastTrack;
  return (
    <span className="small">
      <Link to={trackUrl(last.artist, last.title)}>{last.title}</Link>{" "}
      <span className="muted">
        - {last.artist} · {ago(last.playedAt)}
      </span>
    </span>
  );
}

export function People({ list, name, empty }: { list: "following" | "followers"; name: string; empty: ReactNode }) {
  const [sp] = useSearchParams();
  const page = Number(sp.get("page")) || 1;
  const q = useApi<PeopleList>(`/user/${list}${qs({ name, page })}`);
  return (
    <Async q={q}>
      {(d) =>
        d.total ? (
          <>
            <UserList items={d.items} extra={(u) => <LastTrack u={u} />} />
            <Pager total={d.total} limit={d.limit} />
          </>
        ) : (
          <Empty>{empty}</Empty>
        )
      }
    </Async>
  );
}

function Match({ u }: { u: Neighbour }) {
  return (
    <span className="small">
      <b>{t("user.match", { pct: Math.round(u.match * 100) })}</b>
      {u.shared.length > 0 && (
        <span className="muted"> · {t("user.matchShared", { artists: u.shared.map((a) => a.name).join(", ") })}</span>
      )}
    </span>
  );
}

export function Neighbours({ name }: { name: string }) {
  const q = useApi<NeighbourList>(`/user/neighbours${qs({ name })}`);
  return (
    <>
      <p className="muted">{tx("user.soundalikesIntro", { name: <Username name={name} /> })}</p>
      <Async q={q}>
        {(d) =>
          d.items.length ? (
            <UserList items={d.items} extra={(u) => <Match u={u} />} />
          ) : (
            <Empty>{t("user.noNeighbours")}</Empty>
          )
        }
      </Async>
    </>
  );
}

export function Loved({ name }: { name: string }) {
  const [sp] = useSearchParams();
  const page = Number(sp.get("page")) || 1;
  const q = useApi<UserLoved>(`/user/loved${qs({ name, page })}`);
  return (
    <Async q={q}>
      {(d) =>
        d.total ? (
          <>
            <p className="muted">{t("user.lovedTrackCount", { count: d.total })}</p>
            <TrackList items={d.items.map((l) => ({ ...l, playedAt: l.lovedAt }))} time />
            <Pager total={d.total} limit={d.limit} />
          </>
        ) : (
          <Empty>{tx("user.noLovedTracks", { heart: <HeartIcon /> })}</Empty>
        )
      }
    </Async>
  );
}

// The owner fixes a comment in place, so the entry keeps its date and its place in the list.
function ObsessionComment({
  id,
  comment,
  mine,
  onSaved,
}: {
  id: number;
  comment: string;
  mine: boolean;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment);
  const act = useAction();
  if (!editing) {
    return (
      <>
        {comment && (
          <p className="m-[8px_0_4px] max-w-[62ch] text-[17px] whitespace-normal text-site-ink">“{comment}”</p>
        )}
        {mine && (
          <Button
            kind="link small"
            onClick={() => {
              setText(comment);
              setEditing(true);
            }}
          >
            {t("user.edit")}
          </Button>
        )}
      </>
    );
  }
  const save = (e: FormEvent) => {
    e.preventDefault();
    act.run(async () => {
      await api<ObsessionRemoved>(`/obsessions/${id}`, { method: "PATCH", body: { comment: text } });
      setEditing(false);
      onSaved();
    });
  };
  return (
    <form className="row" onSubmit={save}>
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        aria-label={t("user.edit")}
        autoFocus
      />
      <Button kind="btn small" loading={act.busy}>
        {t("user.saveChanges")}
      </Button>
      <Button type="button" kind="btn ghost small" onClick={() => setEditing(false)}>
        {t("user.cancel")}
      </Button>
      {act.note}
    </form>
  );
}

export function Obsessions({ name, mine }: { name: string; mine: boolean }) {
  const [sp] = useSearchParams();
  const page = Number(sp.get("page")) || 1;
  const q = useApi<ObsessionList>(`/user/obsessions${qs({ name, page })}`);
  const remove = (id: number) => api<ObsessionRemoved>(`/obsessions/${id}`, { method: "DELETE" }).then(q.reload);
  return (
    <Async q={q}>
      {(d) =>
        d.items.length ? (
          <>
            <ul className="obsessions m-0 list-none p-0">
              {d.items.map((o, i) => {
                const current = i === 0 && d.page === 1;
                return (
                  <li
                    key={o.id}
                    className={`obsession flex items-start gap-[16px] border-b border-site-line py-[16px]${current ? " current" : ""}`}
                  >
                    <Link
                      className={current ? "w-[128px] flex-none" : "w-[72px] flex-none"}
                      to={trackUrl(o.artist, o.title)}
                    >
                      <Art image={o.image} />
                    </Link>
                    <div className="grow grid min-w-0 justify-items-start gap-[2px] [&>*]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
                      {current && <span className={`${badgeClass} mb-[6px]`}>{t("user.current")}</span>}
                      <Link
                        className={current ? "strong text-[22px]" : "strong text-[17px]"}
                        to={trackUrl(o.artist, o.title)}
                      >
                        {o.title}
                      </Link>
                      <Link className="muted" to={artistUrl(o.artist)}>
                        {o.artist}
                      </Link>
                      <ObsessionComment id={o.id} comment={o.comment} mine={mine} onSaved={q.reload} />
                      <span className="muted small">{date(o.createdAt)}</span>
                    </div>
                    {mine ? (
                      <Button kind="link small" onClick={() => remove(o.id)}>
                        {t("user.remove")}
                      </Button>
                    ) : (
                      <ReportButton type="obsession" id={o.id} />
                    )}
                  </li>
                );
              })}
            </ul>
            <Pager total={d.total} limit={d.limit} />
          </>
        ) : (
          <Empty>{mine ? t("user.noEarwormsMine") : t("user.noEarworms")}</Empty>
        )
      }
    </Async>
  );
}

export function Playlists({ name, mine }: { name: string; mine: boolean }) {
  const [sp] = useSearchParams();
  const page = Number(sp.get("page")) || 1;
  const q = useApi<UserPlaylists>(`/user/playlists${qs({ name, page })}`);
  const nav = useNavigate();
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState<TemplateId | null>(null);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const act = useAction();

  const create = (e: FormEvent) => {
    e.preventDefault();
    act.run(async () => {
      setTemplate(null);
      const r = await api<PlaylistCreated>("/playlists", { body: { title } });
      nav(`/playlist/${r.id}`);
    });
  };

  const fromTemplate = (id: TemplateId) =>
    act.run(async () => {
      setTemplate(id);
      setCreatingTemplate(true);
      try {
        const r = await api<PlaylistCreated>("/playlists/template", { body: { template: id } });
        nav(`/playlist/${r.id}`);
      } finally {
        setCreatingTemplate(false);
      }
    });

  return (
    <>
      {mine && (
        <>
          <form className={inlineFormClass} onSubmit={create}>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("user.newPlaylistTitle")}
              aria-label={t("user.newPlaylistTitle")}
              maxLength={100}
            />
            <Button kind="btn" loading={act.busy && !template} disabled={!title.trim() || creatingTemplate}>
              {t("user.createPlaylist")}
            </Button>
            {!template && act.note}
          </form>
          <PlaylistCsvImport />
        </>
      )}
      {mine && (
        <Section title={t("user.startFromTemplate")}>
          <div className="templates grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-[8px]">
            {TEMPLATE_IDS.map((id) => (
              <div className="template [&>:not(button)]:m-[4px_0_0] [&>:not(button)]:block" key={id}>
                <button
                  type="button"
                  className="grid w-full cursor-pointer content-start gap-[4px] rounded-[4px] border-0 bg-(--fill) px-[14px] py-[12px] text-start text-inherit [font:inherit] disabled:cursor-wait [&:hover:not(:disabled)]:bg-(--fill-hover)"
                  disabled={act.busy || creatingTemplate}
                  onClick={() => fromTemplate(id)}
                >
                  <strong>{t(`playlists.${id}Title`)}</strong>
                  <span className="text-[13px] text-site-muted">{t(`playlists.${id}Blurb`)}</span>
                </button>
                {template === id &&
                  (creatingTemplate ? (
                    <span className="text-[13px] text-site-muted" role="status">
                      {t("common.loading")}
                    </span>
                  ) : (
                    act.note
                  ))}
              </div>
            ))}
          </div>
        </Section>
      )}
      <Async q={q}>
        {(d) =>
          d.items.length ? (
            <>
              <div className={sixColumnBelowGridClass} data-cols={6} style={sixCols}>
                {d.items.map((p) => (
                  <Link className={`${musicCardClass} album`} key={p.id} to={`/playlist/${p.id}`}>
                    <Art image={p.image} />
                    <strong>{p.title}</strong>
                    <span>{t("user.trackCount", { count: p.trackCount })}</span>
                  </Link>
                ))}
              </div>
              <Pager total={d.total} limit={d.limit} />
            </>
          ) : (
            <Empty>{t("user.noPlaylists")}</Empty>
          )
        }
      </Async>
    </>
  );
}

function taggedType(i: TaggedItem) {
  if (i.type === "artist") return t("user.badgeArtist");
  if (i.type === "album") return t("user.badgeAlbum");
  return t("user.badgeTrack");
}

function taggedUrl(i: TaggedItem) {
  if (i.type === "artist") return artistUrl(i.name ?? "");
  if (i.type === "album") return albumUrl(i.artist ?? "", i.name ?? "");
  return trackUrl(i.artist ?? "", i.name ?? "");
}

export function UserTags({ name }: { name: string }) {
  const [tag, setTag] = useParam("tag");
  const [page] = useParam("page", "1");
  const q = useApi<UserTagList>(`/user/tags${qs({ name, tag, page: Number(page) || 1 })}`);

  const body = (d: UserTagList) => {
    if ("tagged" in d) {
      return (
        <>
          <div className={toolbarClass}>
            <h2 className="[.profile-theme[data-profile-accent=custom]_&]:text-(color:--profile-text) [.profile-theme[data-profile-accent=custom]_&_a]:text-(color:--profile-text)">
              {tx("user.taggedBy", { tag: <Link to={tagUrl(tag)}>{tag}</Link>, name: <Username name={name} /> })}
            </h2>
            <Button kind="link" onClick={() => setTag("")}>
              <LeftIcon /> {t("user.allTags")}
            </Button>
          </div>
          <ul className="plain">
            {d.items.map((i) => (
              <li key={i.type + i.id}>
                <span className={badgeClass}>{taggedType(i)}</span>{" "}
                <Link className="strong" to={taggedUrl(i)}>
                  {i.name}
                </Link>
                {i.artist && <span className="muted"> - {i.artist}</span>}
              </li>
            ))}
          </ul>
          <Pager total={d.total} limit={d.limit} />
        </>
      );
    }
    if (!d.total) return <Empty>{tx("user.notTagged", { name: <Username name={name} /> })}</Empty>;
    return (
      <>
        <div className="chips inline-flex flex-wrap gap-[6px]">
          {d.items.map((tc) => (
            <Button
              key={tc.name}
              kind={
                `${tagChipClass} bg-(--fill) font-medium text-site-ink [&:hover]:bg-(--fill-hover) [&:hover]:text-site-ink ` +
                "[&:active:not(:hover)]:bg-transparent [.profile-theme[data-profile-accent=custom]_&]:text-(color:--profile-text) " +
                "[.profile-theme[data-profile-accent=custom]_&:hover]:text-(color:--profile-text) " +
                "pointer-coarse:min-h-8 pointer-coarse:inline-flex pointer-coarse:items-center"
              }
              onClick={() => setTag(tc.name)}
            >
              {tc.name} <b className="ms-1 font-semibold text-site-muted [.chip:hover_&]:text-white">{tc.count}</b>
            </Button>
          ))}
        </div>
        <Pager total={d.total} limit={d.limit} />
      </>
    );
  };

  return <Async q={q}>{body}</Async>;
}
