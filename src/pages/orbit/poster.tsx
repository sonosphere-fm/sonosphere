import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { Mark } from "../../ui/brand";
import { listTemplates, renderAll, type Template, wrappedHome } from "./posters";

type Rendered = { url: string; file: File };

export const orbitButton =
  "inline-flex min-h-[48px] cursor-pointer items-center justify-center border-2 border-(--fg) px-[22px] py-0 " +
  "tracking-[0.05em] uppercase no-underline [font:700_15px/1_var(--font)]";
export const orbitPrimaryButton = "bg-(--fg) text-(color:--bg)!";
export const orbitReveal = [
  "[&>*]:opacity-0",
  "motion-reduce:[&>*]:opacity-100",
  "[:where(.o-slide.on)_&>*]:[animation:o-rise_0.8s_cubic-bezier(0.2,0.8,0.2,1)_both]",
  "[:where(.o-slide.on)_&>:nth-child(2)]:[animation-delay:0.12s]",
  "[:where(.o-slide.on)_&>:nth-child(3)]:[animation-delay:0.26s]",
  "[:where(.o-slide.on)_&>:nth-child(4)]:[animation-delay:0.4s]",
  "[:where(.o-slide.on)_&>:nth-child(5)]:[animation-delay:0.55s]",
].join(" ");

const posterImage = "absolute inset-0 size-full object-contain";

