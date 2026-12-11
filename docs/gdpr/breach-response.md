# Personal data breach response

A breach is any loss, theft, unauthorised access, alteration or disclosure of personal data, including a misconfigured bucket or a leaked backup.

## First hour

1. Contain it: revoke leaked credentials, rotate secrets, take the affected service offline if needed. Revoking all sessions is `revokeSessions` in `server/admin/users.repo.ts`; changing a password already ends other sessions.
2. Preserve evidence: copy logs and note times. Do not delete anything.
3. Write down what you know: when it started, what systems, what data categories, how many people, whether data was encrypted, whether it was read or only exposed.

## Decide within 72 hours of becoming aware

- **Notify the supervisory authority** unless the breach is unlikely to risk people's rights and freedoms. Use the authority for the operator's EU representative or lead establishment; otherwise each affected country's authority. Say what happened, categories and approximate numbers, likely consequences, measures taken and a contact. If facts are missing, send what you have and follow up.
- **Notify the people affected, without undue delay,** if the risk is high (for example passwords, private messages or email addresses exposed). Say what happened, what to do (change passwords, watch for phishing) and how to reach you.
- **Record every breach,** notified or not: facts, effects, actions, and the reason for not notifying.

## After

- Fix the cause, add a test or a check, and review whether the retention and minimisation rules would have reduced the impact.
- Tell processors and, where relevant, other controllers (for example Spotify when tokens were exposed) so they can revoke.
- Update this runbook with what you learned.

## Contacts to fill in

Operator on call: __________. Lawyer: __________. Hosting provider security contact: __________. Authority reporting URL: __________.
