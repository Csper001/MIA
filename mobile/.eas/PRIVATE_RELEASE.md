# Private iOS release

Expo Workflows uses the existing GitHub connection, private build profile and Apple submission credentials. Project GitHub base directory must be `mobile` in Expo settings. The only automatic trigger is a change to `mobile/.eas/release-request.json` on `mobile/app-store-prep`.

Before each release, check the highest uploaded iOS build number in App Store Connect (or the most recent reserved/queued build number); set `mobile/app.json` iOS buildNumber to that number, then update the release request with the app version, the next build number and a unique timestamp. Run `npm test` in mobile. Commit the request last, or in the same commit as the updated version. Do not re-run a request after its binary has already been uploaded; resolve distribution on the uploaded build instead.

The workflow validates the release, builds from creative-testflight, and uploads to the existing internal Mia manual beta group. No external beta group, public App Store review, public accounts or public account deletion flags are enabled by this workflow. Apple may still require export compliance before distribution. Verify the workflow run and actual uploaded build number in Expo and TestFlight before announcing availability.

Normal code changes do not launch this workflow. No Expo token is stored in the repository. The connected GitHub robot and existing Expo credentials must have permission to build and distribute.
