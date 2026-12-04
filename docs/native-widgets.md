# Native Zenith widgets

Android 1.0.16 and iPhone 1.5 add gym streak and steps widgets using the existing app metrics. iPhone widgets require iOS 17 or later. Square widgets switch between Streak and Steps. Rectangular and large widgets show both. iPhone additionally provides inline, circular and rectangular accessory widgets, and an extra-large iPad size where supported. Android adjusts its layout when resized.

Widgets contain a cached, account-specific metric snapshot, not login credentials. The app refreshes it while open. Logging out clears it. Steps reset at midnight in Asia/Kolkata; streaks expire using the authoritative server timestamp. Opening the app is required to obtain newer attendance/step data; these widgets do not promise instant background updates. Small iPhone widgets share their selected display mode across instances on the same device.

The backend endpoint GET /api/member/widget requires the current member session, returns only that account's metrics, and uses private/no-store caching. Widgets never receive account passwords or session tokens. iPhone shares the snapshot with the extension through a dedicated Keychain group.

Android no longer uses a health foreground service or an ongoing step notification. Sensor listeners stop when the app leaves the foreground and restart when it resumes. Available cumulative readings may be recovered on reopening, but continuous background coverage is not guaranteed. Admin and renewal push channels remain enabled.

## Verification

- Vitest checks member-only endpoint access and response privacy.
- Android debug WidgetQaActivity hosts actual RemoteViews for square/wide rendering, interaction and cleared-account checks. It is excluded from release manifests and code.
- Mac CI compiles simulator and device targets, tests India midnight/streak expiry and captures native SwiftUI widget layouts before signing.
- Native widget layout/controls and tracking behaviour require store builds; the displayed data and existing server-provided content update without another native release.
