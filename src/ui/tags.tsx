import { PlusIcon, CloseIcon } from "../icons";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { t } from "../i18n";
import { Button } from "../kit";
import { Link } from "react-router-dom";
import { api, num, qs, tagUrl, useAuth } from "../lib";
import { errorText } from "./base";
import { Loading } from "./loading";
import type { ItemType } from "../../shared/catalog";
import type { ItemTags, TagCount, TagSuggestions } from "../../shared/tags";

export const tagChipClass = "chip rounded-none [border:0] px-[10px] py-[3px] font-site text-[13px] tracking-normal";
const chipsClass = "chips inline-flex flex-wrap gap-[6px]";

export function TagChips({ tags }: { tags: { name: string; count?: number }[] }) {
  return (
    <span className={chipsClass}>
      {tags.map((tag) => (
        <Link
          key={tag.name}
          className={
            `${tagChipClass} inline-block bg-(--fill) font-medium text-site-ink ` +
            "[&:hover]:bg-(--fill-hover) [&:hover]:text-site-ink [&:hover]:no-underline " +
            "[.hero_&]:bg-site-bg [.hero_&:hover]:bg-site-card " +
            "pointer-coarse:min-h-8 pointer-coarse:inline-flex pointer-coarse:items-center"
          }
          to={tagUrl(tag.name)}
        >
          {tag.name}
        </Link>
      ))}
    </span>
  );
}

export function TagChipsSkeleton({ count }: { count: number }) {
  return (
    <Loading className={chipsClass}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="h-[25.5px] pointer-coarse:h-8">
          <Skeleton width={48 + (index % 4) * 10} radius="none" />
        </div>
      ))}
    </Loading>
  );
}

type TaggerProps = { type: ItemType; id: number; tags: TagCount[]; myTags: string[] };

// keyed so nothing typed or in flight for one item reaches the next
export const Tagger = (props: TaggerProps) => <ItemTagger key={`${props.type}:${props.id}`} {...props} />;

