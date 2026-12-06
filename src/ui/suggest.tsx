import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { TextInput } from "@astryxdesign/core/TextInput";
import { textInputControlClass } from "../kit";
import { t } from "../i18n";

export const suggestClass = "suggest relative w-full font-normal focus-within:z-40";
export const suggestListClass =
  "suggest-list absolute inset-x-0 top-[calc(100%+4px)] z-30 m-0 max-h-[280px] list-none " +
  "overflow-y-auto rounded-none [border:1px_solid_var(--ink)] bg-(--card) px-0 py-[4px] " +
  "[&_.art]:w-[38px] [&_.art]:flex-none [&_.art-artist]:rounded-none";
export const suggestOptionClass =
  "flex items-center gap-[10px] px-[12px] py-[7px] font-medium text-site-ink " +
  "[&>span]:flex [&>span]:min-w-0 [&>span]:flex-col [&>span]:leading-[1.25] " +
  "[&_strong]:truncate [&_strong]:text-[15px] [&_span_span]:truncate [&_span_span]:text-[13px] " +
  "[&_span_span]:text-site-muted forced-colors:[&.on]:[outline:2px_solid_Highlight] " +
  "forced-colors:[&.on]:outline-offset-[-2px]";

export function Suggest<T>({
  value,
  onChange,
  onPick,
  search,
  rank,
  text,
  row,
  placeholder,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (item: T) => void;
  search: (term: string, signal: AbortSignal) => Promise<T[]>;
  rank?: (items: T[]) => T[];
  text: (item: T) => string;
  row: (item: T) => ReactNode;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
}) {
  // the rows and the query they answer; rows for an older query are shown but can't be picked
  const [found, setFound] = useState<{ term: string; items: T[] }>({ term: "", items: [] });
  const term = value.trim();
  const stale = found.term !== term;
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const items = open && rank ? rank(found.items) : found.items;
  const id = useId();
  const picked = useRef("");
  useEffect(() => {
    setHi(-1);
    if (term.length < 2) {
      if (stale) setFound({ term, items: [] });
      return;
    }
    if (!open || !stale || value === picked.current) return;
    const controller = new AbortController();
    const show = (r: T[]) => {
      if (!controller.signal.aborted) setFound({ term, items: r });
    };
    const timer = setTimeout(() => search(term, controller.signal).then(show, () => show([])), 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, search, stale, term, value]);
  const pick = (it: T) => {
    picked.current = text(it);
    setFound({ term: "", items: [] });
    setOpen(false);
    onPick(it);
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (!open || !items.length || stale) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((hi + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((hi <= 0 ? items.length : hi) - 1);
    } else if (e.key === "Enter" && hi >= 0) {
      e.preventDefault();
      pick(items[hi]);
    }
  };
  const blur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  };
  const type = (v: string) => {
    picked.current = "";
    onChange(v.slice(0, 255));
    setOpen(true);
  };
  const shown = open && items.length > 0;
  // the input keeps focus, so it points screen readers at the highlighted option
  const combobox = {
    role: "combobox",
    "aria-expanded": shown,
    "aria-controls": id,
    "aria-autocomplete": "list" as const,
    "aria-activedescendant": shown && hi >= 0 && !stale ? `${id}-${hi}` : undefined,
  };
  return (
    <div className={suggestClass} onKeyDown={key} onFocus={() => setOpen(true)} onBlur={blur}>
      <TextInput
        label={label}
        isLabelHidden
        value={value}
        onChange={type}
        placeholder={placeholder}
        hasAutoFocus={autoFocus}
        autoComplete="off"
        containerClassName="field"
        controlClassName={textInputControlClass}
        {...combobox}
      />
      {shown && (
        <ul
          id={id}
          className={stale ? `${suggestListClass} stale` : suggestListClass}
          role="listbox"
          aria-label={t("common.suggestions", { label })}
          aria-busy={stale}
        >
          {items.map((it, i) => (
            <li
              key={i}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === hi}
              className={
                `${suggestOptionClass}${i === hi ? " on" : ""}` +
                (stale ? " cursor-default opacity-55" : " cursor-pointer [&.on]:bg-(--accent-faint)")
              }
              onMouseEnter={() => {
                if (!stale) setHi(i);
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                if (!stale) pick(it);
              }}
            >
              {row(it)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
