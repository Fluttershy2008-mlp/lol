# Seamless Status Bar

Extend your Discord theme behind the Android clock and battery. This plugin keeps the status icons visible and leaves the bottom navigation bar, keyboard and other apps alone.

Install **Seamless Status Bar (Valenced)** from Fluttershy's Valenced repository, enable it, then fully close and reopen Discord so Valenced can load the Android component.

## Settings

Open the plugin's settings from the installed plugin list. Changes apply immediately.

- **Automatic** lets the existing wallpaper or header continue behind the icons. If the app leaves a gap, the plugin uses a solid header background when Android exposes one and the fallback colour otherwise.
- **Transparent** skips the colour fill. Use it if you prefer your wallpaper behind the clock.
- **Solid colour** fills just the top status area. Try this if Discord or your device still paints a dark band. The default `#101F34` matches the Rainbow Skies header. Enter a different six-digit hex colour and tap **Apply** to match another theme.
- **Fix extra top spacing** requests top-edge layout where Android reserves space above Discord. Turn it off if your header overlaps your clock.

The plugin runs in Discord's main activity. It reads Android window insets and view backgrounds locally. It does not capture screenshots, read messages or request overlay permissions. Disable it to restore Discord's status bar.

## Building the Android component

The source is included. Use a JDK with Java 8 target support, Android SDK Platform 35 and the dx compiler from Maven Central (`com.jakewharton.android.repackaged:dalvik-dx:14.0.0_r21`). Set `ANDROID_JAR` to that platform's android.jar and `DX_JAR` to the compiler JAR. Run `python3 source/build.py` here. The compile-only Valenced interfaces follow the 1.4.0 Android API. Only the plugin classes are included in the DEX.

Run `python3 -m unittest discover -s valenced/tests -p test_status_bar.py` at the repository root for the JVM lifecycle and payload checks. Build with `python3 valenced/build.py --release` and run `node --test valenced/tests/seamless-status-bar.test.cjs` for the settings and bridge tests.
