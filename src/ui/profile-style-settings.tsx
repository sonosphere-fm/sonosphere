import { useState } from "react";
import type { UsernameFont } from "../../shared/username-fonts";
import { ColorPicker } from "../colorpicker";
import { Button } from "../kit";
import { t, type MessageKey } from "../i18n";
import { imageUrl, useAuth } from "../lib";
import { imageAccents } from "./image-accent";
import { Avatar } from "./base";
import { BannerImage, bannerStyle } from "./image";
import { UsernameFontPicker } from "./username-font-picker";
import { profileAccentStyle } from "./profile-accent";
import { Username } from "./username";

type StyleDraft = {
  usernameFont: UsernameFont;
  profileAccent: string | null;
  profileAccentEnd: string | null;
  bannerBlur?: number;
  bannerTint?: number;
};
type Mode = "default" | "solid" | "gradient";

const MODES: [Mode, MessageKey][] = [
  ["default", "settings.siteDefault"],
  ["solid", "settings.solidAccent"],
  ["gradient", "settings.gradient"],
];

const STYLE_FIELDS = "grid w-full grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-end gap-[14px]";
const STYLE_FIELD = "style-field flex flex-col gap-[4px] text-[14px] font-semibold";

function ColorField({
  label,
  value,
  onChange,
  second = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  second?: boolean;
}) {
  const { me } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = async (image: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const colors = await imageAccents(imageUrl(image));
      onChange(colors[second ? 1 : 0]);
    } catch {
      setError(t("settings.pickColorFailed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={STYLE_FIELD}>
      <span>{label}</span>
      <ColorPicker label={label} value={value} onChange={onChange} />
      <div className="flex flex-wrap gap-3">
        {me?.image && (
          <Button type="button" kind="link small" disabled={busy} onClick={() => pick(me.image!)}>
            {t("settings.fromAvatar")}
          </Button>
        )}
        {me?.banner && (
          <Button type="button" kind="link small" disabled={busy} onClick={() => pick(me.banner!)}>
            {t("settings.fromBanner")}
          </Button>
        )}
        {busy && (
          <span className="muted small" role="status">
            {t("settings.pickingColor")}
          </span>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function RangeField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-[4px] text-[14px] font-semibold tabular-nums">
      <span>{label}</span>
      <span
        className={
          "relative grid h-[40px] items-center border border-[var(--control-edge)] bg-site-panel px-[12px] " +
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 " +
          "has-[input:focus-visible]:outline-site-link has-disabled:opacity-55"
        }
      >
        <span className="pointer-events-none absolute inset-x-[20px] h-[6px] bg-[var(--fill)]" aria-hidden="true">
          <span className="block h-full bg-site-link" style={{ width: `${(value / max) * 100}%` }} />
        </span>
        <input
          className={
            "relative m-0 h-full w-full cursor-pointer appearance-none bg-transparent disabled:cursor-default " +
            "[&::-webkit-slider-thumb]:h-[20px] [&::-webkit-slider-thumb]:w-[16px] " +
            "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-none " +
            "[&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-solid " +
            "[&::-webkit-slider-thumb]:border-site-ink [&::-webkit-slider-thumb]:bg-site-link " +
            "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:h-[20px] [&::-moz-range-thumb]:w-[16px] " +
            "[&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border " +
            "[&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-site-ink " +
            "[&::-moz-range-thumb]:bg-site-link"
          }
          type="range"
          min={0}
          max={max}
          value={value}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        />
      </span>
    </label>
  );
}

export function ProfileStyleSettings({
  value,
  onChange,
  disabled,
}: {
  value: StyleDraft;
  onChange: (value: Partial<StyleDraft>) => void;
  disabled: boolean;
}) {
  const { me } = useAuth();
  const mode: Mode = value.profileAccent === null ? "default" : value.profileAccentEnd === null ? "solid" : "gradient";
  const [lastStart, setLastStart] = useState(value.profileAccent ?? "#2438d6");
  const [lastEnd, setLastEnd] = useState(value.profileAccentEnd ?? "#b43688");
  const start = value.profileAccent ?? lastStart;
  const end = value.profileAccentEnd ?? lastEnd;
  const setMode = (next: Mode) =>
    onChange({ profileAccent: next === "default" ? null : start, profileAccentEnd: next === "gradient" ? end : null });
  const setStart = (color: string) => {
    setLastStart(color);
    onChange({ profileAccent: color });
  };
  const setEnd = (color: string) => {
    setLastEnd(color);
    onChange({ profileAccentEnd: color });
  };
  const custom = mode !== "default";
  const appearance = { profileAccent: custom ? start : null, profileAccentEnd: mode === "gradient" ? end : null };

  return (
    <fieldset className="style-settings m-0 grid w-full min-w-0 gap-[14px] border-0 p-0" disabled={disabled}>
      <div
        className={
          "profile-theme style-preview group/profile-preview relative isolate flex items-center gap-[16px] " +
          "border-t-[3px] border-solid border-site-accent bg-site-panel p-[18px] " +
          "data-[profile-accent=custom]:bg-(--profile-page)"
        }
        data-profile-accent={custom ? "custom" : undefined}
        style={{ ...profileAccentStyle(appearance), ...bannerStyle(value) }}
        aria-label={t("settings.profilePreview")}
      >
        {me?.banner && <BannerImage className="-z-1" src={imageUrl(me.banner)} />}
        <Avatar user={me!} size={72} plain />
        <div className="grow">
          <Username
            className={
              "style-preview-name mb-[10px] block text-[32px] leading-[1.15] font-bold tracking-[-0.02em] " +
              "text-site-ink [overflow-wrap:anywhere] " +
              "group-data-[profile-accent=custom]/profile-preview:text-(color:--profile-text)"
            }
            user={me!}
            font={value.usernameFont}
          />
          <div className="bar relative block h-[28px] whitespace-nowrap ps-[8px] text-[14px] leading-[28px] text-site-ink">
            <span className="absolute inset-y-0 start-0 w-[72%] group-not-data-[profile-accent=custom]/profile-preview:bg-site-accent-tint" />
            <b className="relative">{t("settings.previewScrobbles", { count: 120 })}</b>
          </div>
        </div>
      </div>
      <div className={STYLE_FIELDS}>
        <label className="flex w-full flex-col gap-[4px] text-[14px] font-semibold">
          {t("settings.usernameFont")}
          <UsernameFontPicker
            value={value.usernameFont}
            onChange={(font) => onChange({ usernameFont: font })}
            disabled={disabled}
          />
        </label>
        <div className={STYLE_FIELD}>
          <span>{t("settings.colorStyle")}</span>
          <div
            className="m-0 flex h-[40px] gap-[3px] bg-(--fill) p-[3px]"
            role="group"
            aria-label={t("settings.profileColorStyle")}
          >
            {MODES.map(([key, name]) => (
              <button
                className={
                  "flex-1 cursor-pointer border-0 bg-none px-[10px] py-0 text-[15px] leading-[inherit] " +
                  "font-semibold whitespace-nowrap text-site-ink-2 " +
                  "aria-[pressed=false]:hover:bg-(--fill-hover) aria-[pressed=false]:hover:text-site-ink " +
                  "aria-pressed:cursor-default aria-pressed:bg-site-card aria-pressed:text-site-ink"
                }
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => setMode(key)}
              >
                {t(name)}
              </button>
            ))}
          </div>
        </div>
      </div>
      {me?.banner && (
        <div className={STYLE_FIELDS}>
          <RangeField
            label={t("settings.bannerBlur", { amount: value.bannerBlur ?? 0 })}
            value={value.bannerBlur ?? 0}
            max={20}
            onChange={(bannerBlur) => onChange({ bannerBlur })}
          />
          <RangeField
            label={t("settings.bannerTint", { amount: value.bannerTint ?? 100 })}
            value={value.bannerTint ?? 100}
            max={100}
            onChange={(bannerTint) => onChange({ bannerTint })}
          />
        </div>
      )}
      {mode !== "default" && (
        <div className={STYLE_FIELDS}>
          <ColorField label={t("settings.accent")} value={start} onChange={setStart} />
          {mode === "gradient" && <ColorField label={t("settings.secondColor")} value={end} onChange={setEnd} second />}
        </div>
      )}
    </fieldset>
  );
}