function ItemTagger({ type, id, tags, myTags }: TaggerProps) {
  const { me } = useAuth();
  const [state, setState] = useState<ItemTags>({ tags, myTags });
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap gap-2.5 items-center col-span-full">
      {state.tags.length ? <TagChips tags={state.tags} /> : <span className="muted">{t("music.noTags")}</span>}
      {me && !open && (
        <Button
          kind={
            `${tagChipClass} add inline-flex items-center gap-[4px] [background:none] font-semibold text-site-link cursor-pointer pointer-coarse:min-h-8 ` +
            "[&:hover]:bg-(--fill) [&:hover]:text-site-accent-dark [&_svg]:size-[13px]"
          }
          onClick={() => setOpen(true)}
        >
          <PlusIcon /> {state.myTags.length ? t("music.editMyTags") : t("music.addTags")}
        </Button>
      )}
      {me && open && (
        <TagInput type={type} id={id} mine={state.myTags} onChange={setState} onDone={() => setOpen(false)} />
      )}
    </div>
  );
}
type TagOpt = TagCount & { fresh?: boolean };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function TagInput({
  type,
  id,
  mine,
  onChange,
  onDone,
}: {
  type: ItemType;
  id: number;
  mine: string[];
  onChange: (s: ItemTags) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; items: TagOpt[] }>({ q: "", items: [] });
  const [active, setActive] = useState(0);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const saving = useRef(Promise.resolve());
  const listId = useId();
  const q = text.trim().replace(/\s+/g, " ");
  useEffect(() => {
    const n = ++seq.current;
    const load = () =>
      api<TagSuggestions>(`/tags/suggest${qs({ q })}`)
        .then((d) => {
          if (n === seq.current) setFound({ q, items: d.items });
        })
        .catch(() => {});
    const timer = setTimeout(load, q ? 120 : 0);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => setActive(0), [q]);
  const has = (n: string) => mine.some((tag) => same(tag, n));
  const items = found.q === q ? found.items : [];
  const known = items.filter((tag) => !has(tag.name)).slice(0, 8);
  const offerNew = q && !has(q) && !known.some((tag) => same(tag.name, q));
  const opts: TagOpt[] = offerNew ? [{ name: q, count: 0, fresh: true }, ...known] : known;
  const save = (body: { tags: string[] } | { tag: string }, path = "/tags") => {
    setError("");
    // one at a time, so each response is a snapshot taken after every earlier change
    saving.current = saving.current.then(() =>
      api<ItemTags>(path, { body: { type, id, ...body } })
        .then(onChange)
        .catch((e) => setError(errorText(e)))
    );
  };
  const add = (names: string[]) => {
    const fresh = names.map((s) => s.trim()).filter((s, i, a) => s && !has(s) && a.findIndex((x) => same(x, s)) === i);
    setText("");
    input.current?.focus();
    if (fresh.length) save({ tags: fresh });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setShow(true);
      const step = e.key === "ArrowDown" ? 1 : opts.length - 1;
      if (opts.length) setActive((a) => (a + step) % opts.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = show ? opts[active] : undefined;
      if (o) add([o.name]);
      else if (q) add([q]);
    } else if (e.key === ",") {
      e.preventDefault();
      if (q) add([q]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (text) setText("");
      else onDone();
    }
  };
  const typed = (v: string) => {
    setShow(true);
    if (v.includes(",")) add(v.split(","));
    else setText(v);
  };
  const focusField = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    input.current?.focus();
  };
  const openList = show && opts.length > 0;
  return (
    <div className="tag-edit w-full max-w-[560px]">
      <div className="tag-row flex items-center gap-[8px]">
        <div
          className={
            "tag-field relative flex min-h-[32px] min-w-0 flex-1 cursor-text flex-wrap items-center gap-[6px] " +
            "border border-solid border-(--control-edge) bg-site-card px-[3px] py-[2px] " +
            "shadow-[inset_0_1px_2px_var(--inset)] focus-within:border-site-accent"
          }
          onMouseDown={focusField}
        >
          {mine.map((tag) => (
            <span
              key={tag}
              className="tag-token inline-flex h-[26px] max-w-full min-w-0 items-center gap-px bg-(--accent-tint) py-0 ps-[8px] pe-px text-[13px] font-medium whitespace-nowrap text-site-ink"
            >
              <span className="tag-token-label min-w-[0] overflow-hidden text-ellipsis" title={tag}>
                {tag}
              </span>
              <button
                className={
                  "grid size-[24px] flex-none cursor-pointer place-items-center border-0 bg-none p-0 " +
                  "text-site-ink-2 [&_svg]:size-[12px] " +
                  "[&:is(:hover,:focus-visible)]:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] " +
                  "[&:is(:hover,:focus-visible)]:text-site-ink"
                }
                type="button"
                aria-label={t("music.removeTag", { tag })}
                title={t("music.remove")}
                onClick={() => save({ tag }, "/tags/remove")}
              >
                <CloseIcon />
              </button>
            </span>
          ))}
          <input
            className={
              "h-[22px] min-w-[min(120px,100%)] flex-1 border-0 bg-none px-[5px] py-0 " +
              "text-[14px] text-site-ink shadow-none outline-none"
            }
            ref={input}
            autoFocus
            value={text}
            maxLength={200}
            placeholder={mine.length ? t("music.addAnotherTag") : t("music.typeATag")}
            aria-label={t("music.addATag")}
            role="combobox"
            aria-expanded={openList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={openList ? `${listId}-${active}` : undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => typed(e.target.value)}
            onKeyDown={onKey}
            onFocus={() => setShow(true)}
            onBlur={() => setShow(false)}
          />
          {openList && (
            <ul
              className={
                "tag-suggest absolute start-[-1px] end-[-1px] top-[calc(100%+4px)] z-20 m-0 " +
                "max-h-[320px] list-none overflow-auto bg-site-card p-[4px] cursor-default " +
                "shadow-[0_6px_24px_rgba(23,21,15,0.18),0_0_0_1px_var(--line)]"
              }
              id={listId}
              role="listbox"
              aria-label={t("music.tagSuggestions")}
            >
              {!q && (
                <li
                  className="tag-suggest-head flex cursor-default items-baseline justify-between gap-[12px] px-[10px] pt-[6px] pb-[4px] text-[11px] font-semibold tracking-[0.06em] text-site-muted uppercase"
                  role="presentation"
                >
                  {t("music.recentAndPopular")}
                </li>
              )}
              {opts.map((o, i) => (
                <li
                  key={o.fresh ? "\0new" : o.name}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={
                    "flex cursor-pointer items-baseline justify-between gap-[12px] px-[10px] py-[5px] text-[14px] " +
                    (i === active
                      ? "active bg-(--fill) forced-colors:[outline:2px_solid_Highlight] forced-colors:outline-offset-[-2px]"
                      : "")
                  }
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => add([o.name])}
                >
                  <span className="min-w-0 truncate">{o.fresh ? t("music.addNewTag", { name: o.name }) : o.name}</span>
                  <small className="flex-none text-[12px] text-site-muted tabular-nums">
                    {o.fresh ? t("music.newTag") : num(o.count)}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button kind="btn small ghost h-[28px] min-h-[28px] flex-none py-0" onClick={onDone}>
          {t("music.done")}
        </Button>
      </div>
      {error && <p className="form-error small m-[6px_0_0]">{error}</p>}
    </div>
  );
}
