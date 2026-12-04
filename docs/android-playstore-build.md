# Android Play Store Build

The Android app wrapper is generated with Capacitor.

## App Identity

- App name: `Zenith Fitness`
- Package name: `com.zenithfitness.app`
- Default live URL: `https://zenith-fitness-theta.vercel.app`

Before release, update `CAPACITOR_SERVER_URL` or `capacitor.config.ts` if your production URL is different.

## Build From Android Studio

1. Install Android Studio.
2. Open the `android/` folder.
3. Let Android Studio download Gradle and SDK dependencies.
4. Confirm the app runs on a device from Android Studio.
5. Create an upload key:
   - Android Studio > Build > Generate Signed Bundle / APK
   - Choose `Android App Bundle`
   - Create a new key store and save it somewhere private.
6. Build the signed release bundle.
7. Upload the generated `.aab` file to Play Console internal testing.

## Command Line Build

The widget release is version `1.0.16` (code `16`). It adds a resizable home-screen widget: square widgets switch between Streak and Steps, and wide widgets show both. Widget data refreshes when the member opens Zenith; daily steps reset on the India business date and expired streaks do not remain visible indefinitely.

This release removes the Android step foreground service and ongoing notification. Sensor collection runs while Zenith is in the foreground; background collection is no longer guaranteed. Reopening the app refreshes the available readings. Admin pushes and scheduled membership reminders still use the separate Zenith Updates channel. Website deployments cannot update native widget/tracking code on an older installed wrapper.

After Gradle dependencies are available locally:

```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
cd android
.\gradlew.bat assembleDebug
.\gradlew.bat bundleRelease
```

Unsigned release output, when command-line build succeeds:

```text
android/app/build/outputs/bundle/release/app-release.aab
```

For Play Store upload, use Android Studio or Gradle signing config to create a signed `.aab`.

## Permissions

The Android manifest includes:

- `INTERNET` for loading the Vercel app and API.
- `CAMERA` for staff QR scanning.
- `ACTIVITY_RECOGNITION` for foreground step counting. This release does not request health foreground-service or boot-recovery permissions.

## Notifications Later

When Firebase is ready, place Android `google-services.json` at:

```text
android/app/google-services.json
```

Then sync/build again.
