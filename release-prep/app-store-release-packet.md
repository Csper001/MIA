# Mia Home AI — App Store release packet (staged, December 21, 2026)

## Store listing
- App name: Mia Home AI
- Subtitle: AI Photo & Home Makeovers
- Primary category recommendation: Photo & Video; secondary Lifestyle (verify availability/fit in App Store Connect).
- Brand: Mia — My Imagination Assistant.
- Tagline: Imagine it. Make it yours.
- Icon: `mobile/assets/app-icon.png`, original saved social profile avatar of Mia, resized to opaque RGB 1024 × 1024 without redrawing the face. Expo config points to this asset. Native rebuild required.
- Support URL: https://miahomeai.com/legal#support
- Privacy URL: https://miahomeai.com/legal#privacy (replace outdated live text before submission).
- Keywords draft: photo editor,room design,interior,makeover,hairstyle,outfit,landscape,creative,AI
- Description: use `app-store-creative-listing-draft.md` after the advertised modes and account flows are enabled and tested.
- Review notes: explain the three scopes, free welcome credits, AI-sharing permission and in-app account deletion. Provide a functioning reviewer account and instructions through App Store Connect, not this repository. Confirm reviewer can generate without purchasing. Never add credentials to screenshots or Git.

## Screenshots
Use actual app UI, original or permissioned photos and genuinely generated results; do not imply future features are available. Suggested order:
1. Design screen with Home, Personal, Creative modes: “Imagine it. Make it yours.”
2. Home before/after: “Reimagine your space.”
3. Personal style before/after: “Explore a new look.”
4. Creative before/after: “Transform your photos.”
5. Gallery/refinement: “Keep creating.”
Capture the required iPhone sizes; version 1.0 is now configured for iPhone-first (`supportsTablet: false`); do not advertise a dedicated iPad layout. Do not use title-art-only images in place of screenshots. Apple's current requirements: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications and https://developer.apple.com/help/app-review/guideline-reference/2-3-3-screenshots/

## Legal and privacy — launch draft, not a published policy
The existing live website policy still refers to a website/home-design beta, one free credit and a conditional web $5 credit package. Replace it with accurate website/mobile distinctions. Use the staged backend `release-prep/mobile-privacy-terms-draft.md` as a starting point. Include:
- Mobile and website processing of email/authentication, credit and usage records, uploaded photos and instructions sent to OpenAI, generated private gallery images in Supabase, and hosting/security/support records. Specify processor roles, retention and withdrawal/deletion process accurately. Confirm actual provider retention before promising any period.
- Signup version `2026-12-21-launch-v1`: an affirmative Terms of Service agreement and acknowledgment of the privacy notice; link both from signup and Account. Publish and lock the matching text before public signup. The app records the user's declaration/version/device timestamp in user-editable Auth metadata, NOT a tamper-proof server audit. Do not use that metadata for authorization. Existing device/account-scoped AI-sharing consent remains separate and revocable; grant explicitly before sending personal photos or instructions, not merely by agreeing to the terms. Re-consent if the provider or material disclosure changes.
- Photo rights: use photos only with permission, including rights to upload, edit and share another person's likeness. Prohibit harassment, impersonation/fraud, non-consensual intimate imagery, abuse/exploitation, deceptive or otherwise harmful output. Provide a monitored reporting/support channel and an age-appropriate safety review before release. AI renderings are illustrative, not medical, cosmetic treatment, engineering or construction advice or proof of real events.
- Mobile launch is free-only; three welcome credits for eligible verified new accounts, one credit per successfully delivered edit; no subscription or in-app paid credit offer. Distinguish website billing from mobile. Do not promote web checkout from iOS for app-digital goods. A future Apple IAP credit pack requires validated cost, transaction verification, refunds, commission and non-expiring credit handling.
- Account deletion: initiate directly from Account. Publish the actual tested completion window, what is removed, permitted financial/legal retention and confirmation method only after the worker and customer-facing route are ready. Update website policy, App Store privacy labels, age rating and reviewer notes before submitting. Obtain qualified legal review as appropriate.

References: https://developer.apple.com/app-store/review/guidelines/ ; https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/ ; https://developer.apple.com/app-store/app-privacy-details/ .

## Release gates and verified progress
- 0.1.1 Build 4 successfully installed and owner tested December 21. Do not resubmit. The new icon needs the next native build.
- Render MIA service: verified live deployment of creative backend merge 003dc77a10f2c61f756d5e714f78677d6c829e99; earlier draft PR #12 is merged, not pending.
- Production Supabase credit-account default is 3; deletion queue, guard, worker tables and Edge Function exist. PR #11 reports 31 isolated live acceptance assertions and 15 mock worker tests passed, synthetic Resend acceptance only. Production deletion-worker control is disabled; no matching cron schedule observed. Do not activate without the remaining controlled inbox delivery, route/device acceptance, retention review, and documented activation/rollback checks.
- Confirm actual public-safe production generation limits, remaining free-credit cap, auth/signup verification, abuse/reporting and app privacy controls. Private beta and public-release flags are separate; do not enable public generation or enable billing by changing a build profile alone.
- Confirm actual Apple review account access, app metadata, screenshots, pricing (free), privacy labels and export-compliance answers. Review actual app/SDK encryption before setting a permanent build declaration.
- Before public release, fully test new-account verification, 3 credits, successive successful and failed edits, scope consent grant/decline/withdrawal, gallery, deletion request/status, revoked old tokens, completion email and spend ceiling. Verify no other account is impacted. Use synthetic fixtures rather than real customer records or additional paid generations unless separately approved.
- Keep existing public feature/payment switches unchanged until all release gates pass. No public submission or publication authorized by this packet alone.

## December 22 — verified App Store draft sync
The Marketing API integration saved and read back the version 1.0 en-US description, keywords, promotional text, marketing URL, support URL, subtitle and privacy policy URL (GitHub Actions run 51090792549). The draft remains in Prepare for Submission. No build is attached, no screenshot sets were returned, and recent uploaded build numbers are 5, 4, 3, 2, 1. The privacy URL being saved does not establish the live policy's accuracy. No Apple review request, public release, billing or customer feature switch was changed. Next: confirm production readiness and platform scope (iPhone/iPad), prepare verified actual-app screenshots, and build/test eligible version 1.0 with the approved icon before selecting it for review.

## December 22 — free-only release progress
- Release branch `release/ios-1.0`: version 1.0, iPhone-first, public build no longer displays the private BETA badge. Local unit suite passed 23/23 with the release source and existing local icon. Full CI and signed-device validation still required.
- Apple listing version 1.0 metadata was read back via the store workflow; no attached binary or screenshot sets were verified. Collect real screenshots from the final production-style UI, then attach the tested binary.
- Owner confirmed the deletion notification test email arrived. Isolated lifecycle tests are not equivalent to an activated production worker or public device test.
- Connecticut registration is pending account verification. Stripe web checkout remains disabled; no taxes, charges, payment links, or mobile paid offers are enabled. Continue free-only preparation without waiting for Stripe.
