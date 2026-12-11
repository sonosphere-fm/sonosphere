# GDPR working file

Engineering and operations notes for handling personal data. This is a working file for the operator, not legal advice or a statement of compliance. Have a privacy lawyer review it and the privacy policy before relying on it.

| File                                                 | What it is                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [records-of-processing.md](records-of-processing.md) | Draft Article 30 record built from the code                                                                       |
| [subject-requests.md](subject-requests.md)           | How to answer access, erasure, correction, restriction and objection requests                                     |
| [retention-and-backups.md](retention-and-backups.md) | What is kept how long, what runs automatically, and how to restore a backup without bringing erased accounts back |
| [breach-response.md](breach-response.md)             | Steps and clocks for a personal data breach                                                                       |

## What the code enforces

- `server/account/personal-data.ts` lists every table that holds data about a person as exported or excluded with a reason. `personal-data.test.ts` fails when a new table with a user link is missing from the list, and when an export would include a credential column.
- `GET /api/me/archive` ("Download all your data") returns the account, profile, journals, playlists, tags and the exported tables. Scrobbles and loved tracks are in `GET /api/me/export`.
- Account deletion (self-service and by staff) removes the account, cascades to its data, and deletes the email log and outgoing queue entries for the address. It records the numeric id in `erased_accounts` and logs `Account erased`.
- `server/account/retention.ts` runs daily and drops old audit logs, resolved reports, failed mail and old erasure records. IP addresses (`auth/ips.ts`) and the email log (`mail/routes.ts`) have their own purges.
- `server/account/gdpr.integration.test.ts` seeds a person, checks the archive, deletes the account and checks that nothing still points at them. It needs a disposable PostgreSQL database and runs in CI.

## Needs the operator

These cannot be done in code.

1. **Name the controller** in the privacy policy (legal entity, postal address) and decide whether an EU or UK representative is needed (Article 27) because the operator is in the United States.
2. **Sign data processing agreements** with every processor in the records file, and check each one's transfer mechanism (standard contractual clauses or the EU–US Data Privacy Framework).
3. **Decide the age rule.** Signup asks people to confirm they are at least 13. Where consent is the legal basis, the digital age of consent is between 13 and 16 depending on the country.
4. **Confirm the analytics wording.** The policy describes Cloudflare Web Analytics, and the site also loads a self-hosted Plausible Community Edition script. The policy now mentions both; check that Cloudflare Web Analytics is really enabled before keeping that sentence.
5. **Bump the policy date.** The shared "last updated" date in `src/pages/legal-document.tsx` also covers the Terms, so change it when you publish the policy edits.
6. **Check the retention periods** in `retention.ts` against what you are willing to defend, and change the policy with them.
7. **Decide on a DPO** (only required if processing meets the Article 37 tests) and a named contact for privacy requests.
8. **Run a restore drill** using [retention-and-backups.md](retention-and-backups.md) and a breach tabletop using [breach-response.md](breach-response.md).
9. **Consider a DPIA.** Public listening profiles and recommendations are profiling at modest scale; the screening notes in the records file explain why it is probably not required but should be recorded as a decision.
