const SAMPLE = 1000;
// what the translation service can read, by detector code
const SOURCES = [
  "ar",
  "bg",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "et",
  "fi",
  "fr",
  "he",
  "hu",
  "it",
  "ja",
  "ko",
  "lt",
  "lv",
  "ms",
  "nl",
  "no",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "sv",
  "tr",
  "uk",
  "zh",
];

/** Links, code, mentions and styling tags, which are neither a language nor safe to translate. */
export const UNTRANSLATED = /`[^`\n]+`|\]\([^)\s]+\)|\[[^\]\n]*=[^\]\n]*\]|\[reset\]|https?:\/\/\S+|@[\w-]+/gi;

export const translates = () => !!process.env.TRANSLATE_TOKEN;

// The detector holds about 100 MB, so it only loads once there is something to translate with.
const detector = async () => {
  const { eld } = await import("eld/small");
  eld.setLanguageSubset(SOURCES);
  return eld;
};
let loading: ReturnType<typeof detector> | undefined;

/** The language a member wrote in, or null when that is unclear or nothing can translate it. */
export async function languageOf(text: string): Promise<string | null> {
  const words = text.slice(0, SAMPLE).replace(UNTRANSLATED, " ");
  if (!translates() || !/\p{L}/u.test(words)) return null;
  const result = (await (loading ??= detector())).detect(words);
  if (!result.language || (!result.isReliable() && /\p{Script=Latin}/u.test(words))) return null;
  // Indonesian and Malay are one language to the detector, and only Indonesian is a site language
  return result.language === "ms" ? "id" : result.language;
}
