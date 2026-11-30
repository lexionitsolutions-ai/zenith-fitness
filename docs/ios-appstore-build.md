# iOS App Store Build

Zenith Fitness uses Capacitor for the native iOS wrapper.

## App Identity

- App name: `Zenith Fitness`
- Bundle ID: `com.zenithfitness.app`
- Production URL: `https://zenith-fitness-theta.vercel.app`

Use the same bundle ID in Apple Developer and App Store Connect.

## One-Time Apple Setup

1. Enroll in the Apple Developer Program.
2. In Apple Developer, create an App ID / Bundle ID:
   - `com.zenithfitness.app`
3. Enable capabilities needed by the app:
   - Push Notifications
   - Associated Domains, only if universal links are added later
4. In App Store Connect, create a new iOS app record:
   - Name: `Zenith Fitness`
   - Bundle ID: `com.zenithfitness.app`
   - SKU: `zenith-fitness-ios`

## Firebase / Push Notifications

The iPhone target includes pinned FirebaseCore/FirebaseMessaging SDKs. `AppDelegate` maps the Apple APNs token into Firebase Messaging and the `ZenithMessaging` bridge returns an actual FCM token. The web registration code does not save APNs tokens as FCM. Token refreshes update the existing device endpoint, and the existing notification sender includes Apple alert priority and default sound alongside Android settings.

The native target has Push Notifications entitlements and `remote-notification` background mode. Firebase delegate swizzling is disabled because APNs mapping is explicit. Missing Firebase client configuration leaves notification registration unavailable without blocking login or step counting.

For iOS push through Firebase Cloud Messaging:

1. Add an iOS app in Firebase with bundle ID `com.zenithfitness.app`.
2. Download `GoogleService-Info.plist`.
3. Add it to the iOS app target in Xcode.
4. In Apple Developer, create an APNs Auth Key.
5. Upload the APNs key to Firebase Cloud Messaging settings.
6. In Xcode, enable Push Notifications and Background Modes.

The capability and entitlements are already in the checked-in target; the signing profile must include production Push Notifications for TestFlight. `scripts/prepare-ios-firebase.cjs` validates and attaches an optional `ios/App/App/GoogleService-Info.plist` to the build. The file is ignored by Git. A valid local Firebase maintenance credential can use `node scripts/firebase-ios-config.cjs --download` to download an existing matching iOS app's configuration, or `--create` to register that bundle first. The local environment currently does not contain a usable PEM maintenance key, so use Firebase Console to obtain the iOS plist rather than replacing any production server settings.

## Build Without Owning a Mac

The **iPhone native build** GitHub Actions workflow runs on a hosted Mac with Xcode 26. It is manual-only and defaults to **check**: it compiles native date/history checks, the complete simulator app, and an unsigned device app. The downloadable unsigned artifact is a compiler check and cannot be installed on an iPhone.

For the installable TestFlight build, first add the following in the repository's **Settings → Secrets and variables → Actions**. Keep private signing material out of chat and Git:

| Name | Type | Value |
| --- | --- | --- |
| `APPLE_TEAM_ID` | Variable | Apple Developer team ID |
| `FIREBASE_IOS_CONFIG_BASE64` | Secret | Base64 contents of the iOS `GoogleService-Info.plist` |
| `IOS_DISTRIBUTION_P12_BASE64` | Secret | Base64 Apple Distribution certificate export including its private key |
| `IOS_DISTRIBUTION_P12_PASSWORD` | Secret | Password for that certificate export |
| `IOS_APPSTORE_PROFILE_BASE64` | Secret | Base64 App Store provisioning profile for `com.zenithfitness.app`, with Push Notifications |
| `APP_STORE_CONNECT_KEY_ID` | Secret | App Store Connect team API key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | Secret | API key issuer ID |
| `APP_STORE_CONNECT_PRIVATE_KEY` | Secret | Contents of that API key's `.p8` file |

Register the bundle and an app record in App Store Connect. Separately upload the APNs authentication `.p8` key, key ID and team ID to the Firebase project's Cloud Messaging → Apple app configuration. This APNs key is distinct from the App Store Connect API key used for uploading builds.

