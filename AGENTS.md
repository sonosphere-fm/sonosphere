# Sonosphere

Scrobbling service and music community. Bun server (`server/`), React frontend (`src/`), shared types (`shared/`). Read `DESIGN.md` before UI work.

## Commands

Use Bun only, never npm/Node.

- `bun run dev`: dev server on :3000 (runs migrations, imports dev data, starts workers)
- `bun run typecheck`, `bun run build`, `bunx biome format --write <files>`
- `bun run test` runs each test file in its own process. Never run bare `bun test`: module mocks leak between files (over a thousand false failures and gigabytes of memory), and it reads `.env`.
- `bun run typecheck:locales` checks locale catalogs against English. Use it when debugging Auto-translate; `bun --no-env-file scripts/translate.ts --preview-prune` shows what the workflow would remove without editing catalogs.
- `bun run db:generate`: migration from `server/db/schema.ts` changes
- The pre-commit hook (`.githooks`, installed by `bun install`) runs Biome on staged files and the typecheck. CI also checks migrations match the schema and audits dependencies.

Never run `bun run reset`. Importing any DB module runs migrations against `DATABASE_URL`.

## Code style

- Near-zero comments. Only explain a non-obvious why.
- No crammed one-liners, no unreachable fallbacks, no speculative abstractions.
- Delete dead code; don't leave it commented out or unused.
- Match the surrounding feature's patterns: routes, `repo.ts` queries, services.
- Use existing helpers: `bad`/`fail`/`missing`, guards in `server/guards.ts`, `limit`, `paging`.
- Request bodies are untrusted; validate every field.
- Every user-facing string goes through i18n. Add new keys to `shared/i18n/en` only. The Auto-translate workflow (`scripts/translate.ts`) fills missing translations and prunes unused keys from all locales in one commit. It never rewrites an existing translation value.
- Use explicit translation keys in lookup maps for dynamic labels (for example, Spotify diagnostics states and outcomes). Interpolated key suffixes can pass ordinary typecheck and then get pruned by Auto-translate.
- UI: keep Astryx components. Use `<Arrow>`, never a unicode arrow. No em dashes.
- Don't hand-edit generated `src/themes/sonosphere/sonosphere.*` files.

## Frontend styling and review

- Put component-owned styles in Tailwind `className` on the actual TSX elements. Use a local class constant for repeated markup within a component. Moving rules into adjacent CSS files or rewriting them as `@apply` is a fallback, not an inline migration.
- Keep `src/styles.css` under 1,000 normally formatted lines. Keep shared themes, resets, keyframes, and rules that genuinely need CSS in small feature-named sheets. Preserve layer and import order, responsive boundaries, reduced motion, forced colors, RTL, and profile palette overrides. Preserve selector hooks used by tests, scripts, and shared styles. CSS shared with initial server-rendered HTML must still work before the app bundle arrives.
- For broad styling migrations, compare the generated CSS and check representative browser states; a successful build and unit tests do not verify appearance. Report the actual migration coverage.
- Safari can blur a focused picker option with no `relatedTarget` before the clicked option saves. Keep the username-font picker open through that blur while preserving outside-click, Tab, and Escape dismissal. Keep the signup sphere SVG outside the transformed 3D orbit layer to avoid flattening and resampling it.
- Profile banner blur applies to the image only; preserve the overlay and foreground, the saved 0–20 px range, and zero as off. Keep the preview and rendered banner in sync. Style custom range controls for WebKit and Firefox, including focus-visible and disabled states.
- For local diff review, regenerate `.worktrees/local-diff.html` from `HEAD` and the relevant untracked source files. Show old and new file line numbers from each hunk, open the result in Helium when requested, and count added and removed lines over the same scope. Exclude logs, exports, and scratch files from source totals.

## Gotchas

- `c.user` is the effective viewer, `c.actor` the real session owner (differ while impersonating). Authorize against `c.user`; use `owner()` for account-security actions.
- Scrobbles dedupe on user + track + played-at second. `user_artists/albums/tracks` are trigger-maintained tallies; keep them consistent. Histories can be millions of rows: work set-based.
- `api<T>("/me")` adds the `/api` prefix.
- Hot reload must not stack timers or sockets; follow the `globalThis` patterns.
- Never print or commit secrets, `.env`, or local data.

