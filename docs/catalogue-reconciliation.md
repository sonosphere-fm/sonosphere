# Album identity and reconciliation

Apply the catalogue migrations before deploying the new server. They add nullable submitted album-artist and release-ID evidence, a personal-correction flag, nullable album provenance, and verified release mappings. Existing evidence stays null; existing album provenance stays unknown.

All endpoints below require `catalogue.manage`. Mutations require the usual staff `note`. There is no scheduled reconciliation or automatic deletion.

## Verify an identity

`POST /api/admin/catalogue/album-identity`

```json
{
  "id": 123,
  "releaseMbid": "12345678-1234-1234-1234-123456789abc",
  "aliasArtistId": 45,
  "title": "Alternate submitted title",
  "note": "Verified against the release credits"
}
```

Supply a release ID, an alias artist/title pair, or both. Verify the release externally before submitting. A release ID is not a release-group ID: `albums.mbid` continues to mean release group. Conflicting mappings are rejected, not overwritten. Aliases use the existing `album_folds` table and work in single and batched ingestion. Canonical title collisions must first be reviewed through the existing merge tooling.

Only staff-verified release IDs override submitted artist/title metadata. Unknown IDs are retained as evidence but do not establish a shared catalogue identity. Merging albums preserves their verified release mappings and title aliases.

## Reconcile history

`GET /api/admin/catalogue/album-reconciliation?after=0` returns source/target pairs and affected play counts. Continue with the largest source ID returned. All targets for each selected source are included.

`POST /api/admin/catalogue/album-reconciliation` with `source`, `target`, and `note` moves only plays whose stored release ID maps to that target. It preserves track performers, timestamps, submitted evidence, and listening history. Database triggers update listening totals. Personal corrections are excluded. Locked target tracklists are not extended. The operation locks both albums, rechecks the evidence, and audits the count actually moved.

It does not merge or delete either album. Plays without release evidence stay where they are. Legacy data without evidence requires manual investigation and the existing staff merge tools; matching titles alone are not proof of identity.

## Remove unused inferred albums

`GET /api/admin/catalogue/inferred-album-orphans` previews eligible albums.

`POST /api/admin/catalogue/inferred-album-orphans/delete` accepts `ids` (at most 100) and `note`. It locks and rechecks every selected album before deletion and audits only deleted IDs.

Only explicitly inferred albums older than seven days qualify. Unknown/curated provenance, plays, imported totals, identity mappings, now-playing references, artwork, metadata, locked tracklists, wiki locks, community content, audit history, and undo records block removal. Tracklist membership and a track's default album do not by themselves block cleanup: deleting an eligible album removes that membership and clears the default album through foreign keys, without deleting tracks.

Submitted evidence is immutable during edits. Undo restores it together with the personal-correction flag. JSON history exports use the current album artist, omit the original release ID after a personal correction, and mark explicit album removals so a track's default album is not restored on reimport.
