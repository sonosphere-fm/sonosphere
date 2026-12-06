import { useCallback, useEffect, useState } from "react";
import type { Me, Ok } from "../../shared/auth";
import type { ScrobbleEdited, ScrobblesDeleted } from "../../shared/listening";
import { t } from "../i18n";
import { Button } from "../kit";
import { api, invalidateAll, useAuth } from "../lib";
import { useAction } from "./base";

export const hudItemClass =
  "hud-item flex flex-none items-start gap-[12px] border border-site-line bg-site-panel p-[12px] " +
  "text-[14px] leading-[1.4] shadow-[0_8px_28px_rgba(0,0,0,0.35)]";
export const hudBodyClass = "hud-body flex min-w-0 flex-1 flex-col gap-[2px] text-site-ink wrap-anywhere";

type Result = ScrobblesDeleted | ScrobbleEdited;
type Notice = { key: string; viewer: string; result: Result; until: number };
const listeners = new Set<(notice: Notice) => void>();
const viewerKey = (me: Me | null) => JSON.stringify([me?.id, me?.impersonating?.by]);

export function useReportScrobbleReceipt() {
  const { me } = useAuth();
  const viewer = viewerKey(me);
  return (result: Result) => {
    const until = result.receipt?.expiresAt ?? Date.now() + 6000;
    const notice = { key: crypto.randomUUID(), viewer, result, until };
    for (const listener of listeners) listener(notice);
  };
}

export function useScrobbleReceipts() {
  const { me } = useAuth();
  const viewer = viewerKey(me);
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    const receive = (notice: Notice) => setNotices((previous) => [notice, ...previous]);
    listeners.add(receive);
    return () => {
      listeners.delete(receive);
    };
  }, []);
  useEffect(() => {
    setNotices((previous) => previous.filter((notice) => notice.viewer === viewer));
  }, [viewer]);
  const dropReceipt = useCallback((key: string) => {
    setNotices((previous) => previous.filter((notice) => notice.key !== key));
  }, []);
  return {
    receipts: notices.filter((notice) => notice.viewer === viewer),
    dropReceipt,
  };
}

export function ScrobbleReceiptItem({ notice, drop }: { notice: Notice; drop: (key: string) => void }) {
  const action = useAction({ immediate: true });
  const [until, setUntil] = useState(notice.until);
  const [undone, setUndone] = useState(false);
  const { result, key } = notice;
  const receipt = result.receipt;
  const count = (n: number) => n.toLocaleString();

  useEffect(() => {
    if (action.busy) return;
    const timer = setTimeout(() => drop(key), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [action.busy, drop, key, until]);

  const undo = () =>
    action.run(async () => {
      if (!receipt || receipt.expiresAt <= Date.now()) return;
      await api<Ok>("/scrobbles/undo", { body: { id: receipt.id } });
      setUndone(true);
      setUntil(Date.now() + 6000);
      invalidateAll();
    });

  const summary =
    "deleted" in result
      ? t("player.scrobblesDeleted", { count: count(result.deleted) })
      : t("player.scrobblesEdited", { count: count(result.changed) });

  return (
    <li className={hudItemClass}>
      <div className={`${hudBodyClass} [&_.muted]:line-clamp-2`}>
        <b>{undone ? t("player.scrobbleChangeUndone") : summary}</b>
        {!undone && "changed" in result && !!receipt?.removed && (
          <span>{t("player.scrobbleDuplicatesRemoved", { count: count(receipt.removed) })}</span>
        )}
        {action.note}
      </div>
      {receipt && !undone && (
        <Button kind="btn ghost small" type="button" loading={action.busy} onClick={undo}>
          {t("player.undoScrobbleChange")}
        </Button>
      )}
    </li>
  );
}