## Access and catalogue behavior

- Site ownership is separate from the Administrator role. `ADMIN_USERS` and the dev importer can bootstrap persistent ownership; removing a name from `ADMIN_USERS` does not revoke it. Delegated access managers cannot grant permissions beyond their own. Universal Default grants are not additional grants when a custom role inherits Default, and direct user denials still apply.
- Keep protected role fields separate from badge-only edits. Badge display order is a user preference, not an access change. Contribution permissions and numeric overrides are separate: the highest applicable role limit wins, while probation, IP limits, storage quota, and file size each remain independent. Check the current access and probation code before quoting limits or qualification times.
- Keep submitted scrobble text and source alongside resolved catalogue IDs. Treat historical imports separately from newly recorded plays (including connected Spotify plays); preserve transactional import progress, deduplication, and post-write listening notifications. Catalogue merges keep the target ID and must move dependent references without double-counting plays.
- Track performers and album artists are separate. Carry explicit album artist through live connectors, historical imports, export/reimport, and resolution cache keys. Do not infer a soundtrack's album artist from each track's singer. `albums.mbid` is a MusicBrainz release-group ID; verified release IDs belong in `album_releases` and ingestion aliases in `album_folds`.
- Normalize explicit feature credits while preserving the guests and original submitted title. Cover bracketed credits and explicit forms such as `w/`, dash-delimited `with`, `hosted by`, `re:`, and `ref.`. Keep plain titles such as `Song with Guest` and version qualifiers intact. Use complete, unambiguous source ranks for Last.fm tracklists; otherwise preserve source order.
- Review historical duplicates using release IDs, edition evidence, tracklists, and provenance. Title or artist overlap alone cannot justify merging an original, remix, deluxe release, or numbered soundtrack volume. Use the audited staff UI for live repairs; verify the surviving ID, credits, track order, and play totals. Orphan cleanup must respect submitted evidence, aliases, and dependent references.
- Track merges deduplicate same-user, same-second plays and move distinct plays atomically. Diagnose merge timeouts through the actual query and trigger costs; preserve set-based tally updates rather than returning to per-scrobble aggregate writes.
- When changing image uploads, check the gallery, main artwork, thumbnails, subsections, and their caches together. Preserve validated, metadata-stripped GIFs on surfaces that support animation, including About me. Old uploads flattened to WebP cannot recover their discarded frames.
- Background animation policy follows visibility **and** focus, not initial loading. Drop transient scrobble effects while unfocused rather than replaying a backlog; don't interrupt scrobbling. Guard browser-only setup against partial DOM environments in tests. Distinguish normal listening-data refetches from service-worker or stale-chunk recovery that reloads the document.

## Public HTML, SEO, and releases

- `server/app.ts` serves the initial HTML; `server/seo.ts` owns public metadata, canonical URLs, and page status; `server/sitemap.ts` owns discovery. Keep these aligned with React routes and API visibility rules. Sample live sitemap URLs across entity types for redirects, non-200 responses, `noindex`, and canonical mismatches. Search Console is needed to distinguish discovery and indexing problems from poor ranking.
- Render meaningful public content and links before JavaScript. The default charts, artist overviews, and album overviews share queries with their React pages. Preserve ranking, tracklist order and version folding, and public listening totals. Don't put default chart rows on a filtered view or embed viewer data in shared caches. Keep tabs and aliases intentional when changing canonicals or cache keys.
- `/help` and `/developers` use the normal Sonosphere app shell for browser HTML. Preserve the shared documentation source, explicit Markdown routes, `Accept: text/markdown` negotiation, and `llms.txt` discovery without replacing the browser UI with standalone HTML.
- Unknown paths and confirmed missing resources should return HTTP 404 with the Sonia layout, search, and Home/Charts links in the initial HTML. Preserve valid app routes, import-on-open for eligible catalogue viewers, and authorization-sensitive visibility. Check missing resources before redirecting aliases. API and asset errors retain their own response formats.
- React is a frontend build dependency; the production image installs server dependencies only. Render React-based static documents or templates during `scripts/build.ts` (see Guidelines and the 404 template), then serve generated files from `dist/`. Verify new shell behavior in `deploy/tests/image-smoke.sh`; a local build and unit tests alone don't verify the packaged runtime.
- A green Publish image workflow verifies the packaged release; it doesn't prove production is serving it. Check Auto-translate separately. If remote `main` advances while the local tree has unrelated edits, integrate the scoped commit in a separate worktree and push normally. Preserve upstream changes and leave unrelated edits unstaged.