Then run **Actions → iPhone native build → Run workflow → distribution: testflight**. The workflow validates the supplied profile against the bundle/team and production push entitlement, signs in a temporary keychain, uploads the IPA to App Store Connect, and removes temporary signing files. It does not upload signing files as artifacts. Select the processed build in TestFlight to install it on a phone. The check build does not require these secrets. No native installers or TestFlight builds have been published just by pushing website code.

## iPhone Step Counter

The native `ios/` project is checked in and includes `ZenithStepsPlugin`, registered by `ZenithBridgeViewController`. Both `SceneDelegate` and the storyboard use this controller. The Xcode App target includes all Swift step sources and `PrivacyInfo.xcprivacy`.

The plugin uses `CMPedometer` for iPhone steps and the same authenticated step API as Android. It provides all-day India business-date totals after the member enables tracking, recovery of up to seven days of missed updates, and background refresh when iOS grants it. Counting history begins when that member enables tracking on this installation. The five-point activity cap and Sunday/vacation rules remain server-controlled.

`Info.plist` includes Motion & Fitness and add-only Photos usage descriptions, the `fetch` background mode, and `com.zenithfitness.app.steps.refresh` as a permitted background task. `AppDelegate` registers that task during launch. Foreground/background scene events resume or pause live delivery and recover missed totals. iOS may defer background execution; the app catches up when reopened. HealthKit and location permission are not required. Apple Watch/Health data aggregation is outside this implementation.

Achievement PNGs can be saved to Photos or passed to the native iOS share sheet. The member chooses Instagram where available, or saves and uploads the image manually.

## Prepare and Verify iOS Project

Use macOS with Xcode 26+ (Capacitor 8) and Node/npm installed. This Windows workspace cannot compile or sign Apple frameworks. Keep the native customizations in the existing `ios/` directory:

```bash
npm ci
npx cap sync ios
node scripts/verify-ios-steps.cjs --build
npx cap open ios
```

The build verification runs Swift date/history regression assertions and compiles an unsigned iOS Simulator app, with output in `output/ios-steps-qa/`. It does not publish or upload a build. Run it on a Mac before shipping; the static Windows checks do not substitute for Swift compilation. Swift package paths are relative and use `/`; `cap sync ios` on macOS regenerates the Capacitor-managed dependency package.

Do not rerun `cap add ios` over this project; regenerating from a template would remove the custom bridge, permissions, background refresh and source references. `cap sync ios` updates dependencies and hosted web configuration while retaining native source files.

Before release, test on a real iPhone: enable and deny Motion & Fitness, walk with the screen locked, reopen after suspension/force-quit, cross midnight IST while travelling, retry offline totals, disable Background App Refresh/enable Low Power Mode, sign out and switch members, save an image with Photos permission granted/denied, and share to the installed Instagram app. Confirm that 8,000 steps then a gym scan produces 1 + 4 points, and that scanning first never adds step points above five. No new database migration is needed for iPhone support.

## Build From Xcode

1. Open the iOS project in Xcode.
2. Select the app target.
3. Set Team to the Apple Developer team.
4. Confirm Bundle Identifier is `com.zenithfitness.app`.
5. Set version/build number.
   - Replace template app icon/splash assets with the approved Zenith release assets.
   - Review App Store privacy disclosures for account-linked fitness data and the rest of the app. The native step privacy manifest declares fitness/User ID use for app functionality and the app's UserDefaults access reason.
6. Choose `Any iOS Device`.
7. Use Product > Archive.
8. In Organizer, validate the archive.
9. Distribute App > App Store Connect > Upload.

## App Store Connect Listing

Prepare:

- App name, subtitle, description, keywords.
- App icon.
- iPhone screenshots.
- Support URL.
- Privacy Policy URL.
- App privacy questionnaire.
- Age rating.
- Review notes and demo member/admin login if required.

After the build appears in App Store Connect, attach it to the app version and submit for App Review.
