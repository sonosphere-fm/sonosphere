# Answering privacy requests

Requests arrive at the privacy address in the policy. Answer within one month of receiving a verified request; extend by up to two more months for complex or numerous requests and say so within the first month.

## Verify

- From the account's email address, or while signed in: enough.
- Anything else: ask for proof they control the account (for example a one-time message from a signed-in session). Never disclose data to an unverified requester, and never confirm that an account exists.
- Agents need written authority from the person.

## Access and portability

1. Point the person to Settings, Your data: "Download all your data" (JSON) and the scrobble and loved-track downloads (CSV or JSON).
2. If they cannot sign in, an admin signs in as them only with their consent, or produces the same files from the database with `accountArchive(userId)` and the scrobble export.
3. Items deliberately not in the downloads are listed in `EXCLUDED` in `server/account/personal-data.ts`. For an access request, check each: staff notes, audit entries, safety flags, trust scores and ban marks about the person. Disclose them unless doing so would reveal another person's data or compromise a safety or fraud investigation; record the reason when withholding.
4. Private messages: the downloads include messages the person sent. Messages they received belong to the senders as well; they can already read them in the inbox.

## Erasure

1. Self-service: Settings, Account, delete account (needs the password). Staff can delete from the admin user page.
2. Both paths cascade to the person's data, remove the email log and queue for their address and record the id in `erased_accounts`.
3. What remains on purpose: catalogue contributions attributed to a deleted user, derived and aggregate data, staff records within their retention periods, ban marks, and backups until they rotate out (see retention-and-backups.md). Tell the person this when you confirm.
4. If the person asks about data shared with third parties (Spotify, Discord, Make a Wrapped), tell them to contact those services; we cannot delete it for them.

## Correction

Members edit profile data in settings. For anything they cannot edit (for example username history), fix it from the admin tools and note it in the audit log.

## Restriction and objection

Restriction: suspend the account (it stays but is not processed further beyond storage) and note the reason. Objection to processing based on legitimate interests: assess it and stop unless there are compelling grounds; for analytics and optional features the answer is usually to turn them off for that person.

## Record keeping

Keep a short log: date received, request type, how verified, what was sent or withheld and why, date answered. Do not store copies of the data sent.
