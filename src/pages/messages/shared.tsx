import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Link } from "react-router-dom";
import { clearSentDraft } from "../../composer";
import { SendIcon, ChevLeftIcon, MoreIcon } from "../../icons";
import { locale, t } from "../../i18n";
import { Button } from "../../kit";
import { api, date, liveSend, mutate, userUrl } from "../../lib";
import { BARE_URL } from "../../md";
import { Avatar, useAction } from "../../ui/base";
import { updateUnreadCounts } from "../../unread";
import { UserLabels } from "../../ui/user-labels";
import { Username } from "../../ui/username";
import type { BlockResult } from "../../../shared/blocks";
import { DM_REACTIONS } from "../../../shared/dm";
import type { DmClientMessage, DmLink, DmLinkPreview, DmMessageContext, DmMute, DmUser } from "../../../shared/dm";
import { applyDmEvent, type Msg } from "../../dm";

export const conversationHeadClass =
  "dm-head relative z-1 flex items-center gap-[10px] bg-site-card px-[18px] py-[12px] [box-shadow:0_1px_0_var(--line)] [&>.astryx-button]:ms-auto";
export const conversationBackClass = "dm-back ms-[-8px] p-[6px] text-site-ink";
export const mobileConversationBackClass = `${conversationBackClass} hidden [@media(max-width:800px)]:inline-flex`;
export const conversationWhoClass =
  "dm-who flex min-w-0 flex-1 items-center gap-[10px] text-site-ink [&:hover]:text-site-link [&:hover]:no-underline";
export const conversationWhoLabelClass = "flex min-w-0 flex-col leading-[1.2]";
export const conversationScrollClass =
  "dm-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-[18px] py-[16px]";
export const conversationStartClass = "dm-start muted small mx-auto mt-[8px] mb-[20px] max-w-[440px] text-center";
export const messageListClass = "dm-msgs m-0 flex list-none flex-col p-0";
export const messageItemClass =
  "flex flex-col items-start mt-[10px] [content-visibility:auto] [contain-intrinsic-block-size:auto_48px] [&.joined]:mt-[3px] [&.mine]:items-end";

export function useConversationMute(path: string, userId: number) {
  const action = useAction({ immediate: true });
  const setMuted = (muted: boolean) =>
    action.run(async () => {
      const reply = await api<DmMute>(`${path}/mute`, { body: { muted } });
      applyDmEvent(reply);
      updateUnreadCounts(userId, { dm: reply.counts });
    });
  return { ...action, setMuted };
}

