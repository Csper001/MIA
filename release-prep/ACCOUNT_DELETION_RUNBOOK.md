# Account deletion operator workflow — staged, not active

Apple permits manual completion of deletion requests initiated in the app if the customer knows the actual timeframe and receives confirmation when completed. See https://developer.apple.com/support/offering-account-deletion-in-your-app/. This workflow is deliberately manual for the initial small launch. Do not enable deletion or public registration until an isolated end-to-end test and operator sign-off are complete.

## Before enabling
- Assign an operator and backup who will check the queue daily. Confirm a reliable support/completion email channel. The displayed maximum processing days must be achievable, not merely a configured value.
- Confirm the application and database migration are deployed together in a test environment. Drain all earlier-generation workers and prevent any old deployment or direct client from starting new writes; the active request guard only covers the new server code.
- Keep checkout and payment webhooks disabled until there is a reviewed purchase-record retention/refund procedure. Review all user-linked tables, storage buckets, logs, backups, subprocessors and privacy obligations. Verify session revocation and rejected access after deletion.
- Do not use live customer data for tests. Do not generate paid AI images just to test deletion; use a fixture with synthetic files.

## For each verified request (operator only)
1. Open the private deletion queue. Run deletion-operator-preflight.sql inside the restricted SQL editor. Select only the UUID tied to the recorded request, not a name or a guessed email.
2. If active_makeovers or reserved_credits is nonzero, stop. Allow requests to finish and reconcile. Never clear stale active rows solely because time elapsed. Confirm old workers cannot still write. Do not promise deletion until the blockers are resolved.
3. If purchase records or paid credits exist, stop and use the approved billing/retention procedure. The current foreign keys cascade when an auth identity is deleted; never delete required transaction records by accident.
4. Confirm the identity and notification address in Authentication > Users; keep them private. Confirm that no other auth/storage account depends on it. Revoke sessions using a supported Supabase admin/auth workflow and prevent new sign-in during processing. Do not claim that deleting an auth identity alone invalidates every JWT.
5. Use the Storage dashboard or supported Storage API to remove only objects under the exact UUID folder in mia-makeovers, including unrecorded orphan images. Verify there are no remaining objects for that user or unexpected storage locations. Do not delete storage metadata using SQL; it can leave actual files behind.
6. Delete the verified account from Authentication > Users using the supported admin operation only after storage, in-flight work and retention checks succeed. Check cascade behavior on the test database beforehand. If any step fails, leave the pending request in place and retry safely. Do not mark as complete after partial success.
7. Verify the identity, application-owned personal data, queue row and stored images are gone, and old credentials cannot access data or create requests. Send the customer confirmation via the previously verified channel. Record only minimal non-identifying operational evidence as allowed by the retention policy.
8. Never perform these actions on a real account without a matching verified deletion request. Never log secrets or copy account data into chat.

## Acceptance test
Use two synthetic users A and B. Make a deletion request for A while A has active work, verify new A requests are rejected across both beta and customer routes, verify B is unaffected, finish or reconcile A's work, perform the above operator sequence, check A cannot access any API with an old session, and verify B's rows/files are unchanged. Test partial failure and retry. Test the customer's receipt and completion notification. The operator workflow is not approved for production until this passes.

## Remaining implementation
The app can stage an authenticated deletion request and the server can block generation. Actual removal is an operator process, not an automatic job. No deletion worker or completion-notification service has been installed. Keep feature flags OFF until the operator process is verified. Avoid activating a second paid Supabase project just for testing without owner approval.
