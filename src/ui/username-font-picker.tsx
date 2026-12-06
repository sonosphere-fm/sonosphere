import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { USERNAME_FONTS, type UsernameFont } from "../../shared/username-fonts";
import { ChevDownIcon } from "../icons";
import { t } from "../i18n";
import { Username } from "./username";

export function UsernameFontPicker({
  value,
  onChange,
  disabled,
}: {
  value: UsernameFont;
  onChange: (value: UsernameFont) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = USERNAME_FONTS.find((font) => font.id === value) ?? USERNAME_FONTS[0];
  const label = (font: (typeof USERNAME_FONTS)[number]) =>
    font.id === "default" ? t("settings.siteDefault") : font.label;
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    root.current?.querySelector<HTMLButtonElement>(`[data-font="${value}"]`)?.focus();
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const keyboard = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = [...root.current!.querySelectorAll<HTMLButtonElement>("[data-font]")];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    const columns = getComputedStyle(buttons[0].parentElement!).gridTemplateColumns.split(" ").length;
    const delta =
      event.key === "ArrowDown" ? columns : event.key === "ArrowUp" ? -columns : event.key === "ArrowRight" ? 1 : -1;
    const index =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : Math.max(0, Math.min(buttons.length - 1, current + delta));
    buttons[index]?.focus();
  };
  return (
    <div
      className="username-font-picker relative min-w-0"
      ref={root}
      onKeyDown={keyboard}
      onBlur={(event) => {
        // Safari can blur the focused option without focusing the clicked button.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="username-font-trigger flex min-h-[40px] w-full cursor-pointer items-center justify-between
          gap-[12px] border border-[color:var(--edge)] bg-site-card px-[12px] py-[8px] text-start text-site-ink
          focus-visible:[outline:2px_solid_var(--accent)] focus-visible:outline-offset-[2px]
          disabled:cursor-not-allowed disabled:opacity-50"
        aria-label={t("settings.usernameFontCurrent", { font: label(selected) })}
        aria-expanded={open && !disabled}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <Username name={label(selected)} font={value} />
        <ChevDownIcon />
      </button>
      {open && !disabled && (
        <div
          className="username-font-popover absolute start-0 top-[calc(100%+4px)] z-120 max-h-[340px]
            w-[min(520px,calc(100vw-48px))] overflow-auto border border-[color:var(--edge)] bg-site-card p-[8px]"
          role="dialog"
          aria-label={t("settings.chooseUsernameFont")}
        >
          <div className="username-font-grid grid grid-cols-3 gap-[6px] [@media(max-width:480px)]:grid-cols-2">
            {USERNAME_FONTS.map((font) => (
              <button
                type="button"
                key={font.id}
                className="grid min-h-[58px] min-w-0 cursor-pointer place-items-center border border-site-line
                  bg-site-panel p-[8px] text-[16px] wrap-anywhere text-site-ink hover:bg-[var(--fill-hover)]
                  aria-pressed:border-site-accent aria-pressed:bg-site-accent aria-pressed:text-site-on-accent
                  aria-pressed:hover:bg-site-accent focus-visible:[outline:2px_solid_var(--accent)]
                  focus-visible:outline-offset-[2px]"
                data-font={font.id}
                aria-pressed={value === font.id}
                onClick={() => {
                  onChange(font.id);
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                <Username name={label(font)} font={font.id} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
