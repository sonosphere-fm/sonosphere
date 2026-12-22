import type { Locale } from "../../shared/i18n/core";
import { logger } from "../../shared/log";
import { localeLanguage } from "../../shared/translate";
import { fail } from "../http";
import { charge, getJson, setJson } from "../kv";
import { digest, inParallel } from "../util";
import { languageOf, UNTRANSLATED } from "./language";

const log = logger("translate");
const API = process.env.TRANSLATE_API || "https://translate-api.edideaur.workers.dev/hi/translate";
const TIMEOUT_MS = 10_000;
const ATTEMPTS = 2;
const CHUNK = 1500;
const DAILY_CHARACTERS = 100_000;
const DAY = 86_400;
const KEEP_MS = 30 * DAY * 1000;

const unavailable = () => fail(503, "translationUnavailable");
const code = (language: string) => (language === "no" ? "NB" : language.toUpperCase());

function chunksOf(text: string): string[] {
  const chunks = [""];
  for (const line of text.split(/(?<=\n)/)) {
    const last = chunks.at(-1)!;
    if (last && last.length + line.length > CHUNK) chunks.push(line);
    else chunks[chunks.length - 1] = last + line;
  }
  return chunks;
}

async function request(text: string, source: string, target: string): Promise<string> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.TRANSLATE_TOKEN}` },
    body: JSON.stringify({ sourceLang: code(source), targetLang: code(target), text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Translation service returned HTTP ${res.status}`);
  const json = (await res.json()) as { code?: unknown; data?: unknown };
  if (json.code !== 200 || typeof json.data !== "string") throw new Error("Translation service sent no translation");
  return json.data;
}

/** The translator sometimes drops the brackets and returns a bare x0. */
function restore(translated: string, kept: string[]): string {
  return kept.reduce((text, original, index) => {
    const mark = text.includes(`<x${index}>`) ? `<x${index}>` : new RegExp(`\\bx${index}\\b`);
    if (typeof mark !== "string" && !mark.test(text)) throw new Error("Translation lost a link or tag");
    return text.replace(mark, () => original);
  }, translated);
}

async function translateChunk(chunk: string, source: string, target: string): Promise<string> {
  const kept: string[] = [];
  const text = chunk.trim();
  const masked = text.replace(UNTRANSLATED, (match) => `<x${kept.push(match) - 1}>`);
  if (!/\p{L}/u.test(masked.replace(/<x\d+>/g, ""))) return chunk;
  for (let attempt = 1; ; attempt++) {
    try {
      const translated = await request(masked, source, target);
      return chunk.replace(text, () => restore(translated, kept));
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
    }
  }
}

async function translateText(text: string, source: string, target: string): Promise<string> {
  const key = `translation:v1:${target}:${digest(text)}`;
  const cached = await getJson<string>(key);
  if (cached !== null) return cached;
  if (await charge("translated-characters", text.length, DAILY_CHARACTERS, DAY)) {
    log.warn("daily translation budget is spent");
    return unavailable();
  }
  const chunks = chunksOf(text);
  try {
    await inParallel(
      3,
      chunks.map((chunk, i) => async () => {
        chunks[i] = await translateChunk(chunk, source, target);
      })
    );
  } catch (error) {
    log.warn("could not translate", { source, target, error });
    return unavailable();
  }
  const translated = chunks.join("");
  await setJson(key, translated, KEEP_MS);
  return translated;
}

export async function translate(texts: string[], locale: Locale): Promise<string[]> {
  const target = localeLanguage(locale);
  const source = await languageOf(texts.at(-1)!);
  if (!source || source === target) return unavailable();
  return Promise.all(texts.map((text) => translateText(text, source, target)));
}
