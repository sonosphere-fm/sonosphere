import { useState } from "react";
import type { LabelDirectory, UserLabel } from "../../../shared/user-labels";
import { CheckIcon, MoveDownIcon, MoveUpIcon } from "../../icons";
import { Button } from "../../kit";
import { api, invalidate, useApi, useAuth } from "../../lib";
import { t, type MessageKey } from "../../i18n";
import { saveTheme, type ThemePref } from "../../theme";
import { Async, Section, useAction } from "../../ui/base";
import { UserLabelBadge } from "../../ui/user-labels";
import CosmeticsSettings from "../../ui/cosmetics-settings";
import { useSaveProfile } from "./shared";

const THEMES: [ThemePref, MessageKey][] = [
  ["light", "settings.themeLight"],
  ["system", "settings.themeAutomatic"],
  ["dark", "settings.themeDark"],
];

function ThemeSettings() {
  const { me, setMe } = useAuth();
  const act = useAction();
  const profileTheme = useSaveProfile();
  const useProfileTheme = me!.useProfileTheme ?? false;

  const pick = (theme: ThemePref) => {
    if (!me || theme === me.theme) return;
    act.run(() => saveTheme(theme, me, setMe));
  };

  return (
    <Section title={t("settings.appearance")}>
      <div
        className="theme-pick mb-[10px] inline-flex gap-[3px] bg-(--fill) p-[3px]"
        role="group"
        aria-label={t("settings.theme")}
      >
        {THEMES.map(([v, name]) => (
          <button
            key={v}
            type="button"
            className="cursor-pointer border-0 bg-none px-[16px] py-[7px] [font:inherit] [font-size:15px] [font-weight:600] text-site-ink-2 hover:bg-(--fill-hover) hover:text-site-ink aria-pressed:cursor-default aria-pressed:bg-site-card aria-pressed:text-site-ink"
            aria-pressed={me!.theme === v}
            onClick={() => pick(v)}
          >
            {t(name)}
          </button>
        ))}
      </div>
      {act.note}
      <button
        type="button"
        role="checkbox"
        aria-checked={useProfileTheme}
        disabled={profileTheme.act.busy}
        className={
          "profile-theme-check group/profile-theme-check flex min-h-[40px] w-fit cursor-pointer items-center " +
          "gap-[10px] border-0 bg-transparent p-0 text-start text-site-ink [font:inherit] " +
          "focus-visible:outline-2 focus-visible:outline-offset-[4px] focus-visible:outline-site-accent " +
          "disabled:cursor-not-allowed disabled:opacity-50"
        }
        onClick={() => profileTheme.save({ useProfileTheme: !useProfileTheme })}
      >
        <span
          className={
            "profile-theme-check-box grid size-[20px] flex-[0_0_20px] box-border place-items-center " +
            "border border-solid border-(--edge) bg-site-card text-site-on-accent [&_.ico]:m-0 " +
            "[&_.ico]:block [&_.ico]:size-[14px] " +
            "group-aria-checked/profile-theme-check:border-site-accent " +
            "group-aria-checked/profile-theme-check:bg-site-accent " +
            "group-[:hover:not(:disabled)]/profile-theme-check:border-site-accent " +
            "forced-colors:group-aria-checked/profile-theme-check:border-[Highlight] " +
            "forced-colors:group-aria-checked/profile-theme-check:bg-[Highlight] " +
            "forced-colors:group-aria-checked/profile-theme-check:text-[HighlightText] " +
            "forced-colors:group-aria-checked/profile-theme-check:forced-color-adjust-none"
          }
          aria-hidden="true"
        >
          {useProfileTheme && <CheckIcon />}
        </span>
        <span>{t("settings.useProfileTheme")}</span>
      </button>
      {profileTheme.act.note}
    </Section>
  );
}

function BadgeOrder({ labels }: { labels: UserLabel[] }) {
  const [draft, setDraft] = useState(labels);
  const act = useAction({ immediate: true });
  const changed = draft.some((label, index) => label.id !== labels[index]?.id);

  function move(index: number, offset: number) {
    const next = [...draft];
    const target = index + offset;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setDraft(next);
  }

  return (
    <Section title={t("settings.badgeOrder")}>
      <p className="muted">{t("settings.badgeOrderHint")}</p>
      <ol className="grid gap-2 my-3">
        {draft.map((label, index) => (
          <li key={label.id} className="flex items-center justify-between gap-2 bg-site-panel px-3 py-2">
            <UserLabelBadge label={label} />
            <div className="flex shrink-0 gap-1">
              <Button
                kind="btn ghost small"
                disabled={act.busy || index === 0}
                aria-label={t("settings.moveBadgeUp", { name: label.text })}
                onClick={() => move(index, -1)}
              >
                <MoveUpIcon />
              </Button>
              <Button
                kind="btn ghost small"
                disabled={act.busy || index === draft.length - 1}
                aria-label={t("settings.moveBadgeDown", { name: label.text })}
                onClick={() => move(index, 1)}
              >
                <MoveDownIcon />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button
        kind="btn"
        loading={act.busy}
        disabled={!changed || act.busy}
        onClick={() =>
          act.run(async () => {
            await api("/me/badge-order", { method: "PATCH", body: { order: draft.map((label) => label.id) } });
            invalidate("/user-labels");
          })
        }
      >
        {t("settings.save")}
      </Button>
      {act.note}
    </Section>
  );
}

function BadgeSettings() {
  const { me } = useAuth();
  const q = useApi<LabelDirectory>(me ? "/user-labels" : null);
  return (
    <Async q={q}>
      {({ users, labels }) => {
        const ids = users[me!.username.toLowerCase()];
        if (!Array.isArray(ids) || ids.length < 2) return null;
        const ordered = ids.map((id) => labels.find((label) => label.id === id)).filter((label) => !!label);
        return <BadgeOrder key={`${me!.id}:${ids.join(",")}`} labels={ordered} />;
      }}
    </Async>
  );
}

export function AppearanceSettings() {
  return (
    <>
      <div className="narrow-col [&:not(:has(>.state))]:max-w-[640px]">
        <ThemeSettings />
        <BadgeSettings />
      </div>
      <div id="cosmetics">
        <CosmeticsSettings />
      </div>
    </>
  );
}
