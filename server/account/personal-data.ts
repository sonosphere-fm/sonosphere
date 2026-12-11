import { sql } from "drizzle-orm";
import type { Tx } from "../db/client";

// Every table that holds data about a person must be listed here, either exported or excluded with a reason.
// personal-data.test.ts fails when a table with a user link is missing, so new tables can't skip this decision.
type Exported = { by: string[]; omit?: string[] };

export const EXPORTED: Record<string, Exported> = {
  access_owners: { by: ["user_id"] },
  access_user_permissions: { by: ["user_id"] },
  access_user_roles: { by: ["user_id"] },
  account_history: { by: ["user_id"] },
  api_apps: { by: ["user_id"], omit: ["api_key", "secret"] },
  api_sessions: { by: ["user_id"], omit: ["key"] },
  api_tokens: { by: ["user_id"], omit: ["token"] },
  blocks: { by: ["blocker_id", "blocked_id"] },
  catalogue_image_favorites: { by: ["user_id"] },
  catalogue_image_votes: { by: ["user_id"] },
  catalogue_images: { by: ["uploader_id"] },
  cosmetic_audit: { by: ["user_id"] },
  discord_presence: { by: ["user_id"] },
  discord_rich_presence: { by: ["user_id"], omit: ["access_token", "refresh_token"] },
  dm_group_members: { by: ["user_id"] },
  dm_group_messages: { by: ["sender_id"] },
  dm_group_reactions: { by: ["user_id"] },
  dm_groups: { by: ["owner_id"] },
  dm_messages: { by: ["sender_id"] },
  dm_reactions: { by: ["user_id"] },
  dm_threads: { by: ["user_lo", "user_hi"] },
  event_attendance: { by: ["user_id"] },
  event_calendar_feeds: { by: ["user_id"], omit: ["token_hash"] },
  events: { by: ["creator_id"] },
  follows: { by: ["follower_id", "followee_id"] },
  import_jobs: { by: ["user_id"] },
  invites: { by: ["user_id", "inviter_id"] },
  jellyfin_links: { by: ["user_id"], omit: ["password"] },
  listen_imports: { by: ["user_id"] },
  loved_tracks: { by: ["user_id"] },
  notifications: { by: ["user_id", "actor_id"] },
  now_playing: { by: ["user_id"] },
  oauth_accounts: { by: ["user_id"] },
  obsessions: { by: ["user_id"] },
  rec_dislikes: { by: ["user_id"] },
  relay_mirrors: { by: ["user_id"] },
  // What the person wrote; the reported content and staff outcome belong to other people and to moderation.
  reports: { by: ["reporter_id"], omit: ["snapshot", "outcome", "resolution_note", "resolved_by"] },
  sessions: { by: ["user_id"], omit: ["token"] },
  shouts: { by: ["author_id"] },
  spotify_links: { by: ["user_id"], omit: ["access_token", "refresh_token"] },
  subsonic_links: { by: ["user_id"], omit: ["password"] },
  user_cosmetics: { by: ["user_id"] },
  user_equipped: { by: ["user_id"] },
  user_ips: { by: ["user_id"] },
  user_label_assignments: { by: ["user_id"] },
  username_history: { by: ["user_id"] },
  wikis: { by: ["author_id"] },
};

// Journals, playlists, tags and profile settings are written out in readable form by archive.ts.
export const EXCLUDED: Record<string, string> = {
  journals: "in the account archive",
  playlists: "in the account archive",
  taggings: "in the account archive",
  users: "the account section of the archive lists its columns by name",
  scrobbles: "downloaded separately from /api/me/export, because histories can reach millions of rows",
  email_tokens: "single-use secrets; the address itself is in the account section",
  invite_tokens: "single-use secrets",
  user_totp: "authentication secret",
  spotify_auth: "short-lived login state",
  scrobble_receipts: "undo bookkeeping that expires",
  suspicion_queue: "anti-abuse work queue",
  listening_suspicion: "anti-abuse scoring; handled case by case in a privacy request",
  user_trust: "anti-abuse scoring; handled case by case in a privacy request",
  audit_log: "staff record; handled case by case in a privacy request",
  mod_notes: "staff record; handled case by case in a privacy request",
  dm_flags: "safety records; handled case by case in a privacy request",
  erased_accounts: "ids of deleted accounts, kept so a restored backup can be cleaned again; no personal data",
  ban_marks: "kept after deletion on purpose so a ban still holds; handled case by case",
  wiki_locks: "temporary editing locks",
  user_last_scrobbles: "derived from scrobbles",
  user_neighbours: "derived from scrobbles",
  user_artists: "derived from scrobbles",
  user_albums: "derived from scrobbles",
  user_tracks: "derived from scrobbles",
  user_image_storage: "derived from uploaded images",
  import_chunks: "uploaded history, already in scrobbles",
  mail_log: "listed by address in the account section",
  outbox: "queued email; delivered or dropped within days",
};

const quote = (name: string) => sql.identifier(name);

export async function personalRecords(tx: Tx, userId: number, email: string) {
  const records: Record<string, Record<string, unknown>[]> = {};
  for (const [table, { by, omit = [] }] of Object.entries(EXPORTED)) {
    const match = sql.join(
      by.map((column) => sql`${quote(column)} = ${userId}`),
      sql` or `
    );
    const rows = await tx.execute<Record<string, unknown>>(sql`select * from ${quote(table)} where ${match}`);
    records[table] = rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !omit.includes(key))));
  }
  const mail = await tx.execute<Record<string, unknown>>(
    sql`select subject, queued_at, sent_at, delivered_at, opened_at, clicked_at, opens from mail_log where "to" = ${email} order by queued_at`
  );
  records.mail_log = [...mail];
  return records;
}
