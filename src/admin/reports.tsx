import { type ReactNode, useEffect, useState } from "react";
import { Suspense } from "../suspense";
import { Link } from "react-router-dom";
import { RightIcon } from "../icons";
import { Button, Input, Select } from "../kit";
import { ago, api, dateTime, imageUrl, invalidateMatching, useApi, useAuth, useTitle } from "../lib";
import { Async, badgeOffClass, Empty, Pager } from "../ui/base";
import { subTabsClass } from "../ui/tab-classes";
import { CHECK, NOTE, PICKED_BG, TOOLBAR, usePermission } from "./common";
import { REASONS, TYPES, adminUrl, outcomeLabel, reasonLabel, typeLabel, useQuery, useConfirm } from "./common";
import type { AdminKey } from "./common";
import { t, tx } from "./i18n";
import { reportsApi } from "./sections";
import { ListeningInvestigationView } from "./listening";
import type {
  ReportResolved,
  ReportsClosed,
  ReportTimeline,
  ReportTimelineEvent,
  StaffReport,
  StaffReportList,
} from "../../shared/admin";
import { actionLabel } from "./audit";

type Decision = "dismiss" | "remove" | "suspend" | "mute";
type Option = [string, string];

const THIS_TYPE: Partial<Record<string, AdminKey>> = {
  shout: "admin.thisShout",
  wiki: "admin.thisWiki",
  journal: "admin.thisJournal",
  event: "admin.thisEvent",
  playlist: "admin.thisPlaylist",
  obsession: "admin.thisObsession",
  image: "admin.thisImage",
  dm: "admin.thisDm",
  group: "admin.thisGroup",
};
const THIS_TYPE_BY: Partial<Record<string, AdminKey>> = {
  shout: "admin.thisShoutBy",
  wiki: "admin.thisWikiBy",
  journal: "admin.thisJournalBy",
  event: "admin.thisEventBy",
  playlist: "admin.thisPlaylistBy",
  obsession: "admin.thisObsessionBy",
  image: "admin.thisImageBy",
  dm: "admin.thisDmBy",
  group: "admin.thisGroupBy",
};
const GONE: Record<string, AdminKey> = { dm: "admin.goneDm", group: "admin.goneGroup" };
const sentences = (...parts: string[]) => parts.filter(Boolean).join(" ");

function decisionCopy(r: StaffReport, action: Decision) {
  const isUser = r.type === "user";
  const dm = r.type === "dm" || r.type === "group";
  const author = r.author ?? t("admin.aDeletedUser");
  const by = r.author ? THIS_TYPE_BY[r.type] : undefined;
  let what: string;
  if (isUser) what = t("admin.whoseProfile", { name: author });
  else if (by) what = t(by, { name: author });
  else what = t(THIS_TYPE[r.type] ?? "admin.thisItem");
  const gone = t(GONE[r.type] ?? "admin.goneDefault");
  const others = r.others ? t("admin.othersClosed", { count: r.others }) : "";
  switch (action) {
    case "dismiss":
      return {
        title: t("admin.dismissReport"),
        action: t("admin.dismiss"),
        body: <p>{sentences(t("admin.dismissBody", { what }), others)}</p>,
      };
    case "remove":
      return {
        title: dm ? t("admin.removeMessage") : t("admin.removeContent"),
        action: t("admin.remove"),
        danger: true,
        body: <p>{sentences(t(dm ? "admin.removeWhat" : "admin.deleteWhat", { what }), gone, others)}</p>,
      };
    case "suspend": {
      let text = t("admin.suspendFromPosting", { name: author });
      if (!isUser) text = t(dm ? "admin.removeAndSuspendDm" : "admin.deleteAndSuspend", { what, name: author });
      return {
        title: isUser ? t("admin.suspendAccount") : t("admin.removeAndSuspend"),
        action: isUser ? t("admin.suspend") : t("admin.removeAndSuspend"),
        danger: true,
        body: <p>{sentences(text, others)}</p>,
      };
    }
    case "mute":
      return {
        title: t("admin.removeAndMuteTitle"),
        action: t("admin.removeAndMute"),
        danger: true,
        body: <p>{sentences(t("admin.removeAndMuteBody", { what, name: author }), others)}</p>,
      };
  }
}

const PILL = "text-[12px] font-semibold text-[var(--link)]";
const REPORT_QUOTE =
  "m-0 max-h-[220px] overflow-auto border-s-[3px] border-solid border-[var(--line)] " +
  "py-[2px] ps-[12px] text-[15px] wrap-anywhere";
