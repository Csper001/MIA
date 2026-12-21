# Mia automatic account deletion — gated release runbook

## Status (2026-12-21)
- Production schema and disabled worker deployed. The queue is empty, no schedule exists, and no real account deletion was performed.
- Free isolated test project created, with a schema-only copy and synthetic accounts. All 31 live acceptance assertions passed: authenticated A/B, active-work hold, pending guard, only A's Auth identity, saved and orphan objects and tracked rows removed, B's data and session preserved, old A access/refresh denied, completed jobs scrubbed, queue idle. Notification adapter was mocked in that isolated test.
- Existing 15 mock worker tests passed. Additional live worker gate checks passed (missing/incorrect secret 401, valid secret while disabled 503).
- Production RESEND_API_KEY and Mia sender verified with Resend's synthetic delivered test address: API accepted the message. The owner separately confirmed receipt of the December 21 test in their AOL inbox. The temporary mail and test endpoints were retired (inert, JWT required).
- Still required: public/mobile route and device acceptance testing, privacy and retention review, App Store metadata/submission. Do not enable new customer generation or paid features prematurely.

## Components and security
1. `deletion-queue-review.sql`, then `deletion-jobs-review.sql`, then `deletion-worker-control.sql`. These are staged SQL files; do not reapply if present. The credential is created server-side inside Supabase Vault. Only its SHA-256 digest is stored in the service-role-only control table. No manual Edge secret or cleartext token is required.
2. The server-only worker requires a dedicated 256-bit secret header, checks its hash with a constant-time comparison and fails closed if the DB control row is absent or disabled. An explicit false Edge environment flag can also stop it. Browser and mobile clients never receive any worker credential.
3. The worker handles only verified deletion requests, protects active work and billing holds, checks storage ownership and uses supported Storage/Auth APIs. It verifies tracked personal data removal before sending a notification. Retry behavior is durable; API acceptance is not a guarantee of actual delivery.

## Activation — after app and policy acceptance
Confirm the live backend is using the authenticated request endpoint and generation guard, and no old worker can create images untracked. Ensure the mobile Account screen can request deletion, displays processing days and blocks new generations after requesting deletion. Confirm financial/retention holds and support inbox are actively monitored. Leave public generation disabled until the separate release gate is accepted.

The cron extensions are installed in production. With an empty queue and a reviewed activation window, enable the worker control, invoke it with the dedicated secret fetched dynamically from Vault, and verify it reports idle. Then schedule:
```sql
select cron.schedule(
 'mia-account-deletion-every-15m',
 '*/15 * * * *',
 $cron$
 select net.http_post(
   url := 'https://tmyuhplzbjxpwkatxrpp.supabase.co/functions/v1/mia-account-deletion',
   headers := jsonb_build_object('Content-Type','application/json',
     'x-mia-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='mia_deletion_cron_secret')),
   body := '{}'::jsonb, timeout_milliseconds := 120000
 ) where exists(select 1 from vault.decrypted_secrets where name='mia_deletion_cron_secret');
 $cron$
);
```
Verify the observed scheduled response and idle queue. Emergency stop: `update public.mia_deletion_worker_control set enabled=false where singleton;` and unschedule the named job. Leave all outstanding jobs and active guards intact. Never delete pending records to force progress.

Monitor pending count, oldest request age, last successful run and error category daily. Alert operator on billing holds, missed runs, or requests older than 24 hours. Don't expose user IDs or emails in alerts. Retain completion evidence only for a defined period. Do not promise instant deletion, zero retention, or a delivery guarantee.

## Remaining controlled work
- Exercise actual backend endpoints with synthetic stage identities (including old-token rejection and no paid image calls), and complete the device UI flow.
- Update accurate privacy policy and App Store privacy disclosures, ensure support can handle exceptions. Payments remain disabled.
- Keep the production worker and public flags off until the acceptance criteria are met.

## December 21 controlled real-address delivery probe
- Owner authorized a single test message to their own controlled mailbox. A time-limited, fixed-recipient Edge Function authenticated with the existing Vault credential checked that the production deletion-worker switch remained disabled, then sent a clearly labeled test through the production Resend sender. The provider returned HTTP 200 and the owner confirmed receipt on December 21. This verifies delivery through the configured sender. The production deletion workflow remains disabled. No customer account, deletion job, stored photo or credit was changed. Immediately restored the probe to its prior inert HTTP 410 handler with JWT verification enabled.
- Do not equate API acceptance with email delivery. Do not enable production deletion, public generation, or a cron schedule until the remaining route/device and policy gates pass.