const clock = (at: number) => new Date(at * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const sameDay = (a: number, b: number) => new Date(a * 1000).toDateString() === new Date(b * 1000).toDateString();
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function dayLabel(at: number) {
  const now = Date.now() / 1000;
  if (sameDay(at, now)) return t("messages.today");
  if (sameDay(at, now - 86400)) return t("messages.yesterday");
  return date(at);
}

export const setBlocked = (username: string, block: boolean) =>
  api<BlockResult>("/block", { body: { username, block } });

const MAX_COMPOSER_HEIGHT = 160;

export function Composer({
  onSend,
  max,
  typing,
  placeholder,
}: {
  onSend: (body: string) => Promise<void>;
  max: number;
  typing?: DmClientMessage;
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const typed = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);

  const send = async () => {
    const draft = text;
    const body = draft.trim();
    if (!body || busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      await onSend(body);
      setText((current) => clearSentDraft(current, draft));
      setError("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      busy.current = false;
      setSending(false);
      box.current?.focus();
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };

  const key = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const change = (value: string) => {
    setText(value);
    // Typing pings are throttled to one every two seconds.
    if (typing && Date.now() - typed.current > 2000) {
      typed.current = Date.now();
      liveSend(typing);
    }
  };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    const h = el.scrollHeight + 2;
    el.style.height = Math.min(MAX_COMPOSER_HEIGHT, h) + "px";
    el.style.overflowY = h > MAX_COMPOSER_HEIGHT ? "auto" : "hidden";
  }, [text]);

  return (
    <form
      className="dm-composer bg-site-card p-[10px_18px_14px] [box-shadow:0_-1px_0_var(--line)] [.dm-closed+&]:pt-0 [.dm-closed+&]:shadow-none"
      onSubmit={submit}
      aria-busy={sending}
    >
      {error && (
        <p className="form-error mx-0 mt-0 mb-[8px]" role="alert">
          {error}
        </p>
      )}
      <div className="dm-composer-row flex items-end gap-[8px]">
        <textarea
          ref={box}
          className="native-input max-h-[160px] min-h-[44px] min-w-0 flex-1 resize-none rounded-none p-[9px_12px] text-site-ink [font:inherit] [line-height:1.4] focus:[outline:none]"
          rows={1}
          value={text}
          maxLength={max}
          placeholder={placeholder}
          aria-label={t("messages.message")}
          name="message"
          autoFocus
          onKeyDown={key}
          onChange={(e) => change(e.target.value)}
        />
        <Button
          kind="btn m-0 h-[44px] min-h-[44px] flex-none"
          type="submit"
          aria-label={t("messages.send")}
          loading={sending}
          disabled={!text.trim() || sending}
        >
          <SendIcon />
        </Button>
      </div>
      {text.length > max - 200 && (
        <span className="muted small">{t("messages.charsLeft", { count: max - text.length })}</span>
      )}
    </form>
  );
}

export function Head({ user, back, children }: { user: DmUser; back: string; children?: ReactNode }) {
  return (
    <header className={conversationHeadClass}>
      <Link to={back} className={mobileConversationBackClass} aria-label={t("messages.backToConversations")}>
        <ChevLeftIcon />
      </Link>
      <Link to={userUrl(user.username)} className={conversationWhoClass}>
        <Avatar user={user} size={36} plain />
        <span className={conversationWhoLabelClass}>
          <b>
            <Username user={user} /> <UserLabels name={user.username} />
          </b>
          {user.realname && <span className="muted small">{user.realname}</span>}
        </span>
      </Link>
      {children}
    </header>
  );
}

export const moreButton = () =>
  ({
    label: t("messages.moreActions"),
    variant: "secondary",
    className: "more-btn",
    children: <MoreIcon />,
  }) as const;

type Paged<M> = { messages: M[]; more: boolean };

// Stick to the newest message, but hold the view still when earlier messages are prepended.
const nearBottom = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 80;

export function useMessagePane<M extends Msg, T extends Paged<M>>(path: string, data: T | null, myId: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const keep = useRef<number | null>(null);
  const pinned = useRef(true);
  const seenLast = useRef(0);
  const [older, setOlder] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [context, setContext] = useState<(DmMessageContext<M> & { anchor: { id: number } }) | null>(null);
  const contextChanges = useRef(new Set<Map<number, Partial<Msg>>>());
  const anchor = context?.anchor;
  const target = anchor?.id ?? 0;
  const shown = context ?? data;
  const last = data?.messages.at(-1);
  const lastId = last?.id ?? 0;
  const firstId = shown?.messages[0]?.id ?? 0;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (keep.current != null) {
      el.scrollTop = el.scrollHeight - keep.current;
      keep.current = null;
    } else if (!target) {
      const arrived = seenLast.current !== 0 && lastId !== seenLast.current;
      if (!arrived || pinned.current || last?.from === myId) {
        el.scrollTop = el.scrollHeight;
        setUnseen(false);
      } else {
        setUnseen(true);
      }
    }
    seenLast.current = lastId;
  }, [lastId, firstId, target]);

  useLayoutEffect(() => {
    if (!anchor) return;
    const frame = requestAnimationFrame(() => {
      const el = scroller.current;
      if (!el) return;
      const message = el.querySelector<HTMLElement>(`[data-message-id="${anchor.id}"]`);
      message?.focus({ preventScroll: true });
      message?.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    pinned.current = nearBottom(el);
    if (pinned.current) setUnseen(false);
  };

  const jumpToLatest = () => {
    if (context) {
      setContext(null);
      keep.current = null;
      seenLast.current = 0;
    }
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    setUnseen(false);
  };

  const loadOlder = async () => {
    if (older) return;
    setOlder(true);
    setOlderFailed(false);
    const changes = new Map<number, Partial<Msg>>();
    if (context) contextChanges.current.add(changes);
    try {
      const r = await api<T>(`${path}?before=${firstId}`);
      const el = scroller.current;
      if (context) {
        setContext((current) => {
          if (current?.anchor !== context.anchor || current.messages[0]?.id !== firstId) return current;
          if (el && r.messages.length) keep.current = el.scrollHeight - el.scrollTop;
          const earlier = r.messages.map((m) => ({ ...m, ...changes.get(m.id) }));
          return { ...current, messages: [...earlier, ...current.messages], more: r.more };
        });
        return;
      }
      if (el && r.messages.length) keep.current = el.scrollHeight - el.scrollTop;
      mutate<T>(path, (x) => {
        const earlier = r.messages.filter((m) => !x.messages.some((y) => y.id === m.id));
        return { ...x, messages: [...earlier, ...x.messages], more: r.more };
      });
    } catch {
      setOlderFailed(true);
    } finally {
      contextChanges.current.delete(changes);
      setOlder(false);
    }
  };

  const openContext = async (id: number, signal: AbortSignal) => {
    const changes = new Map<number, Partial<Msg>>();
    contextChanges.current.add(changes);
    try {
      const page = await api<DmMessageContext<M>>(`${path}/context/${id}`, { signal });
      if (signal.aborted) return;
      if (changes.get(id)?.deleted) throw new Error(t("messages.searchMessageUnavailable"));
      keep.current = null;
      setOlderFailed(false);
      const messages = page.messages.map((m) => ({ ...m, ...changes.get(m.id) }));
      setContext({ ...page, messages, anchor: { id } });
    } finally {
      contextChanges.current.delete(changes);
    }
  };

  const updateContext = (id: number, change: Partial<Msg>) => {
    for (const changes of contextChanges.current) {
      const previous = changes.get(id);
      if (!previous?.deleted) changes.set(id, { ...previous, ...change });
    }
    setContext((page) =>
      page?.messages.some((m) => m.id === id)
        ? { ...page, messages: page.messages.map((m) => (m.id === id ? { ...m, ...change } : m)) }
        : page
    );
  };

  return {
    scroller,
    older,
    olderFailed,
    loadOlder,
    lastId,
    unseen,
    onScroll,
    jumpToLatest,
    shown,
    target,
    openContext,
    updateContext,
  };
}

export function useTypingScroll(scroller: RefObject<HTMLDivElement | null>, count: number) {
  const previous = useRef(count);
  useLayoutEffect(() => {
    if (previous.current === count) return;
    previous.current = count;
    const el = scroller.current;
    if (el && nearBottom(el)) el.scrollTop = el.scrollHeight;
  }, [count, scroller]);
}

// Only mark read while the tab is actually visible.
export function useMarkRead(unread: number, lastId: number, mark: () => void) {
  useEffect(() => {
    if (!unread) return;
    const run = () => {
      if (document.visibilityState === "visible") mark();
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [unread, lastId]);
}

function Reactions({
  m,
  myId,
  who,
  canReact,
  onReact,
}: {
  m: Msg;
  myId: number;
  who: (id: number) => string;
  canReact: boolean;
  onReact: (emoji: string) => void;
}) {
  if (!m.reactions.length) return null;
  return (
    <div className="dm-reactions mt-[3px] flex max-w-[min(78%,560px)] flex-wrap gap-[4px] [.dm-msgs_li.mine_&]:justify-end">
      {m.reactions.map((r) => {
        const names = r.users.map(who).join(", ");
        return (
          <button
            type="button"
            key={r.emoji}
            className="dm-reaction inline-flex h-[24px] cursor-pointer items-center gap-[4px] border-0 bg-(--fill) px-[8px] py-0 text-site-ink-2 [font:inherit] [font-size:13px] [font-weight:500] aria-pressed:bg-(--accent-faint) aria-pressed:text-site-ink disabled:cursor-default [&:not(:disabled):hover]:bg-[color-mix(in_srgb,var(--fill)_88%,var(--ink))] [&[aria-pressed=true]:not(:disabled):hover]:bg-[color-mix(in_srgb,var(--accent-faint)_85%,var(--ink))]"
            title={names}
            aria-label={`${r.emoji} ${names}`}
            aria-pressed={r.users.includes(myId)}
            disabled={!canReact}
            onClick={() => onReact(r.emoji)}
          >
            <span aria-hidden>{r.emoji}</span>
            {r.users.length > 1 && <span>{r.users.length}</span>}
          </button>
        );
      })}
    </div>
  );
}

const LINKS = new RegExp(`(${BARE_URL.source})`, "g");
const OUT = { target: "_blank", rel: "noopener noreferrer nofollow ugc" } as const;

function linked(parts: string[]) {
  return parts.map((s, i) =>
    i % 2 ? (
      <a key={i} href={s} {...OUT}>
        {s}
      </a>
    ) : (
      s
    )
  );
}

const previews = new Map<string, Promise<DmLinkPreview | null>>();
const PREVIEW_LIMIT = 128;

function previewOf(key: string): Promise<DmLinkPreview | null> {
  const cached = previews.get(key);
  if (cached) {
    previews.delete(key);
    previews.set(key, cached);
    return cached;
  }
  const req = api<DmLink>(`/dm/link?${key}`).then(
    (r) => r.preview,
    () => {
      if (previews.get(key) === req) previews.delete(key);
      return null;
    }
  );
  previews.set(key, req);
  if (previews.size > PREVIEW_LIMIT) {
    const oldest = previews.keys().next();
    if (!oldest.done) previews.delete(oldest.value);
  }
  return req;
}

function LinkCard({ where, url }: { where: string; url: string }) {
  const [p, setP] = useState<DmLinkPreview | null>(null);
  const [broken, setBroken] = useState(false);
  const card = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    let live = true;
    previewOf(`${where}&url=${encodeURIComponent(url)}`).then((v) => live && setP(v));
    return () => {
      live = false;
    };
  }, [where, url]);

  // arriving after the messages, so keep the newest in view if that's where the reader was
  useLayoutEffect(() => {
    const el = card.current;
    const pane = el?.closest(".dm-scroll");
    if (!el || !pane) return;
    if (pane.scrollHeight - pane.scrollTop - pane.clientHeight - el.offsetHeight < 120) {
      pane.scrollTop = pane.scrollHeight;
    }
  }, [p]);

  if (!p) return null;
  return (
    <a
      ref={card}
      className="dm-link mt-[4px] flex max-h-[96px] w-[min(78%,380px)] overflow-hidden rounded-[4px] bg-site-card text-site-ink no-underline [box-shadow:inset_0_0_0_1px_var(--line)] [&:hover]:bg-(--fill) [&:hover]:text-site-link"
      href={p.url}
      {...OUT}
    >
      {p.image && !broken && (
        <img
          className="w-[96px] flex-none bg-(--fill) object-cover"
          src={`/api/dm/link/picture/${p.image}`}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
        />
      )}
      <span className="dm-link-text flex min-w-0 flex-col justify-center gap-[2px] p-[8px_10px] text-[14px] leading-[1.35]">
        {p.site && <span className="dm-link-site truncate text-[13px] text-site-muted">{p.site}</span>}
        <b className="truncate font-semibold">{p.title}</b>
        {p.description && (
          <span className="dm-link-desc line-clamp-2 text-[13px] text-site-muted">{p.description}</span>
        )}
      </span>
    </a>
  );
}

export const messageMetadataClass =
  "dm-meta muted small flex items-center gap-[6px] pt-[4px] pb-[2px] text-[13px] leading-[1.3]";
const metadataActionKind = "link small h-auto min-h-0 p-0 text-[13px] font-medium leading-[1.3]";
const bubbleClass =
  "dm-bubble min-w-0 rounded-[4px] border-0 p-[8px_13px] text-start wrap-anywhere whitespace-pre-wrap [font:inherit] focus:not-focus-visible:[outline:none] focus-visible:[outline:2px_solid_var(--link)] focus-visible:outline-offset-[2px] [.dm-msgs>[data-message-target]_&]:[outline:2px_solid_var(--link)] [.dm-msgs>[data-message-target]_&]:outline-offset-[2px]";

export const Bubble = memo(function Bubble({
  m,
  mine,
  myId,
  who,
  links,
  open,
  onToggle,
  unsendable,
  onUnsend,
  onReport,
  canReact,
  reactionPending = false,
  onReact,
}: {
  m: Msg;
  mine: boolean;
  myId: number;
  who: (id: number) => string;
  links: string | null;
  open: boolean;
  onToggle: (id: number) => void;
  unsendable: boolean;
  onUnsend: (id: number) => void;
  onReport: (id: number) => void;
  canReact: boolean;
  reactionPending?: boolean;
  onReact: (id: number, emoji: string) => void;
}) {
  const text = links && !m.deleted ? m.body : null;
  const parsed = useMemo(() => {
    if (text === null) return null;
    const parts = text.split(LINKS);
    return { body: linked(parts), url: parts[1] };
  }, [text]);
  if (m.deleted)
    return (
      <div
        className={`${bubbleClass} gone max-w-[min(78%,560px)] cursor-default bg-transparent text-site-muted [box-shadow:inset_0_0_0_1px_var(--line)] [font-style:italic]`}
      >
        {t("messages.messageDeleted")}
      </div>
    );
  let action = null;
  if (!mine)
    action = (
      <Button kind={metadataActionKind} type="button" onClick={() => onReport(m.id)}>
        {t("messages.report")}
      </Button>
    );
  else if (unsendable)
    action = (
      <Button kind={metadataActionKind} type="button" onClick={() => onUnsend(m.id)}>
        {t("messages.unsend")}
      </Button>
    );
  return (
    <>
      <div className="dm-bubble-row flex max-w-[min(calc(78%+36px),596px)] items-start gap-[4px] [.dm-msgs_li.mine_&]:flex-row-reverse">
        <div
          className={`${bubbleClass} bg-(--fill) text-site-ink [&:is(:hover,[aria-expanded=true])]:bg-[color-mix(in_srgb,var(--fill)_88%,var(--ink))] [.dm-msgs_li.mine_&]:bg-site-accent [.dm-msgs_li.mine_&]:text-site-on-accent [.dm-msgs_li.mine_&:is(:hover,[aria-expanded=true])]:bg-[color-mix(in_srgb,var(--accent)_82%,#000)] [&_a]:text-inherit [&_a]:underline [&_a]:underline-offset-[2px]`}
          title={clock(m.at)}
        >
          {parsed?.body ?? m.body}
        </div>
        <Button
          kind="dm-actions-toggle size-[32px] flex-[0_0_32px] p-0 text-site-ink-2 [&:is(:hover,[aria-expanded=true])]:bg-(--fill) [&:is(:hover,[aria-expanded=true])]:text-site-ink"
          type="button"
          aria-label={t("messages.messageActions")}
          aria-expanded={open}
          onClick={() => onToggle(m.id)}
        >
          <MoreIcon />
        </Button>
      </div>
      {links && parsed?.url && <LinkCard where={links} url={parsed.url} />}
      <Reactions
        m={m}
        myId={myId}
        who={who}
        canReact={canReact && !reactionPending}
        onReact={(emoji) => onReact(m.id, emoji)}
      />
      {open && canReact && (
        <div
          className="dm-picker mt-[4px] flex gap-[2px] bg-site-panel p-[2px]"
          role="group"
          aria-label={t("messages.react")}
        >
          {DM_REACTIONS.map((e) => {
            const on = m.reactions.some((r) => r.emoji === e && r.users.includes(myId));
            return (
              <button
                type="button"
                className="h-[30px] w-[32px] cursor-pointer border-0 bg-transparent text-[17px] leading-none [&:hover:not([aria-pressed=true])]:bg-(--fill) aria-pressed:bg-(--accent-faint)"
                key={e}
                aria-pressed={on}
                disabled={reactionPending}
                onClick={() => onReact(m.id, e)}
              >
                {e}
              </button>
            );
          })}
        </div>
      )}
      {open && (
        <div className={messageMetadataClass}>
          {clock(m.at)}
          {action && (
            <>
              <span className="dm-dot opacity-60" aria-hidden>
                ·
              </span>
              {action}
            </>
          )}
        </div>
      )}
    </>
  );
});

export const DayDivider = ({ prev, at }: { prev: Msg | undefined; at: number }) =>
  !prev || !sameDay(prev.at, at) ? (
    <div className="dm-day self-stretch text-center [margin:10px_0_12px]">
      <span className="bg-[color:var(--panel)] px-[10px] py-[2px] text-[13px] text-site-muted">{dayLabel(at)}</span>
    </div>
  ) : null;

export function JumpToLatest({ show, onJump, context }: { show: boolean; onJump: () => void; context?: boolean }) {
  if (!show) return null;
  return (
    <Button kind="btn small dm-jump my-[6px] self-center" type="button" onClick={onJump}>
      {t(context ? "messages.backToLatest" : "messages.newMessagesBelow")}
    </Button>
  );
}

export function Older({
  more,
  older,
  failed = false,
  loadOlder,
}: {
  more: boolean;
  older: boolean;
  failed?: boolean;
  loadOlder: () => void;
}) {
  if (!more) return null;
  let label = t("messages.showEarlier");
  if (older) label = t("messages.loading");
  else if (failed) label = t("common.tryAgain");
  return (
    <div className="dm-older mb-[12px] text-center">
      {failed && !older && (
        <p className="form-error small" role="alert">
          {t("messages.earlierFailed")}
        </p>
      )}
      <Button kind="link small" type="button" onClick={loadOlder}>
        {label}
      </Button>
    </div>
  );
}

export const closedMessageClass =
  "dm-closed muted m-0 px-[18px] py-[12px] text-center [box-shadow:0_-1px_0_var(--line)]";

export function Blocked({ name, onUnblock }: { name: string; onUnblock: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const unblock = () => {
    setBusy(true);
    onUnblock().finally(() => setBusy(false));
  };
  return (
    <p className={closedMessageClass}>
      {t("messages.blockedLine", { name })}{" "}
      <Button kind="link" type="button" loading={busy} onClick={unblock}>
        {t("messages.unblock")}
      </Button>
    </p>
  );
}
