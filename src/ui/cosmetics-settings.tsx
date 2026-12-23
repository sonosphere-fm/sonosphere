import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  COSMETIC_SLOTS,
  COSMETICS,
  PIXEL_COSMETIC_NAMES,
  type Cosmetic,
  type CosmeticSlot,
  type CosmeticsState,
} from "../../shared/cosmetics";
import type { UserRecent } from "../../shared/users";
import { t, type MessageKey } from "../i18n";
import { api, imageUrl, invalidateProfile, qs, useApi, useAuth } from "../lib";
import { Button } from "../kit";
import { Async, Section, useAction } from "./base";
import { CosmeticIcon } from "./cosmetic-icon";
import { BannerImage, bannerStyle } from "./image";
import { TrackList } from "./lists";
import { COSMETIC_COLORS, CosmeticAvatar } from "./cosmetics";
import { ProfileCosmetics } from "./profile-cosmetics";
import { Username } from "./username";
import { subTabsClass } from "./tab-classes";

type Equipped = CosmeticsState["equipped"][number];
type View = { equipped: Equipped[]; showCosmetics: boolean };
type Patch = { slot: CosmeticSlot; id: string | null; color?: string } | { showCosmetics: boolean };

const SLOTS = COSMETIC_SLOTS;
const SLOT_LABELS = {
  accessory: "settings.slotAccessory",
  frame: "settings.slotFrame",
  name_fx: "settings.slotNameFx",
  page_fx: "settings.slotPageFx",
  scrobble_fx: "settings.slotScrobbleFx",
} as const satisfies Record<CosmeticSlot, MessageKey>;

const itemClass =
  "cos-item grid content-start gap-[10px] border border-site-line bg-site-panel pb-[12px] " +
  "hover:bg-site-card data-equipped:border-site-link data-equipped:bg-[var(--now)] data-equipped:hover:bg-[var(--now)]";
const itemButtonClass =
  "cos-item-main grid min-h-[72px] w-full cursor-pointer content-start justify-items-center gap-[6px] " +
  "border-0 [background:none] p-[36px_12px_0] text-center text-site-ink aria-pressed:cursor-default " +
  "[&_.cos-avatar]:mb-[8px] [&>.cos-item-icon]:mb-[4px] [&>.cos-item-icon]:size-[36px]";

const cosmeticName = (c: Cosmetic) => {
  const key = PIXEL_COSMETIC_NAMES.get(c.id);
  return key ? t(key) : c.name;
};

/** What the preview should look like once the server accepts the patch. */
function applyPatch(view: View, patch: Patch): View {
  if ("showCosmetics" in patch) return { ...view, showCosmetics: patch.showCosmetics };
  const rest = view.equipped.filter((e) => e.slot !== patch.slot);
  if (!patch.id) return { ...view, equipped: rest };
  const next: Equipped = {
    slot: patch.slot,
    id: patch.id,
    options: patch.color ? { color: patch.color } : {},
  };
  return { ...view, equipped: [...rest, next] };
}