## CI and database diagnostics

- Read the actual job logs, timings, and first failing step. Separate test fixture setup, browser startup, application assertions, image smoke tests, publishing, and rollout. Staff Deploys and CI shows the running commit separately from publish history.
- Preserve the translation-only release gate: verify the sync commit is a direct child of the triggering revision and changes only allowed translation files, then rebuild against a tested parent image. No-op translation runs should skip dependency installation and release work. Translation service failures may leave partial results; validate changed catalogs before publishing them.
- For browser hangs, check whether seed subprocesses exit; background cache timers must not hold one-shot processes open. Stale-chunk tests need a route that actually loads a lazy chunk. After schema changes, update positional mock rows and database fixtures as well as the migration; regenerate against current `main` if migration numbers collide.
- Keep large fixture inserts on their own timeout inside the setup transaction. Don't relax production query timeouts or performance assertions to accommodate bulk seeding. For real slow queries, map `pg_stat_statements` entries to query builders, compare representative plans and results, and measure index write costs on scrobble-maintained tables before adding indexes.
- For stalled Last.fm imports, distinguish browser download and chunk upload from queued server processing. Check the correct instance, account, job status, and uploaded chunk count before retrying. With a fully uploaded queued job, inspect worker startup and `lease_fences`; unset or empty `VALKEY_URL` allows single-process in-memory leases, but a configured unreachable Valkey can prevent acquisition. Check the app's actual environment without exposing credentials. Restore the worker path before re-uploading; a cancelled job does not resume. Starting disposable PostgreSQL or Valkey is separate from starting or restarting the app.

## Artwork and Spotify

- Personal artwork favorites are per viewer and catalogue entity. Keep community votes and the public default independent; prefer entity IDs over matching by image ID, since artwork can be shared. Preserve favorites across catalogue merges and fall back to the community image when a favorite is removed. Keep raw gallery previews and image URLs independent of viewer preferences. Discord Rich Presence uses the listening account's artwork choice and shows the same image to everyone viewing that presence.
- Spotify quota diagnostics should read the limiter's real counters and distinguish quota-store failures, budget denials, and Spotify-side limits. Keep current playback checks and history catch-up distinct when interpreting diagnostics.
- Spotify recent-play history omits local files. Schedule a timely verification poll when now playing shows a local file that hasn't played long enough to qualify. A play the integration never saw cannot be recovered from Spotify history; don't route the direct integration through Last.fm to compensate.
- Spotify push experiment: an inactive instrumented librespot device received track URIs and titles over Dealer; the standalone Bun/TypeScript PKCE probe got HTTP 403 on Connect registration. This did not establish a supported account-wide playback feed. Spotify Soloist is an official option for playback it controls; no inactive account-wide feed was demonstrated.

## External music recovery and federation research

- In Navidrome, a nonzero playlist count with no returned songs and a header-only M3U is consistent with orphaned references after reindexing, even when no songs are marked missing. Confirm against a database backup or old playlist export before relinking. Preserve the original playlist, order, and repeats; create a separate recovery playlist when reconstructing from partial evidence.
- Sonora's Flatpak listening history is stored in its app-data `sonora/state.sqlite`. Open it read-only; export the chronological plays, unique tracks, and queue separately into ignored local data. History does not establish original playlist order or favorites. Check both local favorites and cached Navidrome starred items; match recovered songs by evidence and skip ambiguous results.
- A global stats hub is a proposal, not a shipped feature. Prefer an optional, off-by-default aggregate service over requiring AT Protocol for ordinary self-hosting. Keep instance accounts and individual histories local; use stable catalogue IDs where available, and address identity matching, submission abuse, and withdrawal before relying on global rankings.

## Before finishing

Format touched files, typecheck, build for frontend changes. Commit only when asked, terse one-line messages. Report what you actually verified.
