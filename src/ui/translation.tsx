import { useState, type ComponentProps } from "react";
import { localeLanguage, type Translatable, type Translated } from "../../shared/translate";
import { locale, t } from "../i18n";
import { Button } from "../kit";
import { api, useAuth } from "../lib";
import { Markdown } from "../md";
import { useAction } from "./base";

const languageName = (language: string) => {
  const name = new Intl.DisplayNames([locale()], { type: "language" }).of(language);
  return name ?? language;
};

/** Swaps member text for a translation on request. `texts` holds whichever version is showing. */
export function useTranslation(type: Translatable, id: number, language: string | null, originals: string[]) {
  const { me } = useAuth();
  const act = useAction();
  const source = JSON.stringify([type, id, locale(), originals]);
  const [translation, setTranslation] = useState<{ source: string; texts: string[] } | null>(null);
  const [showing, setShowing] = useState(false);
  const ready = translation?.source === source ? translation : null;
  const translated = showing && !!ready;

  const toggle = () => {
    if (translated) return setShowing(false);
    if (ready) return setShowing(true);
    act.run(async () => {
      const { texts } = await api<Translated>("/translate", { body: { type, id } });
      setTranslation({ source, texts });
      setShowing(true);
    });
  };

  const control = me && language && language !== localeLanguage(locale()) && (
    <div className="my-1 text-[13px] text-site-muted">
      {translated && <>{t("common.translatedFrom", { language: languageName(language) })} · </>}
      <Button type="button" kind="link small" loading={act.busy} onClick={toggle}>
        {translated ? t("common.showOriginal") : t("common.translate")}
      </Button>
      {act.note}
    </div>
  );
  return { texts: translated ? ready.texts : originals, control };
}

export function TranslatableMarkdown({
  type,
  id,
  language,
  text,
  ...props
}: ComponentProps<typeof Markdown> & { type: Translatable; id: number; language: string | null }) {
  const { texts, control } = useTranslation(type, id, language, [text]);
  return (
    <>
      <Markdown {...props} text={texts[0]!} />
      {control}
    </>
  );
}
