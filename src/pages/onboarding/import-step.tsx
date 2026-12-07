import { useEffect, useRef, useState, type FormEvent } from "react";
import { IMPORT_CHUNK, type ImportJob, type ImportState } from "../../../shared/imports";
import type { CsvOptions, ImportPreview } from "../../../shared/import-worker";
import { useImportFile } from "../../use-import-file";
import { t } from "../../i18n";
import { Button, Input } from "../../kit";
import { importLastfm } from "../../lastfm-import";
import { api, num } from "../../lib";
import { canImportFile, FilePreview } from "../../ui/import-file-preview";
import { useAction } from "../../ui/base";
import { active, ImportReading, ImportUploadRecovery, useImportJob } from "../import";
import {
  actionsClass,
  eyebrowClass,
  ledeClass,
  outlineButtonKind,
  progressTrackClass,
  Rise,
  Stage,
  titleClass,
} from "./parts";

type Transfer = { label: string; done: number; total: number };

function useImporter(onStart: () => void) {
  const [job, setJob, statusNote, uploadReady, reloadJob] = useImportJob();
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [parsing, setParsing] = useState(false);
  const [selection, setSelection] = useState<{ file: File; preview: ImportPreview } | null>(null);
  const [previewDirty, setPreviewDirty] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const confirming = useRef(false);
  const fileImport = useImportFile();
  const action = useAction();
  const busy = job === undefined || active(job) || !!transfer || action.busy || parsing;

  useEffect(() => {
    if (!transfer) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [!!transfer]);

  const begin = (first: Transfer) => {
    setTransfer(first);
    onStart();
  };

  const fromLastfm = (user: string) =>
    action.run(async () => {
      let begun = false;
      try {
        const result = await importLastfm(user, "both", new AbortController().signal, (done, total) => {
          const next = { label: t("onboarding.downloadingLastfm"), done, total };
          if (begun || !total) {
            setTransfer(next);
            return;
          }
          begun = true;
          begin(next);
        });
        setJob(result.job);
      } catch (error) {
        reloadJob();
        throw error;
      } finally {
        setTransfer(null);
      }
    });

  const fromFile = (file: File, csv?: CsvOptions) => {
    if (busy) return;
    if (!csv) setSelection(null);
    setParsing(true);
    void action
      .run(async () => {
        const preview = await fileImport.read(file, csv);
        setSelection({ file, preview });
        setPreviewDirty(false);
        setPreviewVersion((value) => value + 1);
      })
      .finally(() => setParsing(false));
  };

  const confirmFile = () => {
    if (
      !selection ||
      busy ||
      confirming.current ||
      previewDirty ||
      !canImportFile(selection.preview, selection.preview.kind)
    )
      return;
    confirming.current = true;
    void action.run(async () => {
      try {
        begin({ label: t("onboarding.uploading"), done: 0, total: selection.preview.total });
        await upload(selection.preview);
        fileImport.clear();
        setSelection(null);
      } catch (error) {
        reloadJob();
        throw error;
      } finally {
        setTransfer(null);
        confirming.current = false;
      }
    });
  };

  const upload = async ({ kind, total }: ImportPreview) => {
    const { job: created } = await api<ImportState>("/import", { body: { kind, total } });
    setJob(created);
    for (let n = 0; n * IMPORT_CHUNK < total; n++) {
      const end = (n + 1) * IMPORT_CHUNK;
      const rows = await fileImport.chunk(n);
      await api(`/import/${created!.id}/chunk`, { body: { n, rows } });
      setTransfer({ label: t("onboarding.uploading"), done: Math.min(end, total), total });
    }
    const result = await api<ImportState>(`/import/${created!.id}/start`, { body: {} });
    setJob(result.job);
  };

  return {
    job,
    setJob,
    uploadReady,
    statusNote,
    transfer,
    busy,
    parsing,
    selection,
    action,
    fromLastfm,
    fromFile,
    confirmFile,
    previewDirty,
    setPreviewDirty,
    previewVersion,
  };
}

const statusClass =
  "ob-status absolute bottom-5 left-(--ob-gutter) grid w-[280px] animate-[ob-rise_0.6s_var(--ob-out)_both] gap-0.5 bg-(--ob-paper) px-4 py-3.5 text-(--ob-ink)";
const statusLabelClass = `${eyebrowClass} text-(--ob-subtle-ink)`;
const statusMessageClass = "m-0 mt-1.5 text-[14px] text-(--ob-subtle-ink)";

function ImportStatus({
  job,
  transfer,
  error,
}: {
  job: ImportJob | null | undefined;
  transfer: Transfer | null;
  error: string;
}) {
  if (error) {
    return (
      <div className={statusClass} role="alert">
        <span className={statusLabelClass}>{t("onboarding.importStopped")}</span>
        <p className={statusMessageClass}>{error}</p>
      </div>
    );
  }
  if (!transfer && job && !active(job)) {
    let what = t("player.sourceFile");
    if (job.lastfmUser) what = t("player.sourceLastfm", { user: job.lastfmUser });
    else if (job.kind === "listenbrainz") what = t("player.sourceListenBrainz");
    else if (job.kind === "loved") what = t("player.sourceLoved");
    const items = t(job.kind === "loved" ? "player.lovedCount" : "player.scrobbleCount", { count: job.accepted });
    const skipped = job.done - job.accepted;
    let message = t("player.importDone", { items, what });
    if (job.status === "done" && skipped > 0) {
      message = t("player.importDoneSkipped", { items, what, skipped: num(skipped) });
    } else if (job.status === "failed") {
      message =
        job.accepted > 0
          ? t("player.importFailedKept", { what, error: job.error ?? "", items })
          : t("player.importFailed", { what, error: job.error ?? "" });
    } else if (job.status === "cancelled") {
      message =
        job.accepted > 0 ? t("player.importCancelledAfter", { what, items }) : t("player.importCancelled", { what });
    }
    return (
      <div className={statusClass} role={job.status === "failed" ? "alert" : "status"}>
        <span className={statusLabelClass}>
          {t(job.status === "done" ? "onboarding.importFinished" : "onboarding.importStopped")}
        </span>
        <p className={statusMessageClass}>{message}</p>
      </div>
    );
  }
  let label = t("onboarding.importing");
  let done = 0;
  let total = 0;
  if (transfer) ({ label, done, total } = transfer);
  else if (job && active(job)) {
    label = job.status === "queued" ? t("onboarding.importQueued") : t("onboarding.importing");
    done = job.done;
    total = job.total;
  } else return null;
  const pct = total ? Math.max(2, Math.round((done / total) * 100)) : 100;
  return (
    <div className={statusClass} role="status">
      <span className={statusLabelClass}>{label}</span>
      <b className="tabular-nums">
        {num(done)}
        {total > 0 && (
          <span className="font-normal text-(--ob-subtle-ink)"> {t("onboarding.ofTotal", { total: num(total) })}</span>
        )}
      </b>
      <div className={progressTrackClass}>
        <div className="ob-bar-fill h-full bg-(--ob-blue)" style={{ width: `${pct}%` }} />
      </div>
      {transfer && <p className={statusMessageClass}>{t("onboarding.keepOpen")}</p>}
    </div>
  );
}

const importRowClass = "flex items-center gap-2.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1";
const importLabelClass = `${eyebrowClass} text-site-ink-2`;

function ImportForm({
  busy,
  loading,
  onLastfm,
  onFile,
  selection,
  onConfirm,
  previewVersion,
  previewDirty,
  onPreviewDirty,
}: {
  busy: boolean;
  loading: boolean;
  onLastfm: (user: string) => void;
  onFile: (file: File, csv?: CsvOptions) => void;
  selection: { file: File; preview: ImportPreview } | null;
  previewDirty: boolean;
  previewVersion: number;
  onPreviewDirty: (dirty: boolean) => void;
  onConfirm: () => void;
}) {
  const [user, setUser] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (user.trim()) onLastfm(user.trim());
  };
  return (
    <form className="ob-import mt-6 grid gap-2 bg-site-card p-5 text-site-ink" onSubmit={submit}>
      <label className={importLabelClass} htmlFor="onboarding-lastfm-username">
        {t("onboarding.lastfmUsername")}
      </label>
      <div className={importRowClass}>
        <Input
          id="onboarding-lastfm-username"
          className="[&_input:focus-visible]:[outline:0]!"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          placeholder={t("onboarding.lastfmUsername")}
          autoComplete="off"
          maxLength={31}
          disabled={busy}
        />
        <Button kind="btn" disabled={busy || !user.trim()} loading={loading}>
          {t("onboarding.importAction")}
        </Button>
      </div>
      <span className={`${importLabelClass} mt-3.5`}>{t("onboarding.orFromFile")}</span>
      <div className={importRowClass}>
        <p className="m-0 text-[15px] text-site-ink-2">{t("player.importFileFormats")}</p>
        {!selection && (
          <Button kind="btn ghost" type="button" disabled={busy} onClick={() => file.current?.click()}>
            {t("onboarding.chooseFile")}
          </Button>
        )}
        <input
          ref={file}
          type="file"
          hidden
          accept=".csv,.json,.zip,text/csv,application/json,application/zip,application/x-zip-compressed"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) onFile(picked);
          }}
        />
      </div>
      {selection && (
        <div>
          <p>
            {t("player.found", {
              items: t(selection.preview.kind === "loved" ? "player.lovedCount" : "player.scrobbleCount", {
                count: selection.preview.total,
              }),
              file: selection.file.name,
            })}
          </p>
          <FilePreview
            key={previewVersion}
            preview={selection.preview}
            kind={selection.preview.kind}
            busy={busy}
            onUpdate={(settings) => onFile(selection.file, settings)}
            onDirty={onPreviewDirty}
          />
          <div className={importRowClass}>
            <Button
              kind="btn"
              type="button"
              disabled={busy || previewDirty || !canImportFile(selection.preview, selection.preview.kind)}
              onClick={onConfirm}
            >
              {t("player.importItems", {
                items: t(selection.preview.kind === "loved" ? "player.lovedCount" : "player.scrobbleCount", {
                  count: selection.preview.total,
                }),
              })}
            </Button>
            <Button kind="btn ghost" type="button" disabled={busy} onClick={() => file.current?.click()}>
              {t("onboarding.chooseFile")}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

export default function ImportStep({
  visible,
  leaving,
  emailConfirmed,
  onStart,
  onNext,
}: {
  visible: boolean;
  leaving: boolean;
  emailConfirmed: boolean;
  onStart: () => void;
  onNext: () => void;
}) {
  const importer = useImporter(onStart);
  const recovery = importer.job?.status === "uploading" && !importer.action.busy && (
    <ImportUploadRecovery job={importer.job} ready={importer.uploadReady} onChange={importer.setJob} />
  );
  if (!visible) {
    if (recovery) {
      return (
        <>
          {recovery}
          {importer.statusNote}
          {importer.action.note}
        </>
      );
    }
    return <ImportStatus job={importer.job} transfer={importer.transfer} error={importer.action.error} />;
  }
  return (
    <Stage leaving={leaving}>
      <Rise i={0}>
        <h2 className={titleClass}>{t("onboarding.importTitle")}</h2>
      </Rise>
      <Rise i={1}>
        <p className={ledeClass}>{t("onboarding.importBody")}</p>
      </Rise>
      <Rise i={2}>
        {emailConfirmed ? (
          <ImportForm
            busy={importer.busy}
            loading={importer.action.busy}
            onLastfm={importer.fromLastfm}
            onFile={importer.fromFile}
            selection={importer.selection}
            onConfirm={importer.confirmFile}
            previewDirty={importer.previewDirty}
            previewVersion={importer.previewVersion}
            onPreviewDirty={importer.setPreviewDirty}
          />
        ) : (
          <p className={ledeClass}>{t("onboarding.importConfirmEmail")}</p>
        )}
        {importer.parsing && <ImportReading />}
        {importer.statusNote}
        {importer.action.note}
        {recovery}
      </Rise>
      <Rise i={3} className={actionsClass}>
        <Button kind={outlineButtonKind} type="button" onClick={onNext} disabled={importer.action.busy}>
          {t("onboarding.later")}
        </Button>
      </Rise>
    </Stage>
  );
}
