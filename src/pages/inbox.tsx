import { Link, useSearchParams } from "react-router-dom";
import { ago, api, invalidateMatching, qs, useApi, useAuth, useLive, useTitle } from "../lib";
import { INBOX_FILTERS, isInboxFilter, type Notifications, type NotificationsRead } from "../../shared/notifications";
import { Async, Avatar, Empty, Pager, avatarFrameClass, toolbarClass, useAction, pageTitleClass } from "../ui/base";
import { subTabsClass } from "../ui/tab-classes";
import { Button } from "../kit";
import { NoticeText } from "../ui/notice";
import { t } from "../i18n";
import { updateUnreadCounts } from "../unread";

const refreshInbox = () =>
  invalidateMatching((path) => path === "/notifications" || path.startsWith("/notifications?"));

export function Inbox() {
  const [sp] = useSearchParams();
  const page = Number(sp.get("page")) || 1;
  const selected = sp.get("filter");
  const filter = isInboxFilter(selected) ? selected : "all";
  const q = useApi<Notifications>(`/notifications${qs({ page, filter: filter === "all" ? null : filter })}`);
  const { me } = useAuth();
  const action = useAction({ immediate: true });
  useTitle(t("messages.inbox"));
  useLive((event) => {
    if (event.t === "notification") refreshInbox();
  });

  function markAllRead() {
    if (!me) return;
    void action.run(async () => {
      const result = await api<NotificationsRead>("/notifications/read-all", { body: { filter } });
      updateUnreadCounts(me.id, { unread: result.unread });
      refreshInbox();
    });
  }

  return (
    <div className="wrap page narrow max-w-[560px]">
      <h1 className={`${pageTitleClass} mb-[18px]`}>{t("messages.inbox")}</h1>
      <div className={toolbarClass}>
        <nav className={subTabsClass} aria-label={t("messages.inboxFilters")}>
          {INBOX_FILTERS.map((tab) => (
            <Link
              key={tab}
              className={tab === filter ? "active" : undefined}
              aria-current={tab === filter ? "page" : undefined}
              to={`/inbox${qs({ filter: tab === "all" ? null : tab })}`}
            >
              {t(filterLabels[tab])}
            </Link>
          ))}
        </nav>
        <Button
          kind="btn ghost small"
          type="button"
          disabled={q.loading || !q.data?.total || action.busy}
          loading={action.busy}
          onClick={markAllRead}
        >
          {t("messages.markAllRead")}
        </Button>
      </div>
      {action.error && <p role="alert">{action.error}</p>}
      <Async q={q}>
        {(d) => (
          <>
            {d.items.length ? (
              <ul className="feed m-0 list-none p-0">
                {d.items.map((n) => (
                  <li
                    key={n.id}
                    className={`flex items-center gap-3 border-b border-site-line py-2.5 ${
                      n.read
                        ? ""
                        : "unread -mx-[13px] border-s-[3px] border-s-site-accent bg-[var(--accent-faint)] ps-[10px] pe-[13px]"
                    }`}
                  >
                    {n.actor.username ? (
                      <Avatar user={{ username: n.actor.username, image: n.actor.image }} />
                    ) : (
                      <span className={`${avatarFrameClass} overflow-hidden`} />
                    )}
                    <div className="grow [&>:not(.inline,.sr-only)]:block [&>*]:overflow-hidden [&>*]:text-ellipsis">
                      {!n.read && <span className="sr-only">{t("messages.unreadNotice")}: </span>}
                      <NoticeText n={n} me={me!.username} />
                    </div>
                    <span className="muted small whitespace-nowrap">{ago(n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{t(emptyLabels[filter])}</Empty>
            )}
            <Pager total={d.total} limit={d.limit} />
          </>
        )}
      </Async>
    </div>
  );
}

const filterLabels = {
  all: "messages.inboxAll",
  unread: "messages.unreadNotice",
  messages: "messages.title",
  activity: "messages.inboxActivity",
} as const;

const emptyLabels = {
  all: "messages.inboxEmpty",
  unread: "messages.inboxEmptyUnread",
  messages: "messages.inboxEmptyMessages",
  activity: "messages.inboxEmptyActivity",
} as const;
