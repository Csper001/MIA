# TestFlight OTA beta

This branch prepares the existing Expo project for a private `testflight` update channel. It does not enable AI generation or payments.

From the mobile directory, run `npx expo install expo-updates` to install the SDK-compatible dependency and update the lockfile. Run `npx expo install --check`, `npm test`, and `npx expo export --platform ios` before building. Commit the dependency and lockfile changes on this branch.

Check free Expo build allowance before running `npx eas-cli build --platform ios --profile testflight --non-interactive`. Submit the successful build by its exact build ID using `npx eas-cli submit --platform ios --id BUILD_ID --profile testflight`. Install version 0.1.1 build 2 in TestFlight.

For future compatible updates, verify preview environment variables match the build (including EXPO_PUBLIC_MOBILE_AUTH_ENABLED=true); never put server credentials in EXPO_PUBLIC variables. Check free update allowance and use `EXPO_PUBLIC_MOBILE_AUTH_ENABLED=true npx eas-cli update --channel testflight --platform ios --environment preview --message "Beta update"`. Verify the runtime fingerprint matches the installed build before publishing. Native changes require a new build. Do not publish updates automatically on push. No paid plan or public release is authorized by this procedure.
