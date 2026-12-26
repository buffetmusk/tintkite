#!/bin/bash
# Opens the built app on a virtual phone and makes sure it starts, draws its home page and stays open.
set -eu
cd "$(dirname "$0")"; app=app.tintkite.studio; ok=
adb install -r app/build/outputs/apk/release/app-release.apk
adb logcat -c; adb shell am start -W -n $app/.MainActivity
for i in $(seq 1 30); do
  sleep 2; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
  if adb shell cat /sdcard/ui.xml 2>/dev/null | grep -q 'New design'; then ok=1; break; fi
done
adb exec-out screencap -p > smoke-home.png
if adb logcat -d | grep 'FATAL EXCEPTION'; then echo 'The app crashed'; exit 1; fi
adb shell pidof $app > /dev/null || { echo 'The app closed'; exit 1; }
[ -n "$ok" ] || { echo 'The home page never appeared'; exit 1; }
echo 'PASS opens on Android'
