# Daily steps and vacation activity

Implemented for Android and iPhone in the repository. The daily-steps migration is installed in the configured `zenith_app` database schema and verified using the restricted app database role. Updated native packages have not been published. iOS configuration and shared-code checks can run on Windows; native iOS compilation, signing and device acceptance require macOS/Xcode.

## Member experience

The dashboard counts steps every day on Android phones with a hardware step counter. Members enable Physical activity permission once. A health foreground service keeps the sensor registered with a step-counter notification while the app is in the background. Reopening the dashboard resumes the service after permission has already been granted. A boot receiver attempts to resume enabled tracking after restart.

On iPhone, the `ZenithSteps` Capacitor plugin uses Apple's Core Motion `CMPedometer`. Members enable Motion & Fitness using the counter's button. Live updates refresh while the app is active. On reopening, the plugin queries up to seven India-day ranges since that account enabled tracking to recover steps recorded while Zenith was suspended. An iOS background app-refresh task also attempts recovery and reward sync when the system grants execution time. iOS controls scheduling; a suspended or force-quit app cannot guarantee immediate threshold credit. The dashboard explains this timing. This implementation reads the iPhone pedometer, not Apple Watch or third-party Health data.

The vacation switch opens a required destination field. Starting vacation also evaluates steps already synced that day. Vacation periods remain in history when the switch is turned off, so an offline sync can still evaluate a vacation day. A day that overlapped a vacation remains eligible for that day; turning off vacation ends eligibility for subsequent weekdays. No vacation duration or frequency limit has been added.

Steps earn rewards on Sundays or dates overlapping a recorded vacation, using Asia/Kolkata days even when travelling. Active membership and attendance access are required to earn rewards, matching scans. Regular weekdays still count and display steps.

| Daily steps | Step entitlement |
| --- | --- |
| Below 8,000 | 0 |
| 8,000 | 1 |
| 10,000 | 2 |
| 12,000 | 3 |
| 14,000 | 4 |
| 15,555 or more | 5 |

Attendance and step rewards share five activity points per member per day. Steps earn only the difference when a threshold increases. An 8,000-step achievement followed by a scan gives 1 + 4 points; a scan followed by steps gives 5 + 0. A scan after five step points records attendance at zero points. Photo attendance follows the same allowance. Existing BMI, target and other explicit bonus awards remain separate from this daily activity allowance.

An eligible 8,000-step day joins the existing streak calculation and leaderboard, including the existing 42-hour grace period and admin reset markers. Step reward points count in monthly achievements; the displayed visit count still counts gym attendance only. Older synced days are timestamped no later than their day's end so they cannot create a new expiry window days later.

After a qualifying achievement, members can preview a 1080 × 1920 Zenith seal, add a background photo, save the image, and open the Android share chooser. The seal includes steps, name, date, daily activity points, and either Sunday or the vacation destination. Instagram availability and offered share targets depend on the installed Instagram version. Saving and manually uploading to Stories is also supported. Background photos are processed locally, not uploaded as evidence.

## Tracking and sync behavior

- Steps are sensor totals; there is no manual entry interface. The server accepts authenticated client readings and does not currently attest the device or sensor. Play Integrity or another attestation design would be a separate integration if rewards require tamper resistance.
- Local readings survive process restart and retain seven India days for offline retry. The service attempts changed-total syncs every 30 seconds and reevaluates an unchanged current day at most every five minutes. Internet and a valid member session are required for automatic credit.
- Duplicate or lower totals never reduce progress. Different-phone totals use the maximum rather than summing overlapping steps.
- The first sensor sample establishes a baseline. Reboot or an unobserved gap spanning midnight establishes a new baseline rather than crediting an unknowable cross-day delta. These cases can undercount; there is no pre-install or health-history backfill.
- Force-stop, permission revocation, missing hardware, OS service termination and manufacturer battery restrictions can interrupt tracking. The implementation cannot promise uninterrupted counting under those conditions.
- Logging out through app controls stops tracking and clears the local device totals and binding. Syncs carry the expected member ID and cannot credit a different signed-in account. Server history remains available.
- On iPhone, the background uploader stores an account- and server-bound copy of the existing HttpOnly login cookie in the device Keychain, accessible after first unlock and excluded from migration to another device. The cookie is never sent to JavaScript. Logout clears it; authentication failures stop credential reuse until the foreground session is refreshed. Native uploads refuse redirects. Core Motion permission is requested only from the enable button, and photo-library add-only permission only when saving an achievement.
- Both native platforms implement the same bridge methods, so the existing vacation toggle, thresholds, five-point allowance and sharing UI use the same backend. Browsers and older installed wrappers can show synced totals but cannot access native counting. The iPhone share sheet and Photos save use the same generated achievement PNG.

