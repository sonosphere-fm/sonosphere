import { useState } from "react";
import { Button, Input, useConfirm } from "../../kit";
import { api, dateTime, invalidateAll } from "../../lib";
import { t } from "../../i18n";
import { Section, useAction } from "../../ui/base";
import { ConfirmField } from "./shared";
import type { CleanupKind, CleanupPreview, ScrobblesDeleted } from "../../../shared/listening";

const COPY = {
  duplicates: {
    title: "settings.cleanupDuplicates",
    hint: "settings.cleanupDuplicatesHint",
    check: "settings.cleanupCheckDuplicates",
    confirmTitle: "settings.cleanupDuplicateTitle",
    confirmBody: "settings.cleanupDuplicateBody",
  },
  short: {
    title: "settings.cleanupShort",
    hint: "settings.cleanupShortHint",
    check: "settings.cleanupCheckShort",
    confirmTitle: "settings.cleanupShortTitle",
    confirmBody: "settings.cleanupShortBody",
  },
  range: {
    title: "settings.cleanupRange",
    hint: "settings.cleanupRangeHint",
    check: "settings.cleanupCheckRange",
    confirmTitle: "settings.cleanupRangeTitle",
    confirmBody: "settings.cleanupRangeBody",
  },
} as const;

function CleanupTool({ kind, hasPassword }: { kind: CleanupKind; hasPassword: boolean }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [preview, setPreview] = useState<CleanupPreview | null>(null);
  const [password, setPassword] = useState("");
  const check = useAction();
  const remove = useAction();
  const c = useConfirm();
  const copy = COPY[kind];
  const usesRange = kind === "range";
  const missing = usesRange && (!from || !to);
  const reversed = usesRange && Boolean(from && to && from > to);
  const range = usesRange && !missing ? { from, to } : undefined;

  const find = () =>
    check.run(async () => {
      setPreview(null);
      const query = new URLSearchParams({ kind });
      if (range) {
        query.set("from", range.from);
        query.set("to", range.to);
      }
      setPreview(await api<CleanupPreview>(`/me/cleanup?${query}`));
    });

  const removePreview = () => {
    if (!preview?.count) return;
    c.ask({
      title: t(copy.confirmTitle),
      body: usesRange ? t(copy.confirmBody, { from, to }) : t(copy.confirmBody),
      action: t("settings.cleanupRemove", { count: preview.count }),
      danger: true,
      run: () =>
        remove.run(async () => {
          const result = await api<ScrobblesDeleted>("/me/cleanup", {
            body: { kind, ...(range ? { from: range.from, to: range.to, password } : {}) },
          });
          setPassword("");
          setPreview(null);
          invalidateAll();
          return t("settings.scrobblesDeleted", { count: result.deleted });
        }),
    });
  };

  const changeDate = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPreview(null);
  };

  return (
    <div className="flex flex-col items-start gap-[10px] border-t border-site-line py-[16px] last:pb-0 [&>p]:m-0">
      <b className="text-[16px]">{t(copy.title)}</b>
      <p className="muted small">{t(copy.hint)}</p>
      {usesRange && (
        <div className="form">
          <div className="pair">
            <label>
              {t("settings.exportFrom")}
              <Input type="date" max="9999-12-31" value={from} onChange={(e) => changeDate(setFrom)(e.target.value)} />
            </label>
            <label>
              {t("settings.exportTo")}
              <Input type="date" max="9999-12-31" value={to} onChange={(e) => changeDate(setTo)(e.target.value)} />
            </label>
          </div>
        </div>
      )}
      {reversed && (
        <p className="form-error" role="alert">
          {t("settings.exportInvalidDateRange")}
        </p>
      )}
      <div className="row">
        <Button kind="btn ghost small" type="button" loading={check.busy} disabled={missing || reversed} onClick={find}>
          {t(copy.check)}
        </Button>
      </div>
      {check.note}
      {preview && preview.count > 0 && (
        <div className="flex w-full flex-col items-start gap-[10px]">
          <p>{t("settings.cleanupFound", { count: preview.count })}</p>
          {preview.examples.length > 0 && (
            <ul className="m-0 w-full list-none p-0">
              {preview.examples.map((example) => (
                <li
                  key={example.id}
                  className="flex items-baseline justify-between gap-[12px] border-t border-site-line py-[6px]"
                >
                  <span className="wrap-anywhere">
                    <b>{example.track}</b> · {example.artist}
                  </span>
                  <span className="muted small">{dateTime(example.playedAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {usesRange && <ConfirmField value={password} onChange={setPassword} />}
          <Button
            kind="btn danger small"
            type="button"
            loading={remove.busy}
            disabled={usesRange && (!hasPassword || !password)}
            onClick={removePreview}
          >
            {t("settings.cleanupRemove", { count: preview.count })}
          </Button>
        </div>
      )}
      {preview && preview.count === 0 && <p className="muted">{t("settings.cleanupEmpty")}</p>}
      {remove.note}
      {c.dialog}
    </div>
  );
}

export function CleanupSettings({ hasPassword }: { hasPassword: boolean }) {
  return (
    <Section title={t("settings.cleanup")}>
      <p>{t("settings.cleanupHint")}</p>
      <div className="mt-[16px]">
        <CleanupTool kind="duplicates" hasPassword={hasPassword} />
        <CleanupTool kind="short" hasPassword={hasPassword} />
        <CleanupTool kind="range" hasPassword={hasPassword} />
      </div>
    </Section>
  );
}
