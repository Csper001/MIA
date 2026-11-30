# Mia Home AI mobile prototype

Separate Expo iOS-first prototype. No backend requests, API secrets, payments, deployment or paid generation. Photos and drafts are session-only. The gallery contains design briefs, not generated images.

## Local testing
Install Node.js compatible with Expo SDK 54, then run:
```sh
cd mobile
npm install
npx expo install --fix
npx expo start
```
Use a compatible Expo Go version or local iOS simulator. Dependency installation and device testing have not been performed by the author. SDK 54 is an initial pinned baseline; update to the supported Expo version if required.

## Next integration
Compare the deployed Render commit with main and identify the actual authenticated API contract. Main exposes multipart POST /api/makeover (photo, request, budget), returning image data, but uses private beta Basic auth. Do not embed credentials or call this endpoint from the prototype. Reuse existing Supabase user auth only after verifying token validation, quotas, rate limits and privacy controls on the server. Add before/after display and persistent authorized gallery after that. Real generation incurs usage charges and requires approval. App Store distribution, payment integration and production changes require separate approval.

## Browser preview
Run `npm install` then `npm run build:web` in mobile/. Serve the dist directory over HTTPS. Browser account screen is intentionally disabled; no photo uploads or payments. Native preview profile enables existing-account sign-in only; iOS device signing and Expo project linkage must be configured separately. No live AI generation. Dependencies and native gallery have not been device-tested.