## Release order

1. Back up and apply `prisma/migrations/20261130010000_daily_steps/migration.sql` through the normal migration process, against the app schema. This adds `STEP_ACTIVITY`, step days, vacation periods and a reward lookup index. Deploy the migration before code that queries the new enum value. Grant handling follows existing migrations for the restricted app runtime role.
2. Deploy the Next.js app and regenerate Prisma Client as part of its normal build.
3. Increment the Android release version, synchronize the configured Capacitor server URL, and build/sign the updated package. The wrapper must include `ZenithStepsPlugin`, its service and permissions; old installed wrappers cannot start tracking from a website deployment alone.
4. Build and sign the checked-in iOS project on macOS/Xcode following `docs/ios-appstore-build.md`. Do not replace the customized native project with a new template. Its Core Motion integration does not need HealthKit entitlements. The iPhone integration uses the already-installed database migration; it adds no new database schema changes.
5. Run device acceptance checks before distribution: grant/deny permission, locked-screen walking, background threshold credit, midnight rollover, reboot, offline retry, expired session, member switch/logout, absent hardware, gallery/Photos save and Instagram share. On Android, check at least one device with aggressive battery management and the health foreground-service declaration. On iPhone, also check Background App Refresh disabled, Low Power Mode, force-quit then reopen, denied Motion & Fitness, and seven-day catch-up. Use a real phone; simulator motion availability does not represent hardware.

## Verification

`node scripts/apply-daily-steps.cjs` checks this migration's state using the existing maintenance connection. `--apply` installs only this migration, records its Prisma checksum, and verifies enum queries and table access with the restricted app runtime role. It refuses unexpected partial installations. `npm exec tsx scripts/check-daily-steps.ts` performs a read-only check of the actual dashboard, points and step services without printing member details.

Focused Vitest coverage checks threshold boundaries, shared caps in both scan orders, duplicate/lower totals, weekday/vacation eligibility, inactive membership, historical timestamps, session isolation, validation, transaction retries and photo attendance. TypeScript and Android Java compilation also pass.

`node scripts/verify-steps-ui.cjs` renders an isolated browser fixture without live accounts or database access. It checks a 390px layout, vacation controls, Sunday/vacation image creation, image dimensions and browser errors. It uses the workspace's existing `.zee-qa` Playwright installation and saves previews under `output/steps-qa/`. Real hardware counting, Android background HTTP, gallery save and Instagram dispatch still require physical-device acceptance testing.

`node scripts/verify-steps-ui.cjs --ios` uses a simulated native bridge to check iPhone activation, timing messages, Photos copy and save/share method dispatch. It does not execute Swift or real hardware APIs. `node scripts/verify-ios-steps.cjs` verifies that Swift files and the privacy manifest are in the correct Xcode target, both entry points register the bridge, and permissions/background identifiers match. On a Mac, `node scripts/verify-ios-steps.cjs --build` additionally runs native date/history regression assertions and compiles the complete unsigned iOS Simulator app. The Swift assertions cover IST midnight, clipped per-account history ranges, seven-day retention and duplicate-safe totals.
