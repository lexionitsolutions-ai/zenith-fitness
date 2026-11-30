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

For iOS push through Firebase Cloud Messaging:

1. Add an iOS app in Firebase with bundle ID `com.zenithfitness.app`.
2. Download `GoogleService-Info.plist`.
3. Add it to the iOS app target in Xcode.
4. In Apple Developer, create an APNs Auth Key.
5. Upload the APNs key to Firebase Cloud Messaging settings.
6. In Xcode, enable Push Notifications and Background Modes.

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
