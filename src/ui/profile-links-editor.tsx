import { useState, type KeyboardEvent } from "react";
import type { ProfileLink } from "../../shared/profile-links";
import { CloseIcon, PlusIcon, DotsSixVertical } from "../icons";
import { Button, Input } from "../kit";
import { t } from "../i18n";
import { ProfileLinkIcon } from "./profile-link-icon";

const MAX_LINKS = 8;
const LINK_ROW =
  "profile-link-row grid items-center gap-[8px] grid-cols-[auto_auto_minmax(0,11rem)_minmax(0,1fr)_auto] " +
  "[grid-template-areas:'grip_icon_label_url_remove'] " +
  "[@media(max-width:560px)]:grid-cols-[auto_auto_minmax(0,1fr)_auto] " +
  "[@media(max-width:560px)]:[grid-template-areas:'grip_icon_label_remove'_'._._url_.']";

function move(links: ProfileLink[], from: number, to: number) {
  const next = [...links];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function ProfileLinksEditor({
  links,
  onChange,
}: {
  links: ProfileLink[];
  onChange: (links: ProfileLink[]) => void;
}) {
  const [grabbed, setGrabbed] = useState<number | null>(null);
  const edit = (index: number, patch: Partial<ProfileLink>) =>
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  const nudge = (index: number) => (e: KeyboardEvent) => {
    const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : -1;
    if (to < 0 || to >= links.length) return;
    e.preventDefault();
    onChange(move(links, index, to));
    requestAnimationFrame(() => document.getElementById(`profile-link-grip-${to}`)?.focus());
  };
  return (
    <fieldset className="border-0 p-0 m-0 min-w-0 w-full grid gap-2">
      <legend className="mb-2 text-[14px] font-semibold">{t("settings.profileLinks")}</legend>
      {links.length > 0 && (
        <ol className="list-none m-0 p-0 grid gap-2">
          {links.map((link, index) => (
            <li
              key={index}
              draggable={grabbed !== null}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", String(index))}
              onDragOver={(e) => {
                if (grabbed === null) return;
                e.preventDefault();
                if (grabbed === index) return;
                onChange(move(links, grabbed, index));
                setGrabbed(index);
              }}
              onDragEnd={() => setGrabbed(null)}
              className={`${LINK_ROW}${grabbed === index ? " is-grabbed opacity-50" : ""}`}
            >
              <button
                id={`profile-link-grip-${index}`}
                type="button"
                className="profile-link-grip [grid-area:grip] grid touch-none cursor-grab place-items-center border-0 bg-none p-[6px_2px] text-site-muted active:cursor-grabbing"
                aria-label={t("settings.linkReorder", { n: index + 1 })}
                onPointerDown={() => setGrabbed(index)}
                onPointerUp={() => setGrabbed(null)}
                onKeyDown={nudge(index)}
              >
                <DotsSixVertical className="ico" aria-hidden />
              </button>
              <ProfileLinkIcon url={link.url} />
              <div className="profile-link-label [grid-area:label]">
                <Input
                  aria-label={t("settings.linkLabelAria", { n: index + 1 })}
                  placeholder={t("settings.linkLabel")}
                  value={link.label}
                  maxLength={60}
                  onChange={(e) => edit(index, { label: e.target.value })}
                />
              </div>
              <div className="profile-link-url [grid-area:url]">
                <Input
                  aria-label={t("settings.linkUrlAria", { n: index + 1 })}
                  type="url"
                  required
                  placeholder="https://"
                  value={link.url}
                  maxLength={500}
                  onChange={(e) => edit(index, { url: e.target.value })}
                />
              </div>
              <Button
                type="button"
                kind="btn ghost small"
                aria-label={t("settings.linkRemove", { n: index + 1 })}
                onClick={() => onChange(links.filter((_, i) => i !== index))}
              >
                <CloseIcon />
              </Button>
            </li>
          ))}
        </ol>
      )}
      <div>
        <Button
          type="button"
          kind="btn ghost small"
          disabled={links.length >= MAX_LINKS}
          onClick={() => onChange([...links, { label: "", url: "" }])}
        >
          <PlusIcon /> {t("settings.addLink")}
        </Button>
      </div>
    </fieldset>
  );
}
