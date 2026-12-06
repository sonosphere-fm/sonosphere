import { useState, type MouseEvent } from "react";
import { Button } from "../kit";
import { copyText } from "../lib";
import { t } from "../i18n";

export const selectContents = (e: MouseEvent<HTMLElement>) => {
  const r = document.createRange();
  r.selectNodeContents(e.currentTarget);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(r);
};

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    copyText(value).then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  return (
    <div className="copy-field flex flex-col gap-[6px] self-stretch">
      <span className="copy-label text-[13px] [font-weight:600] text-site-muted">{label}</span>
      <span className="copy-value flex items-center gap-[10px] bg-site-bg py-[6px] ps-[12px] pe-[6px] shadow-[inset_0_1px_3px_var(--inset)]">
        <span className="min-w-0 flex-1 wrap-anywhere text-[15px] tabular-nums" onClick={selectContents}>
          {value}
        </span>
        <Button kind="btn ghost small" type="button" onClick={copy}>
          {copied ? t("settings.copied") : t("settings.copy")}
        </Button>
      </span>
    </div>
  );
}
