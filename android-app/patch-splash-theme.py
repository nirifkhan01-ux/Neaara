#!/usr/bin/env python3
"""Apply the white-splash / no-black-screen theme fix to a freshly
generated Capacitor Android project (after `npx cap add android`).

Why: the stock Capacitor template's launch theme never sets
windowSplashScreenBackground, and AppTheme.NoActionBar inherits from a
DayNight parent - so in system dark mode the launch splash AND the window
behind the empty WebView are both BLACK while the remote page loads.
This script forces everything white + the N launcher icon as splash icon.

Usage (from the android-app/ dir, after `cap add android`):
    python3 patch-splash-theme.py

Idempotent: exits 0 without changes if the fix is already present.
"""
import pathlib
import sys

STYLES = pathlib.Path("android/app/src/main/res/values/styles.xml")
if not STYLES.is_file():
    print(f"styles.xml not found at {STYLES} - run from android-app/ after cap add")
    sys.exit(1)

text = STYLES.read_text(encoding="utf-8")
if "windowSplashScreenBackground" in text:
    print("styles.xml already patched - nothing to do")
    sys.exit(0)

# 1. DayNight parent -> Light parent (kills the black window in dark mode).
old = 'parent="Theme.AppCompat.DayNight.NoActionBar"'
assert text.count(old) == 1, f"expected 1 DayNight parent, found {text.count(old)}"
text = text.replace(old, 'parent="Theme.AppCompat.Light.NoActionBar"')

# 2. White window background on the base theme.
old = '<item name="colorAccent">@color/colorAccent</item>'
assert text.count(old) == 1
text = text.replace(
    old, old + '\n        <item name="android:windowBackground">#FFFFFF</item>'
)

# 3. White window background on the NoActionBar theme.
old = '<item name="android:background">@null</item>'
assert text.count(old) == 1
text = text.replace(
    old, old + '\n        <item name="android:windowBackground">#FFFFFF</item>'
)

# 4. Launch theme: explicit white splash (background + icon + icon bg),
#    white window background for pre-Android-12, post-splash theme.
old = (
    '    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n'
    '        <item name="android:background">@drawable/splash</item>\n'
    "    </style>"
)
assert text.count(old) == 1, "launch theme block not found as expected"
new = (
    '    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n'
    '        <item name="android:background">@drawable/splash</item>\n'
    '        <item name="android:windowBackground">@drawable/splash</item>\n'
    '        <item name="windowSplashScreenBackground">#FFFFFF</item>\n'
    '        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>\n'
    '        <item name="windowSplashScreenIconBackgroundColor">#FFFFFF</item>\n'
    '        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>\n'
    "    </style>"
)
text = text.replace(old, new)

assert "windowSplashScreenBackground" in text
assert "DayNight.NoActionBar" not in text
STYLES.write_text(text, encoding="utf-8")
print("styles.xml patched: white splash + white window, no DayNight")