function Editor({ d, reload }: { d: CosmeticsState; reload: () => unknown }) {
  const { me, refresh } = useAuth();
  const act = useAction();
  const [slot, setSlot] = useState<CosmeticSlot>("accessory");
  const [replay, setReplay] = useState(0);
  const [scrobbling, setScrobbling] = useState<boolean | null>(null);
  const recent = useApi<UserRecent>(`/user/recent${qs({ name: me!.username, limit: 1 })}`);
  const [local, setLocal] = useState<View | null>(null);
  const [trial, setTrial] = useState<{ item: Cosmetic; color?: string } | null>(null);
  useEffect(() => setLocal(null), [d]);
  const view: View = local ?? {
    equipped: d.equipped,
    showCosmetics: d.showCosmetics,
  };
  const shown = trial ? applyPatch(view, { slot: trial.item.slot, id: trial.item.id, color: trial.color }) : view;
  const appearance = {
    cosmetics: shown.equipped,
    showCosmetics: shown.showCosmetics,
  };

  const save = (patch: Patch) => {
    setTrial(null);
    setLocal(applyPatch(view, patch));
    act.run(async () => {
      try {
        await api("/me/cosmetics", { method: "PATCH", body: patch });
        invalidateProfile(me!.username);
        reload();
        refresh();
      } catch (e) {
        setLocal(null);
        throw e;
      }
    });
  };

  const onTabKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = SLOTS[(SLOTS.indexOf(slot) + step + SLOTS.length) % SLOTS.length];
    setSlot(next);
    document.getElementById(`cos-tab-${next}`)?.focus();
  };

  const ownedIds = new Set(d.owned.map((c) => c.id));
  const owned = d.owned.filter((c) => c.slot === slot);
  const items = [...owned, ...COSMETICS.filter((c) => c.slot === slot && !ownedIds.has(c.id))];
  const current = view.equipped.find((e) => e.slot === slot);
  const nowPlaying = scrobbling ?? shown.equipped.some((item) => item.slot === "scrobble_fx");
  const latest = recent.data && !("hidden" in recent.data) ? (recent.data.nowPlaying ?? recent.data.items[0]) : null;

  return (
    <div className="cos-settings grid gap-[16px]">
      <div className="cos-preview-panel relative border border-site-line bg-site-bg">
        <div
          className="cos-preview profile-theme relative isolate flex min-h-[160px] items-center gap-[18px]
          overflow-hidden rounded-none bg-transparent p-[36px_28px] [&>.cos-avatar]:relative [&>.cos-avatar]:z-2"
          key={replay}
          style={bannerStyle(me!)}
        >
          {me!.banner && <BannerImage src={imageUrl(me!.banner)} />}
          <CosmeticAvatar
            name={me!.username}
            image={me!.image}
            size={88}
            appearance={appearance}
            nowPlaying={nowPlaying}
          />
          <div className="cos-preview-details relative z-2 grid min-w-0 flex-1 gap-[10px] [&_table]:m-0 [&_table]:w-[min(100%,420px)]">
            <div className="hero-name flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-[28px] wrap-anywhere text-site-ink">
              <Username user={{ ...me!, cosmetics: shown.equipped }} font={me?.usernameFont ?? "default"} />
            </div>
            {nowPlaying && latest && <TrackList items={[]} nowPlaying={latest} time compact />}
          </div>
          <ProfileCosmetics user={appearance} contained nowPlaying={nowPlaying} />
        </div>
        <div
          className="cos-preview-controls absolute end-[10px] top-[10px] z-3 flex flex-wrap justify-end
          gap-[6px] [&_[aria-pressed=true]]:bg-site-accent [&_[aria-pressed=true]]:text-site-on-accent"
        >
          <Button
            type="button"
            kind="btn ghost small"
            aria-pressed={nowPlaying}
            onClick={() => setScrobbling(!nowPlaying)}
          >
            {t("settings.cosmeticNowScrobbling")}
          </Button>
          <Button
            type="button"
            kind="btn ghost small"
            disabled={!shown.showCosmetics || !shown.equipped.length}
            onClick={() => setReplay((value) => value + 1)}
          >
            {t("settings.cosmeticReplay")}
          </Button>
        </div>
      </div>
      {trial && (
        <div className="cos-trial flex flex-wrap items-center gap-[10px]">
          <p className="muted small m-0">{t("settings.cosmeticTrying", { name: cosmeticName(trial.item) })}</p>
          <Button type="button" kind="btn ghost small" onClick={() => setTrial(null)}>
            {t("settings.cosmeticStopTrying")}
          </Button>
        </div>
      )}

      <div className="cos-master grid justify-items-start gap-[4px]">
        <Button
          type="button"
          kind="btn ghost"
          aria-pressed={view.showCosmetics}
          disabled={act.busy}
          onClick={() => save({ showCosmetics: !view.showCosmetics })}
        >
          {view.showCosmetics ? t("settings.showCosmeticsOn") : t("settings.showCosmeticsOff")}
        </Button>
        <p className="muted small">{t("settings.showCosmeticsHint")}</p>
      </div>

      <div className="cos-slot-picker">
        <nav
          className={`${subTabsClass} cos-slot-tabs mb-6`}
          role="tablist"
          aria-label={t("settings.cosmeticSlots")}
          onKeyDown={onTabKey}
        >
          {SLOTS.map((s) => {
            const count = d.owned.filter((c) => c.slot === s).length;
            return (
              <button
                type="button"
                role="tab"
                id={`cos-tab-${s}`}
                key={s}
                aria-selected={s === slot}
                aria-controls="cos-panel"
                tabIndex={s === slot ? 0 : -1}
                className={`inline-flex items-center gap-[6px] capitalize
                  data-equipped:after:inline-block data-equipped:after:size-[6px] data-equipped:after:bg-current
                  data-equipped:after:align-middle data-equipped:after:opacity-60
                  ${s === slot ? "active [&_.cos-item-icon]:text-inherit" : ""}`}
                data-equipped={view.equipped.some((e) => e.slot === s) ? "" : undefined}
                onClick={() => setSlot(s)}
              >
                <CosmeticIcon item={{ id: "", slot: s }} />
                {t(SLOT_LABELS[s])}
                {count > 0 && <span className="cos-count text-[0.75em] opacity-60">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div
          id="cos-panel"
          role="tabpanel"
          aria-labelledby={`cos-tab-${slot}`}
          className="cos-grid mt-[16px] grid grid-cols-[repeat(auto-fill,minmax(min(180px,100%),1fr))] gap-[8px]"
        >
          {owned.length === 0 && <p className="muted cos-empty col-span-full m-0">{t("settings.cosmeticSlotEmpty")}</p>}
          {owned.length > 0 && (
            <div className={itemClass} data-equipped={current ? undefined : ""}>
              <button
                type="button"
                className={itemButtonClass}
                aria-pressed={!current}
                disabled={act.busy}
                onClick={() => current && save({ slot, id: null })}
              >
                {slot === "accessory" || slot === "frame" ? (
                  <CosmeticAvatar
                    name={me!.username}
                    image={me!.image}
                    size={64}
                    appearance={{ cosmetics: [], showCosmetics: true }}
                  />
                ) : (
                  <span
                    className="cos-item-icon inline-grid flex-none text-site-muted [&_svg]:size-full"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M5.64 5.64 18.36 18.36" />
                    </svg>
                  </span>
                )}
                <b>{t("settings.none")}</b>
              </button>
            </div>
          )}
          {items.map((c) => {
            const locked = !ownedIds.has(c.id);
            const trying = trial?.item.id === c.id ? trial : null;
            const eq = locked ? undefined : view.equipped.find((e) => e.id === c.id);
            const color = trying ? trying.color : eq?.options.color;
            const name = cosmeticName(c);
            const sample: Equipped = { slot: c.slot, id: c.id, options: { color: color ?? c.colors[0] } };
            const pick = (next: string | undefined) =>
              locked ? setTrial({ item: c, color: next }) : save({ slot, id: c.id, color: next });
            return (
              <div
                key={c.id}
                className={`${itemClass} data-locked:border-dashed`}
                data-equipped={eq || trying ? "" : undefined}
                data-locked={locked ? "" : undefined}
              >
                <button
                  type="button"
                  className={itemButtonClass}
                  aria-pressed={!!(eq || trying)}
                  disabled={act.busy}
                  onClick={() => {
                    if (locked) setTrial(trying ? null : { item: c, color: c.colors[0] });
                    else if (!eq) save({ slot, id: c.id, color: c.colors[0] });
                  }}
                >
                  {c.slot === "accessory" || c.slot === "frame" ? (
                    <CosmeticAvatar
                      name={me!.username}
                      image={me!.image}
                      size={64}
                      appearance={{ cosmetics: [sample], showCosmetics: true }}
                    />
                  ) : (
                    <CosmeticIcon item={c} />
                  )}
                  {c.slot === "name_fx" && (
                    <span className="cos-item-sample hero-name flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 text-[22px] font-bold wrap-anywhere">
                      <Username user={{ ...me!, cosmetics: [sample] }} font={me?.usernameFont ?? "default"} />
                    </span>
                  )}
                  <b>{name}</b>
                  {locked && <span className="muted small">{t("settings.cosmeticNotOwned")}</span>}
                </button>
                {(eq || trying) && c.colors.length > 1 && (
                  <div
                    className="cos-swatches flex flex-wrap justify-center gap-[6px] px-[12px]"
                    role="group"
                    aria-label={t("settings.cosmeticColour", { name })}
                  >
                    {c.colors.map((swatch) => (
                      <button
                        type="button"
                        key={swatch}
                        className="cos-swatch size-[22px] cursor-pointer border-2 border-transparent bg-[var(--swatch,#888)] p-0
                          [box-shadow:inset_0_0_0_1px_rgba(0,0,0,0.3)] aria-pressed:border-[color:var(--text,#fff)]
                          aria-pressed:[outline:2px_solid_rgba(0,0,0,0.35)] aria-pressed:outline-offset-0
                          focus-visible:[outline:2px_solid_var(--accent,#6af4db)] focus-visible:outline-offset-[2px]
                          aria-pressed:focus-visible:[outline:2px_solid_var(--accent,#6af4db)]
                          aria-pressed:focus-visible:outline-offset-[2px]"
                        style={
                          {
                            "--swatch": COSMETIC_COLORS[swatch] ?? "#888",
                          } as CSSProperties
                        }
                        aria-label={t(`settings.${swatch}` as MessageKey)}
                        title={t(`settings.${swatch}` as MessageKey)}
                        aria-pressed={sample.options.color === swatch}
                        disabled={act.busy}
                        onClick={() => pick(swatch)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {act.note}
    </div>
  );
}

export default function CosmeticsSettings() {
  const q = useApi<CosmeticsState>("/me/cosmetics");
  return (
    <Section title={t("settings.cosmetics")}>
      <Async q={q}>{(d) => <Editor d={d} reload={q.reload} />}</Async>
    </Section>
  );
}
