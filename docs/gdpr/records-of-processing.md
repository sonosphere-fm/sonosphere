# Record of processing activities (draft)

Built from the schema, routes and policy. The operator must confirm every line. Controller name, address and contact are missing on purpose.

## Controller

Operator of Sonosphere. Contact for privacy requests: the address shown in the privacy policy. DPO: none appointed.

## Activities

| Activity                           | People             | Data                                                                                   | Purpose                                        | Legal basis (to confirm)               | Kept                                                              |
| ---------------------------------- | ------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------- |
| Accounts and sign-in               | Members            | Username, email, password hash, sessions, two-factor secret, linked sign-ins           | Provide the service, keep accounts secure      | Contract                               | Until deletion; sessions until sign-out or expiry                 |
| Scrobbling and listening history   | Members            | Plays with times and sources, loved tracks, now playing                                | Provide the service                            | Contract                               | Until deleted by the member or the account                        |
| Public profile and social features | Members            | Display name, about, links, images, follows, blocks, shouts, journals, playlists, tags | Provide the service                            | Contract                               | Until deleted                                                     |
| Private messages                   | Members            | Message text, reactions, group membership                                              | Provide the service                            | Contract                               | Until the account is deleted; copies stay with other participants |
| Connected services                 | Members who opt in | Spotify, Discord, Jellyfin, Subsonic and Last.fm links and tokens                      | Import and display listening                   | Consent                                | Until disconnected or the account is deleted                      |
| Email                              | Members            | Address, delivery log, notification settings                                           | Verification, security, optional notifications | Contract; consent for optional mail    | Log 180 days; failed queue 30 days                                |
| Security and abuse prevention      | Members, visitors  | IP addresses, user agents, rate limits, trust scores, bans, Turnstile signals          | Protect the service                            | Legitimate interests                   | IPs 365 days; ban marks until lifted                              |
| Moderation                         | Members            | Reports, staff notes, audit log                                                        | Safety and integrity                           | Legitimate interests; legal obligation | Resolved reports 365 days; audit log 730 days                     |
| Analytics                          | Visitors           | Page views, referrer, device class, approximate country                                | Understand usage                               | Legitimate interests (cookieless)      | Aggregated                                                        |
| Error reporting                    | Visitors           | Technical error data, possibly user ids                                                | Fix faults                                     | Legitimate interests                   | Per the error tracker's own retention; confirm                    |
| Optional poster maker              | Members who agree  | Username and date range sent to wrapped.devmatei.com                                   | Draw a shareable poster                        | Consent (asked each session)           | Not stored by us beyond a one-day browser cache                   |
| Backups                            | Everyone           | Database dumps                                                                         | Recovery                                       | Legitimate interests                   | About eight weeks, plus offsite copies on the same rotation       |

## Recipients and processors (confirm contracts and transfers)

- Cloudflare: network, DNS, bot checks (Turnstile).
- Hosting and object storage providers named in the policy (Amazon Web Services, Google, Microsoft): confirm which are actually used.
- Email delivery provider behind `SMTP_URL`/`SMTP_HOST`: name it and sign a DPA.
- Error tracker at `rustrak.edideaur.works`: confirm who operates it and what it stores.
- Self-hosted Plausible Community Edition at `plausible.sonosphere.fm`: no third party.
- Spotify, Discord, YouTube and lyrics providers: independent controllers when members use those features.
- Make a Wrapped (wrapped.devmatei.com): independent third party, contacted only after the member agrees.

## International transfers

Servers are in California. EU and UK visitors' data is therefore transferred to the United States. Rely on a documented mechanism for each processor and for the operator itself.

## DPIA screening

Large-scale profiling with legal or similarly significant effects: no. Sensitive categories: private messages are confidential but not special-category; listening history could imply beliefs or health in rare cases, so keep it private-by-choice. Systematic monitoring of public areas: no. Children: possible users aged 13 to 17. Result: a full DPIA is probably not required. Record this decision and revisit when adding recommendations that use more personal data, or any advertising.
