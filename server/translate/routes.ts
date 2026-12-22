import { TRANSLATABLE, type Translatable, type Translated } from "../../shared/translate";
import { eventDetails } from "../events/repo";
import { need } from "../guards";
import { bad, int, missing, oneOf, Router, throttle, type Viewer } from "../http";
import { requestLocale } from "../i18n";
import { findJournalWithAuthor } from "../journals/repo";
import { findShout } from "../shouts/repo";
import { findById } from "../users/repo";
import { hiddenFrom } from "../users/service";
import { wikiContent } from "../wiki/repo";
import { translate } from "./service";

export const router = new Router({ jsonOnly: true });

const MAX_ID = 2_147_483_647;

const originals: Record<Translatable, (id: number, viewer: Viewer) => Promise<string[] | null>> = {
  shout: async (id) => {
    const shout = await findShout(id);
    return shout && !shout.deleted ? [shout.body] : null;
  },
  journal: async (id, viewer) => {
    const post = await findJournalWithAuthor(id);
    return post && !hiddenFrom(post.author, viewer) ? [post.journal.title, post.journal.body] : null;
  },
  about: async (id, viewer) => {
    const user = await findById(id);
    return user && !hiddenFrom(user, viewer) ? [user.about] : null;
  },
  wiki: async (id) => {
    const content = await wikiContent(id);
    return content === null ? null : [content];
  },
  event: async (id) => {
    const event = await eventDetails(id);
    return event && [event.description];
  },
};

router.post<Translated>("/api/translate", async (c) => {
  const u = need(c);
  const type = oneOf(c.body.type, TRANSLATABLE) ?? bad("invalidItemType");
  const id = int(c.body.id);
  if (id === null || id < 1 || id > MAX_ID) return missing("itemNotFound");
  await throttle(`translate:${u.id}`, 60, 3600);
  const texts = (await originals[type](id, u)) ?? missing("itemNotFound");
  return { texts: await translate(texts, requestLocale(c.req)) };
});
