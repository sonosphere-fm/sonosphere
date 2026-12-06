import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { Mark } from "../../ui/brand";
import { listTemplates, renderAll, type Template, wrappedHome } from "./posters";

type Rendered = { url: string; file: File };

export const orbitButton =
  "inline-flex min-h-[48px] cursor-pointer items-center justify-center border-2 border-(--fg) px-[22px] py-0 " +
  "tracking-[0.05em] uppercase no-underline [font:700_15px/1_var(--font)]";
export const orbitPrimaryButton = "bg-(--fg) text-(color:--bg)!";

const posterImage = "absolute inset-0 size-full object-contain";

export function PosterPanel({ name, year }: { name: string; year: number }) {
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
    <div className="o-poster relative z-1 h-full">
      <h2 className="o-big">{t("user.orbitPoster")}</h2>
      <div
        className={`o-poster-stage relative [&>svg]:absolute [&>svg]:inset-[35%] [&>svg]:text-(color:--accent) ${current && !rendered ? "loading" : ""}`}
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
        <p className="o-sub">{t("user.orbitPosterUnavailable")}</p>
      ) : (
        <div className="o-templates grid-cols-3 gap-[12px]" role="radiogroup" aria-label={t("user.orbitPosterStyle")}>
          {templates?.map((tpl) => {
            const ready = done[tpl.slug];
            return (
              <button
                key={tpl.slug}
                type="button"
                role="radio"
                aria-checked={tpl.slug === chosen}
                aria-label={tpl.name}
                className={`o-tpl aspect-[9/16] cursor-pointer border-[3px] border-transparent bg-none p-0 aria-checked:border-(--accent) ${!ready && failed[tpl.slug] ? "hidden" : ""}`}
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