function PosterBody({ name, year }: { name: string; year: number }) {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [done, setDone] = useState<Record<string, Rendered>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    const urls: string[] = [];
    listTemplates(year)
      .then((list) => {
        if (abort.signal.aborted) return;
        if (!list.length) throw new Error("no templates");
        setTemplates(list);
        setChosen(list[0]!.slug);
        return renderAll({
          user: name,
          year,
          templates: list,
          signal: abort.signal,
          onDone: (tpl, blob) => {
            const url = URL.createObjectURL(blob);
            urls.push(url);
            const file = new File([blob], `sonosphere-${year}-${name}-${tpl.slug}.png`, { type: "image/png" });
            setDone((prev) => ({ ...prev, [tpl.slug]: { url, file } }));
          },
          onFail: (tpl) => setFailed((prev) => ({ ...prev, [tpl.slug]: true })),
        });
      })
      .catch(() => {
        if (!abort.signal.aborted) setUnreachable(true);
      });
    return () => {
      abort.abort();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [name, year]);

  const current = templates?.find((tpl) => tpl.slug === chosen);
  const rendered = chosen ? done[chosen] : undefined;
  const canShare = !!rendered && !!navigator.canShare?.({ files: [rendered.file] });
  const share = () => {
    if (!rendered) return;
    navigator.share({ files: [rendered.file], title: t("user.orbitTitle", { year }) }).catch(() => {});
  };

  return (
    <div
      className={`o-poster relative z-1 grid h-full grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] grid-rows-[auto_auto_auto_1fr] content-center gap-x-[5vw] gap-y-[3vh] px-[calc(var(--pad-x)+56px)] pt-[96px] pb-[48px] [grid-template-areas:'stage_head'_'stage_picker'_'stage_actions'_'stage_.'] [@media(max-aspect-ratio:1/1)]:flex [@media(max-aspect-ratio:1/1)]:flex-col [@media(max-aspect-ratio:1/1)]:gap-[1.6vh] [@media(max-aspect-ratio:1/1)]:px-(--pad-x) [@media(max-aspect-ratio:1/1)]:pt-[76px] [@media(max-aspect-ratio:1/1)]:pb-[72px] ${orbitReveal}`}
    >
      <h2 className="o-big tracking-[-0.025em] [overflow-wrap:break-word] [font:700_min(var(--big),8svh)/0.98_var(--display)] [grid-area:head]">
        {t("user.orbitPoster")}
      </h2>
      <div
        className={`o-poster-stage relative h-[calc(100svh-160px)] [grid-area:stage] [@media(max-aspect-ratio:1/1)]:h-auto [@media(max-aspect-ratio:1/1)]:min-h-0 [@media(max-aspect-ratio:1/1)]:flex-1 [&>svg]:absolute [&>svg]:inset-[35%] [&>svg]:text-(color:--accent) ${current && !rendered ? "loading [&.loading]:[animation:o-blink_1.4s_ease-in-out_infinite]" : ""}`}
      >
        {rendered ? (
          <img
            className={posterImage}
            key={rendered.url}
            src={rendered.url}
            alt={t("user.orbitPosterAlt", { name, year })}
          />
        ) : current ? (
          <img
            className={`${posterImage} opacity-35 blur-[2px]`}
            src={current.preview}
            alt=""
            referrerPolicy="no-referrer"
          />
        ) : (
          <Mark />
        )}
      </div>
      {unreachable ? (
        <p className="o-sub max-w-[34ch] [font:500_var(--sub)/1.35_var(--font)] [grid-area:picker]">
          {t("user.orbitPosterUnavailable")}
        </p>
      ) : (
        <div
          className="o-templates grid max-w-[min(420px,40svh)] grid-cols-3 gap-[12px] [grid-area:picker] [@media(max-aspect-ratio:1/1)]:flex [@media(max-aspect-ratio:1/1)]:max-w-none [@media(max-aspect-ratio:1/1)]:overflow-x-auto [@media(max-aspect-ratio:1/1)]:[scrollbar-width:none]"
          role="radiogroup"
          aria-label={t("user.orbitPosterStyle")}
        >
          {templates?.map((tpl) => {
            const ready = done[tpl.slug];
            return (
              <button
                key={tpl.slug}
                type="button"
                role="radio"
                aria-checked={tpl.slug === chosen}
                aria-label={tpl.name}
                className={`o-tpl aspect-[9/16] [@media(max-aspect-ratio:1/1)]:w-[13vw] [@media(max-aspect-ratio:1/1)]:flex-none cursor-pointer border-[3px] border-transparent bg-none p-0 aria-checked:border-(--accent) ${!ready && failed[tpl.slug] ? "hidden" : ""}`}
                onClick={() => setChosen(tpl.slug)}
              >
                <img
                  className={`size-full object-cover ${ready ? "" : "opacity-50"}`}
                  src={ready ? ready.url : tpl.preview}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-start gap-[12px] [grid-area:actions]">
        {rendered && canShare && (
          <button type="button" className={`${orbitButton} ${orbitPrimaryButton}`} onClick={share}>
            {t("user.orbitShare")}
          </button>
        )}
        {rendered && (
          <a
            className={`${orbitButton} ${canShare ? "bg-transparent" : orbitPrimaryButton}`}
            href={rendered.url}
            download={rendered.file.name}
          >
            {t("user.orbitSave")}
          </a>
        )}
        <a
          className="underline underline-offset-[3px] [font:600_15px/1_var(--font)]"
          href={wrappedHome(chosen ?? "")}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("user.orbitMakeWrapped")}
        </a>
      </div>
    </div>
  );
}

export type Consent = "yes" | "no" | null;

export function PosterPanel({
  name,
  year,
  consent,
  onChoose,
}: {
  name: string;
  year: number;
  consent: Consent;
  onChoose: (choice: "yes" | "no") => void;
}) {
  if (consent === "yes") return <PosterBody name={name} year={year} />;
  return (
    <div
      className={`o-consent relative z-1 flex h-full flex-col items-start justify-center gap-[3vh] px-[calc(var(--pad-x)+56px)] [@media(max-aspect-ratio:1/1)]:px-(--pad-x) ${orbitReveal}`}
      role="dialog"
      aria-labelledby="orbit-consent-title"
    >
      <h2
        id="orbit-consent-title"
        className="o-big max-w-[18ch] tracking-[-0.025em] [overflow-wrap:break-word] [font:700_min(var(--big),8svh)/0.98_var(--display)]"
      >
        {t("user.orbitConsentTitle")}
      </h2>
      <p className="o-sub max-w-[52ch] [font:500_var(--sub)/1.35_var(--font)]">
        {t("user.orbitConsentBody", { name })}
      </p>
      <div className="flex flex-wrap gap-[12px]">
        <button type="button" className={`${orbitButton} ${orbitPrimaryButton}`} onClick={() => onChoose("yes")}>
          {t("user.orbitConsentAllow")}
        </button>
        <button type="button" className={`${orbitButton} bg-transparent`} onClick={() => onChoose("no")}>
          {t("user.orbitConsentSkip")}
        </button>
      </div>
    </div>
  );
}
