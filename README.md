# Sky Slingers — Mi TV Edition (v2.7 — TV Launcher Icon & Native Remote Control Fix)

100% offline, ad-free 2D physics catapult game built specifically for Android TV / Mi TV.

## What Was Fixed in v2.7
1. **Mi TV Home Screen Icon & Leanback Banner (`configure-android-tv.js`):**
   - Automatically adds `<category android:name="android.intent.category.LEANBACK_LAUNCHER" />` to `AndroidManifest.xml` so **Sky Slingers** appears directly in your Mi TV Apps row/drawer without needing a sideload launcher.
   - Adds `android:banner="@drawable/tv_banner"` (320×180dp TV banner) and declares `android.hardware.touchscreen` `android:required="false"`.
2. **Native Android Remote Key Interception (`MainActivity.java`):**
   - Overrides `dispatchKeyEvent` in `BridgeActivity` to intercept Mi TV D-Pad (`Up`/`Down`/`Left`/`Right`), `OK` (`KEYCODE_DPAD_CENTER` / `KEYCODE_ENTER`), `Back` (`KEYCODE_BACK`), and `Mute` keys at the native Android layer and forward them straight into `window.__handleTVRemoteKey(...)` inside the WebView—preventing Android TV's focus manager from swallowing remote presses or exiting the app unexpectedly on `Back`.
