#!/usr/bin/env bash
# Installs an APK on the running emulator, opens it, and fails if it does not
# stay open.
#
# A green build only says the code compiled. What testers lose a release to
# is an app that closes the moment it opens: a missing native module, a
# JavaScript error at import time, a font that never loads. Those all end the
# process, so the test is the simplest one there is: open the app, wait, and
# check it is still there and the log holds no crash.
#
# Usage: android-smoke.sh <apk> [seconds to watch]
set -euo pipefail

apk="$1"
watch="${2:-45}"
package="com.malomiquel.tread"
out="smoke"
mkdir -p "$out"

adb wait-for-device
# The emulator answers adb before it has finished booting.
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done

adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$package" -c android.intent.category.LAUNCHER 1 >/dev/null

# Signs of a crash: a Java exception that ended the process, a native signal,
# or a JavaScript error React Native turned into a fatal one.
crash='FATAL EXCEPTION|Fatal signal|JavascriptException|Unhandled JS Exception'

failed=""
for _ in $(seq "$watch"); do
  sleep 1
  if adb logcat -d | grep -Eq "$crash"; then failed="crashed"; break; fi
  if ! adb shell pidof "$package" >/dev/null; then failed="closed"; break; fi
done

adb exec-out screencap -p > "$out/screen.png" || true
adb logcat -d > "$out/logcat.txt"

if [ -n "$failed" ]; then
  echo "::error::Tread ${failed} within ${watch} s of opening. The release is not published."
  grep -E -A 40 "$crash" "$out/logcat.txt" | head -80 || true
  exit 1
fi

echo "Tread stayed open for ${watch} s with no crash in the log."
