import * as Sentry from "@sentry/bun";
import * as mbdb from "../metadata/mbdb";
import { norm } from "../util";

/** Who a scrobble is credited to: the lead artist and anyone else on the track. */
export type Billing = { artist: string; guests: string[] };

// "Toby Fox feat. Camellia", "Bladee (ft. Ecco2K)"
const FEAT = /^(.+?)\s+[([]?\s*(?:feat\.?|ft\.?|featuring)\s+(.+?)\s*[)\]]?$/i;
const FEATURE_MARKER = /(?:(?:feat|ft)\.\s*|(?:feat|ft|featuring)\s+|w\/\s*)/i;
const DELIMITED_MARKER = new RegExp(`(?:${FEATURE_MARKER.source}|with\\s+|hosted\\s+by\\s+|re:\\s*|ref\\.\\s*)`, "i");
const BRACKETED_CREDIT = /\s*(?:[-–—]\s*)?(?:\(([^()]*)\)|\[([^\[\]]*)\]|\{([^{}]*)\})(?=$|\s+[-–—]\s+)/;
const DASH_CREDIT = new RegExp(`(?:\\s+[-–—]\\s*|[-–—]\\s+)${DELIMITED_MARKER.source}([^()[\\]{}]+)$`, "i");
const BARE_CREDIT = new RegExp(`\\s+${FEATURE_MARKER.source}([^()[\\]{}]+)$`, "i");
const BRACKETED_MARKER = new RegExp(`^\\s*${DELIMITED_MARKER.source}`, "i");

function titleFeature(title: string) {
  const bracketed = BRACKETED_CREDIT.exec(title);
  if (bracketed?.index) {
    const content = bracketed[1] ?? bracketed[2] ?? bracketed[3]!;
    const marker = BRACKETED_MARKER.exec(content);
    const guest = marker && content.slice(marker[0].length).trim();
    if (guest) return { index: bracketed.index, end: bracketed.index + bracketed[0].length, guest };
  }
  const suffix = DASH_CREDIT.exec(title) ?? BARE_CREDIT.exec(title);
  const guest = suffix?.[1]?.trim();
  if (!suffix?.index || !guest || /\s[-–—]\s/.test(guest)) return null;
  if (/\d$/.test(title.slice(0, suffix.index)) && /^\s+ft\./i.test(suffix[0])) return null;
  return { index: suffix.index, end: title.length, guest };
}

export function withoutTitleFeature(title: string): string {
  const feature = titleFeature(title);
  return feature ? title.slice(0, feature.index) + title.slice(feature.end) : title;
}
// "Bladee & Ecco2K", "Cynthoni, Sewerslvt", "Skrillex x Fred again..", "A / B"; the separators are kept
const JOINT = /(\s*[,;]\s*(?:(?:&|and)\s+)?|\s+(?:&|\/|\+|x|×|and|with|vs\.?)\s+)/i;
const LIST = /^\s*[,;]\s*$/;
const PLAIN_JOIN = /^\s*(?:[,;]\s*(?:&\s*)?|&\s*)$/;
// "Willie Nelson & Family" is one act
const COMPANY = new Set([
  "friends",
  "co",
  "co.",
  "company",
  "family",
  "band",
  "the band",
  "orchestra",
  "his orchestra",
]);

const knowledge = new Map<string, boolean>();
const KNOWLEDGE_LIMIT = 20_000;
type Answer = boolean | null;
let queued = new Map<string, string>();

async function loadQueued(): Promise<void> {
  const batch = queued;
  queued = new Map();
  try {
    if (!mbdb.available()) return;
    const found = await mbdb.knownArtists([...batch.values()]);
    for (const [key, name] of batch) knowledge.set(key, found.has(name));
    for (const key of knowledge.keys()) {
      if (knowledge.size <= KNOWLEDGE_LIMIT) break;
      knowledge.delete(key);
    }
  } catch (e) {
    if (mbdb.isConnectionError(e)) mbdb.pause(e);
    else {
      console.error("billing:", e);
      Sentry.captureException(e);
    }
  }
}

let flushing: Promise<void> | null = null;

function known(name: string): Answer {
  const key = norm(name);
  const cached = knowledge.get(key);
  if (cached !== undefined) return cached;
  if (!mbdb.available()) return null;
  queued.set(key, name);
  flushing ??= Promise.resolve().then(() => {
    flushing = null;
    return loadQueued();
  });
  return null;
}