const ITEM = "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-b border-solid border-[var(--line)] px-3 py-[14px]";
const BODY = "flex min-w-0 flex-col gap-[6px] [&_p]:m-0";
const ACTIONS = "mt-1 flex flex-wrap items-center gap-2";
const PICK = "flex w-6 justify-center [&_.astryx-checkbox-indicator]:size-[18px]";
const CATALOGUE = new Set(["artist", "album"]);
const AUTHOR_LINE: Record<string, AdminKey> = {
  user: "admin.authorAccount",
  image: "admin.authorUploaded",
  dm: "admin.authorSent",
  group: "admin.authorSent",
};

function reportTitle(r: StaffReport) {
  if (r.type === "user" && r.author) return r.author;
  if (r.type === "album" && r.text) return r.text;
  return r.where;
}

function timelineLabel(event: ReportTimelineEvent) {
  if (event.kind === "opened") return t("admin.reportOpened", { reason: reasonLabel(event.reason) });
  if (event.kind === "closed") return t("admin.reportClosed", { outcome: outcomeLabel(event.outcome) });
  return actionLabel(event.action);
}

function Timeline({ id }: { id: number }) {
  const q = useApi<ReportTimeline>(`/admin/reports/${id}/timeline`);
  return (
    <Async q={q}>
      {({ events }) => (
        <ol className="small m-0 list-none border-s-[3px] border-solid border-[var(--line)] p-0 ps-[14px] wrap-anywhere">
          {events.map((event) => (
            <li key={event.kind === "audit" ? event.id : event.kind} className="py-[4px]">
              <b>{timelineLabel(event)}</b>
              {" · "}
              <time dateTime={new Date(event.at * 1000).toISOString()}>{dateTime(event.at)}</time>
              {event.actor && <> · {t("admin.timelineActor", { name: event.actor })}</>}
              {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Async>
  );
}

function ReportFooter({ id, children }: { id: number; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={ACTIONS}>
        {children}
        <Button kind="btn ghost small" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t("admin.reportTimeline")}
        </Button>
      </div>
      {open && (
        <Suspense
          fallback={
            <p className="muted small" role="status">
              {t("admin.loading")}
            </p>
          }
        >
          <Timeline id={id} />
        </Suspense>
      )}
    </>
  );
}

export function Reports() {
  const can = usePermission();
  const { refresh } = useAuth();
  const [sp, set] = useQuery();
  const [modal, ask] = useConfirm();
  const status = sp.get("status") || "open";
  const type = sp.get("type") || "";
  const reason = sp.get("reason") || "";
  const page = sp.get("page") || "";
  const q = useApi<StaffReportList>(reportsApi(sp));
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const counts = q.data;
  useTitle(t("admin.navReports"));
  useEffect(() => setPicked(new Set()), [status, type, reason, page]);
  const done = () => {
    q.reload();
    invalidateMatching((path) => path.startsWith("/admin/reports/") && path.endsWith("/timeline"));
    refresh();
    setPicked(new Set());
  };
  const decide = (r: StaffReport, action: Decision) => {
    ask({
      ...decisionCopy(r, action),
      note: t("admin.resolutionNote"),
      run: (note) => api<ReportResolved>(`/admin/reports/${r.id}`, { body: { action, note } }).then(done),
    });
  };
  const dismissPicked = () =>
    ask({
      title: t("admin.dismissReports", { count: picked.size }),
      action: t("admin.dismissAll"),
      note: t("admin.resolutionNote"),
      body: <p>{t("admin.dismissReportsBody")}</p>,
      run: (note) => api<ReportsClosed>("/admin/reports/bulk", { body: { ids: [...picked], note } }).then(done),
    });
  const merge = (r: StaffReport, other: string, keep: "reported" | "duplicate") => {
    const [from, into] = keep === "reported" ? [other, r.where] : [r.where, other];
    ask({
      title: t("admin.mergeInto", { name: into }),
      action: t("admin.merge"),
      danger: true,
      note: t("admin.resolutionNote"),
      body: <p>{t("admin.mergeArtistsBody", { names: `“${from}”`, name: into })}</p>,
      run: (note) =>
        api<ReportResolved>(`/admin/reports/${r.id}`, { body: { action: "merge", keep, note } }).then(done),
    });
  };
  const togglePick = (id: number, on: boolean) => {
    const n = new Set(picked);
    if (on) n.add(id);
    else n.delete(id);
    setPicked(n);
  };
  return (
    <>
      {modal}
      <div className={TOOLBAR}>
        <div className={`${subTabsClass} [&_button]:min-h-10`} role="group" aria-label={t("admin.status")}>
          {(
            [
              ["open", "admin.flagsOpen"],
              ["closed", "admin.flagsResolved"],
              ["all", "admin.flagsAll"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              className={status === k ? "active" : ""}
              aria-pressed={status === k}
              onClick={() => set({ status: k === "open" ? "" : k })}
            >
              {k === "open" && q.data ? t("admin.labelCount", { label: t(l), count: q.data.open }) : t(l)}
            </button>
          ))}
        </div>
        {counts && (
          <div className="row">
            <Select
              label={t("admin.type")}
              value={type}
              onChange={(v) => set({ type: v })}
              options={[
                ["", t("admin.allTypes")],
                ...TYPES.map(
                  (k): Option => [k, t("admin.labelCount", { label: typeLabel(k), count: counts.byType[k] ?? 0 })]
                ),
              ]}
            />
            <Select
              label={t("admin.reason")}
              value={reason}
              onChange={(v) => set({ reason: v })}
              options={[
                ["", t("admin.allReasons")],
                ...REASONS.map(
                  (k): Option => [k, t("admin.labelCount", { label: reasonLabel(k), count: counts.byReason[k] ?? 0 })]
                ),
              ]}
            />
          </div>
        )}
      </div>
      <Async q={q}>
        {(d) => {
          const open = d.items.filter((r) => r.status === "open");
          return (
            <>
              {can("reports.manage") && open.length > 0 && (
                <div className="bulk-bar flex min-h-[44px] flex-wrap border-y border-solid border-[var(--line)] px-3 py-[6px] items-center gap-[12px] [&_:is(.form-error,.form-ok)]:m-0">
                  <label className={CHECK}>
                    <span className={PICK}>
                      <Input
                        type="checkbox"
                        aria-label={t("admin.selectAllOnPage")}
                        checked={picked.size > 0 && picked.size === open.length}
                        onChange={(e) => setPicked(new Set(e.target.checked ? open.map((r) => r.id) : []))}
                      />
                    </span>
                    {t("admin.selectAll")}
                  </label>
                  {picked.size > 0 && (
                    <Button kind="btn ghost small" type="button" onClick={dismissPicked}>
                      {t("admin.dismissSelected", { count: picked.size })}
                    </Button>
                  )}
                </div>
              )}
              {d.items.length === 0 && (
                <Empty>{status === "open" ? t("admin.nothingWaiting") : t("admin.noReportsMatch")}</Empty>
              )}
              <ul className="m-0 list-none p-0">
                {d.items.map((r) => {
                  const dm = r.type === "dm" || r.type === "group";
                  const automatic = r.reason === "listening";
                  const catalogue = CATALOGUE.has(r.type);
                  const canRemove = r.exists && r.type !== "user" && !catalogue && !r.removed;
                  const when = <span title={dateTime(r.createdAt)}>{ago(r.createdAt)}</span>;
                  const dup = r.exists && r.duplicate?.link && can("catalogue.manage") ? r.duplicate : null;
                  const canMute = r.exists && dm && r.author && !r.authorStaff && !r.authorMuted && !r.authorBanned;
                  const canSuspend =
                    r.exists && !catalogue && r.author && !r.authorStaff && !r.authorSuspended && !r.authorBanned;
                  let authorState = null;
                  if (r.authorBanned) authorState = <span className="muted"> {t("admin.bannedParen")}</span>;
                  else if (r.authorSuspended) authorState = <span className="muted"> {t("admin.suspendedParen")}</span>;
                  return (
                    <li key={r.id} className={`${ITEM} ${picked.has(r.id) ? PICKED_BG : ""}`}>
                      <div className={PICK}>
                        {r.status === "open" && can("reports.manage") && (
                          <Input
                            type="checkbox"
                            aria-label={t("admin.selectReport", { id: r.id })}
                            checked={picked.has(r.id)}
                            onChange={(e) => togglePick(r.id, e.target.checked)}
                          />
                        )}
                      </div>
                      <div className={BODY}>
                        <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
                          <b className="font-site-display text-[17px] leading-6 wrap-anywhere">{reportTitle(r)}</b>
                          <span className={badgeOffClass}>{reasonLabel(r.reason)}</span>
                          {!r.exists && <span className="muted small">{t("admin.noLongerExists")}</span>}
                          {r.editedSince && <span className="muted small">{t("admin.editedSinceReported")}</span>}
                          {r.removed && <span className="muted small">{t("admin.removedFromConversation")}</span>}
                          {r.others > 0 && r.status === "open" && (
                            <span className={PILL}>{t("admin.moreReports", { count: r.others })}</span>
                          )}
                        </div>
                        <p className="muted small">
                          {r.type !== "user" && `${typeLabel(r.type)} · `}
                          {!catalogue && (
                            <>
                              {tx(AUTHOR_LINE[r.type] ?? "admin.authorWritten", {
                                author: r.author ? (
                                  <Link to={adminUrl(r.author)}>
                                    <Username name={r.author} />
                                  </Link>
                                ) : (
                                  t("admin.aDeletedUser")
                                ),
                              })}
                              {authorState}
                              {r.authorMuted && <span> {t("admin.messagingOffParen")}</span>}
                              {r.authorStaff && <span> {t("admin.staffParen")}</span>}
                              {" · "}
                            </>
                          )}
                          {automatic
                            ? tx("admin.flaggedAutomatically", { ago: when })
                            : tx("admin.reportedBy", {
                                reporter: r.reporter ? (
                                  <Link to={adminUrl(r.reporter)}>
                                    <Username name={r.reporter} />
                                  </Link>
                                ) : (
                                  t("admin.aDeletedUser")
                                ),
                                ago: when,
                              })}
                          {r.link && (
                            <>
                              {" · "}
                              <Link className="whitespace-nowrap" to={dm ? `${r.link}?report=${r.id}` : r.link}>
                                {dm ? t("admin.openTranscript") : t("admin.viewInContext")} <RightIcon />
                              </Link>
                            </>
                          )}
                        </p>
                        {r.detail && !automatic && (
                          <p className="text-[15px] wrap-anywhere">
                            {tx("admin.reportersNote", {
                              label: <b>{t("admin.reportersNoteLabel")}</b>,
                              note: r.detail,
                            })}
                          </p>
                        )}
                        {r.type === "image" && (
                          <img
                            className="block max-h-[240px] max-w-[min(240px,100%)] object-contain"
                            src={imageUrl(r.text, "small")}
                            alt=""
                            loading="lazy"
                          />
                        )}
                        {r.duplicate && (
                          <p>
                            {tx("admin.duplicateOf", {
                              artist: r.duplicate.link ? (
                                <Link to={r.duplicate.link}>{r.duplicate.name}</Link>
                              ) : (
                                <b>{r.duplicate.name}</b>
                              ),
                            })}
                            {!r.duplicate.link && <span className="muted"> · {t("admin.noLongerExists")}</span>}
                          </p>
                        )}
                        {r.type !== "image" && !catalogue && (
                          <blockquote
                            className={`${REPORT_QUOTE} ${dm ? "whitespace-pre-wrap" : "whitespace-pre-line"}`}
                          >
                            {(automatic ? r.detail : r.text) || <span className="muted">{t("admin.emptyParen")}</span>}
                          </blockquote>
                        )}
                        {automatic && <ListeningInvestigationView id={r.id} />}
                        {r.status === "closed" && (
                          <p className="muted small">
                            {t("admin.resolvedByOutcome", {
                              ago: ago(r.resolvedAt ?? 0),
                              name: r.resolver || t("admin.aDeletedModerator"),
                              outcome: outcomeLabel(r.outcome),
                            })}
                            {r.note && <span className={NOTE}>“{r.note}”</span>}
                          </p>
                        )}
                        <ReportFooter id={r.id}>
                          {r.status === "open" && can("reports.manage") && (
                            <>
                              <Button kind="btn ghost small" type="button" onClick={() => decide(r, "dismiss")}>
                                {t("admin.dismiss")}
                              </Button>
                              {dup && (
                                <>
                                  <Button
                                    kind="btn ghost small"
                                    type="button"
                                    onClick={() => merge(r, dup.name, "duplicate")}
                                  >
                                    {t("admin.mergeInto", { name: dup.name })}
                                  </Button>
                                  <Button
                                    kind="btn ghost small"
                                    type="button"
                                    onClick={() => merge(r, dup.name, "reported")}
                                  >
                                    {t("admin.mergeInto", { name: r.where })}
                                  </Button>
                                </>
                              )}
                              {can("content.manage") && (!dm || can("messages.moderate")) && canRemove && (
                                <Button kind="btn ghost small" type="button" onClick={() => decide(r, "remove")}>
                                  {dm ? t("admin.removeMessage") : t("admin.removeContent")}
                                </Button>
                              )}
                              {can("messages.moderate") && can("content.manage") && canMute && (
                                <Button kind="btn ghost small" type="button" onClick={() => decide(r, "mute")}>
                                  {t("admin.removeAndMuteTitle")}
                                </Button>
                              )}
                              {can("users.suspend") && can("content.manage") && canSuspend && (
                                <Button kind="btn danger small" type="button" onClick={() => decide(r, "suspend")}>
                                  {r.type === "user" ? t("admin.suspendAccount") : t("admin.removeAndSuspendAuthor")}
                                </Button>
                              )}
                            </>
                          )}
                        </ReportFooter>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Pager total={d.total} limit={d.limit} />
            </>
          );
        }}
      </Async>
    </>
  );
}
import { Username } from "../ui/username";
