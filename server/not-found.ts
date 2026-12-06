import type { Locale } from "../shared/i18n/core";
import { commonText } from "./i18n";
import { escape } from "./seo";

export const NOT_FOUND_LABELS = [
  "pageNotFound",
  "notFoundBody",
  "searchMusic",
  "searchMusicPlaceholder",
  "navHome",
  "navCharts",
] as const;

export async function notFoundContent(template: string, mascot: string, locale: Locale) {
  const labels = new Map(
    await Promise.all(NOT_FOUND_LABELS.map(async (key) => [key, await commonText(locale, key)] as const))
  );
  return template.replace(/@@(\w+)@@/g, (match, key: string) => {
    if (key === "mascot") return escape(mascot);
    const label = labels.get(key as (typeof NOT_FOUND_LABELS)[number]);
    return label === undefined ? match : escape(label);
  });
}