const WAIT_MS = 1500;
const IMPATIENT_MS = 60_000;
let impatientUntil = 0;

// A joint credit filed unsplit becomes an artist of its own, so a first spelling waits briefly for its answer; a slow copy isn't waited on again for a minute.
async function answered(): Promise<boolean> {
  const loading = flushing;
  if (!loading || Date.now() < impatientUntil) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), WAIT_MS);
  });
  const done = await Promise.race([loading.then(() => true), late]);
  clearTimeout(timer);
  if (!done) impatientUntil = Date.now() + IMPATIENT_MS;
  return done;
}

function joint(name: string) {
  const bits = name.split(JOINT);
  const parts: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < bits.length; i += 2) {
    const part = bits[i]!.trim();
    if (!part) continue;
    if (parts.length) seps.push(bits[i - 1]!);
    parts.push(part);
  }
  if (parts.length < 2 || parts.some((p) => COMPANY.has(norm(p)))) return { name, parts: [], pairs: [], plain: false };
  // "Kanye West; Kanye West" is a repeated tag, "Johnson & Johnson" a name
  if (new Set(parts.map(norm)).size === 1 && !seps.every((s) => LIST.test(s)))
    return { name, parts: [], pairs: [], plain: false };
  // "Choir of King's College, Cambridge" has a comma of its own
  const pairs = seps.map((sep, i) => (LIST.test(sep) ? `${parts[i]}${sep.trim()} ${parts[i + 1]}` : null));
  return { name, parts, pairs, plain: seps.every((s) => PLAIN_JOIN.test(s)) };
}

// Only split when each part is a known artist and the whole isn't. Names listed after an explicit "feat." are separate
// artists even when MusicBrainz has never heard of them.
function apart(
  { name, parts, pairs, plain }: ReturnType<typeof joint>,
  answers: Map<string, Answer>,
  featured = false
): string[] {
  if (!parts.length || answers.get(norm(name)) !== false) return [name];
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const joined = pairs[i];
    if (joined) {
      const answer = answers.get(norm(joined));
      if (answer === null || answer === undefined) return [name];
      if (answer) {
        out.push(joined);
        i++;
        continue;
      }
    }
    out.push(parts[i]!);
  }
  if (featured && plain) return out;
  return out.every((p) => answers.get(norm(p))) ? out : [name];
}

function credits(artist: string, track: string) {
  const feat = FEAT.exec(artist);
  const titled = titleFeature(track);
  const whole = feat ? null : joint(artist);
  const lead = feat && joint(feat[1]!);
  const featured = feat && joint(feat[2]!);
  const named = titled && joint(titled.guest);
  const candidates = new Map<string, string>();
  if (feat) candidates.set(norm(artist), artist);
  for (const credit of [whole, lead, featured, named]) {
    if (!credit?.parts.length) continue;
    for (const name of [credit.name, ...credit.parts, ...credit.pairs]) {
      if (name) candidates.set(norm(name), name);
    }
  }
  return { whole, lead, featured, named, candidates };
}

/** Looks up a batch's names together, so its credits don't each wait their turn. */
export async function prime(batch: { artist: string; track: string }[]): Promise<void> {
  for (const { artist, track } of batch) {
    for (const name of credits(artist, track).candidates.values()) known(name);
  }
  await answered();
}

export async function billing(artist: string, track: string): Promise<Billing> {
  const { whole, lead, featured, named, candidates } = credits(artist, track);
  const answers = new Map<string, Answer>();
  for (const [key, name] of candidates) answers.set(key, known(name));
  if ([...answers.values()].includes(null) && (await answered())) {
    for (const key of candidates.keys()) answers.set(key, knowledge.get(key) ?? null);
  }
  // Explicit features still split when a lookup fails.
  const split = lead && !answers.get(norm(artist));
  const [first, ...rest] = split ? apart(lead, answers) : whole ? apart(whole, answers) : [artist];
  const guests = featured && split ? apart(featured, answers, true) : [];
  const titleGuests = named ? apart(named, answers, true) : [];
  const seen = new Set([norm(first!)]);
  const others = [...rest, ...guests, ...titleGuests].filter((g) => {
    const n = norm(g);
    if (!n || seen.has(n)) return false;
    seen.add(n);
    return true;
  });
  return { artist: first!, guests: others };
}
