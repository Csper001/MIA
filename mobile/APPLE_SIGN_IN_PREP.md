# Native Apple sign-in preparation (not release-ready)
The branch has the native Apple button, SDK dependencies and nonce/state verification. The button is hard-disabled until all release gates below pass; do not change RELEASE_READY just to test without a configured backend.

1. Enable Sign in with Apple for com.miahomeai.mobile in Apple Developer Identifiers and regenerate the signed provisioning profile if required.
2. Enable Apple in the isolated payment-test Supabase project; set the native bundle ID under Client IDs, leaving nonce verification enabled. Enable production only after end-to-end testing.
3. Implement POST /api/apple/auth/complete. Validate the isolated Supabase bearer session, Apple identity, audience, signature, nonce and subject binding; exchange the single-use authorization code with Apple using a dedicated Sign in with Apple credential held server-side. Store revocable refresh tokens encrypted, not in logs or client metadata. Persist server-side terms acceptance and prevent an Apple identity from accessing credits, photos or other API routes until the verified enrollment is complete. Do not grant additional new-user credits for linked identities. Verify account linking and private-relay behavior.
4. Integrate Apple token revocation with existing account deletion processing; handle revoked credentials, fault recovery and Apple notification handling; preserve the existing deletion function for email users.
5. Run native TestFlight tests (new account, returning account, hide email, cancellation, linked email, expired/invalid credentials, deletion and revocation). Only then enable feature, build and verify production. Native entitlement requires new binary, not an OTA update.

Separate: configure email confirmation and recovery redirect allowlists for the test and production Supabase projects; confirm branded mail sender before rollout.
