# Mia automatic deletion service (staged)
 
This is a server-only deletion worker for the initial **free-credit-only** mobile release. It is not activated. The approved user experience is an authenticated in-app request, immediate denial of new generations, deletion of account-associated data and a completion email. Normal requests should run automatically; a stuck job or billing/retention hold requires administrator intervention.

## Components
- Existing `release-prep/deletion-queue-review.sql` (verified request and active work guard).
- `release-prep/deletion-jobs-review.sql` (private leased jobs, durable progress, storage preflight and notification state). Apply both in this order in a test environment first. No scheduled worker, public registration, payment or deletion flags are changed by these files.
- `supabase/functions/mia-account-deletion/index.ts` and `worker.mjs` (Edge Function, default disabled, POST only with a dedicated high-entropy header secret). Test with `node --test supabase/functions/mia-account-deletion/worker.test.mjs`.
- Supabase Cron (every 15 minutes, only once live), calling the Edge Function with secret from Vault. No new paid server required; confirm free-tier quotas before enabling.

## Required setup and acceptance
1. Configure `RESEND_API_KEY` in **Edge Functions > Secrets** with a new sending-only Resend key scoped to the verified Mia domain. Existing Supabase Auth SMTP remains separate. Confirm the sender `noreply@miahomeai.com` delivers to a controlled test mailbox and replies go to `support@miahomeai.com`. Never put API keys in code or chat.
2. Generate a high-entropy random 32-byte-or-longer secret; set it as the Edge secret `MIA_DELETION_CRON_SECRET` and the same value in Supabase Vault as `mia_deletion_cron_secret`. Keep `MIA_DELETION_WORKER_ENABLED` unset or false until ready. The Edge Function intentionally uses its own constant-time shared-secret gate instead of built-in legacy JWT verification. No client should get this secret.
3. Test with isolated synthetic accounts A and B. Verify an A request blocks every generation path; active/reserved activity delays removal, and B is unaffected. Create actual synthetic Storage files (including an unrecorded orphan), test worker on A and verify only A's files and Auth identity are removed via supported API. Test the old A login token against all protected routes, verify refresh cannot sign in, and verify B identity/data remain. Exercise storage, Auth and mail failures and retries. Confirm actual delivery of completion email. No real customer's data or paid image call should be used. A database rollback test and simulated worker test do **not** replace this test.
4. Confirm all account-linked tables, provider retention, backups and notification behavior; paid balance or Stripe-purchase records automatically trigger a hold. Apple purchase-record retention will need a separate review before payments. Update privacy policy to reflect actual processing and retention. No external claim of immediate deletion or zero retention.
5. Install reviewed schema on production, verify server-only execution/RLS via advisors, deploy new code for all generation routes, confirm no old workers are writing, enable and verify the deletion request flag before enabling public mobile generation; only enable the actual worker and schedule after the isolated end-to-end test and privacy review. Proposed maximum processing time is seven days; confirm monitoring can catch failures before that deadline. Public customer generation currently remains gated.
6. Verify one scheduled run is successful, and the next run reports idle if the queue is empty. Monitor aggregate pending jobs, oldest queue age, last error category, last successful run; notify the operator of any billing hold, missed runs, or requests outstanding over 24 hours. Do not expose UUIDs or email addresses in alerts. Remove completed job evidence on a defined retention schedule (the worker scrubs user ID and email after the mail API accepts the message; delivery/bounce monitoring still needs verification).

## Cron activation only after approval and acceptance
Enable pg_cron and pg_net using the Supabase dashboard. Store the dedicated worker secret in Vault. Run the following in the private SQL editor only after confirming the function is deployed and enabled. The URL is not secret; no credential is written into SQL history. The shared secret is retrieved dynamically. The Edge Function has an additional flag and a separately configured Resend key. Do not set public customer flags simply because the cron exists.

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

Emergency stop: unset `MIA_DELETION_WORKER_ENABLED` immediately and unschedule the cron job. Leave pending requests and active guard rows intact. Do not clear or discard jobs to force deletion. Work is bounded; no request body can choose a target account. The only deletion targets are verified request rows, with per-job leases and ownership validation. An ambiguous Auth deletion is recovered only from a persisted ready state and a confirmed missing Auth identity plus empty data. Resend's idempotency key reduces duplicate messages on retries; beyond its 24-hour deduplication window a rare duplicate completion email remains possible. A successful API acceptance is not proof an inbox received the email.

## Tests performed for this draft
- 15 Node mock tests, including other-account isolation, active and billing holds, invalid request/identity, storage/identity failures and durable notification retry.
- Synthetic database transaction tests with both schemas temporarily created inside a rollback scope: no unrequested queue claims, concurrent claims rejected, pending A blocked while B allowed, active and reserved holds, paid-balance hold, invalid lease rejection, early-mail rejection, cascade on synthetic user only, identity/recipient scrubbing. All fixture rows and schema rolled back.
- Actual API Storage, Auth session behavior, Edge deployment/runtime and Resend email delivery remain to be proven in isolation.
