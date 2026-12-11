# Retention and backups

## Automatic purges

| Data                         | Kept                    | Where it runs                                    |
| ---------------------------- | ----------------------- | ------------------------------------------------ |
| IP addresses per account     | 365 days since last use | `server/auth/ips.ts`, job `old-ips`              |
| Email delivery log           | 180 days                | `server/mail/routes.ts`, job `mail-log`          |
| Queued email that never left | 30 days                 | `server/account/retention.ts`, job `old-records` |
| Audit log                    | 730 days                | same                                             |
| Resolved reports             | 365 days                | same                                             |
| Erased-account ids           | 70 days                 | same                                             |
| Unverified accounts          | warned, then purged     | jobs `unverified-warnings`, `unverified-purge`   |

The periods are constants in `retention.ts` and are published in the privacy policy, section 8.4. Change both together.

## Backups

`deploy/backup.sh` keeps hourly dumps for 48 hours, then one a day for 14 days and one a week for 8 weeks, plus the last pre-deploy dumps, and the same rotation offsite. A deleted account can therefore survive in a backup for about eight weeks.

## Restoring without bringing erased accounts back

1. Before restoring, if the live database is still readable, save the ids: `select user_id from erased_accounts`.
2. If the live database is gone, take the ids from the application logs: lines with the message `Account erased` have a `userId`. Logs are kept longer than the backups.
3. Restore as described at the top of `deploy/backup.sh`.
4. Re-delete the accounts: `CONFIRM_RESTORE=1 DATABASE_URL=... bun scripts/reapply-erasures.ts 12 57 301`.
5. Start the app again and spot-check that one of those ids no longer exists.

The restored `erased_accounts` table only knows about erasures up to the time of the backup, which is why steps 1 and 2 matter.
