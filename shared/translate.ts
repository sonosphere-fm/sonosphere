import type { Locale } from "./i18n/core";

export const TRANSLATABLE = ["shout", "journal", "about", "wiki", "event"] as const;
export type Translatable = (typeof TRANSLATABLE)[number];
/** In the order the original shows them: a journal post sends its title, then its body. */
export type Translated = { texts: string[] };

export const localeLanguage = (locale: Locale) => (locale === "zh-Hans" ? "zh" : locale);
