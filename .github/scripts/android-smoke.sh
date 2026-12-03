#!/usr/bin/env bash
# Installs an APK on the running emulator, opens it, then starts a run, and
# fails if the app does not stay open through either.
#
# A green build only says the code compiled. What testers lose a release to
# is an app that closes: the moment it opens (a missing native module, a
# JavaScript error at import time, a class R8 renamed), or the moment a run
# starts (the GPS service, the step counter, the voice). Those all end the
# process, so the test is the simplest one there is: do what a runner does,
# wait, and check the app is still there and the log holds no crash.
#
# Usage: android-smoke.sh <apk> [seconds to watch each step]
set -euo pipefail

apk="$1"
watch="${2:-45}"
package="com.malomiquel.tread"
out="smoke"
mkdir -p "$out"

# Signs of a crash: a Java exception that ended the process, a native signal,
# or a JavaScript error React Native turned into a fatal one.
crash='FATAL EXCEPTION|Fatal signal|JavascriptException|Unhandled JS Exception'

fail() {
  adb exec-out screencap -p > "$out/screen.png" || true
  adb logcat -d > "$out/logcat.txt"
  echo "::error::$1 The release is not published."
  grep -E -A 40 "$crash" "$out/logcat.txt" | head -120 || true
  exit 1
}

# Watches the app for a while: fails on a crash in the log or the process gone.
watch_app() {
  local what="$1"
  for _ in $(seq "$watch"); do
    sleep 1
    if adb logcat -d | grep -Eq "$crash"; then fail "Tread crashed $what."; fi
    if ! adb shell pidof "$package" >/dev/null; then fail "Tread closed $what."; fi
  done
}

# Where the on-screen element whose text or accessibility label is exactly
# $1 is, as "x y" at its centre, or nothing. React Native's text lands in the
# view hierarchy uiautomator reads, so a button is found by its word, as a
# person finds it.
find_text() {
  local bounds
  bounds=$(adb exec-out uiautomator dump /dev/tty 2>/dev/null \
    | grep -oE "(text|content-desc)=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" \
    | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' || true)
  [ -n "$bounds" ] || return 0
  read -r x1 y1 x2 y2 <<<"$(echo "$bounds" | tr '[],' '   ')"
  echo "$(((x1 + x2) / 2)) $(((y1 + y2) / 2))"
}

# Taps $1 once it appears, and again until $2, something only the next page
# shows, is there: a tap that lands while the screen is still settling does
# nothing, and the button itself may be on the next page too.
tap_text() {
  local label="$1" next="$2" at=""
  for _ in $(seq 20); do
    at=$(find_text "$label")
    [ -n "$at" ] && break
    sleep 1
  done
  [ -n "$at" ] || fail "\"$label\" never appeared on screen."
  for _ in 1 2 3; do
    # shellcheck disable=SC2086 # "x y", two arguments on purpose
    adb shell input tap $at
    sleep 2
    [ -n "$(find_text "$next")" ] && return 0
  done
  fail "Tapping \"$label\" never led to \"$next\"."
}

adb wait-for-device
# The emulator answers adb before it has finished booting.
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done

adb install -r "$apk"
# Granted up front, as a runner would on the system's own prompts: the test
# is of the app, not of tapping through Android's dialogs.
for permission in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION POST_NOTIFICATIONS ACTIVITY_RECOGNITION; do
  adb shell pm grant "$package" "android.permission.$permission" 2>/dev/null || true
done
# Somewhere to be: a run needs a position to start from.
adb emu geo fix 2.3522 48.8566 || true

adb logcat -c
# --pct-syskeys 0: monkey refuses to run on a device with no hardware keys.
adb shell monkey --pct-syskeys 0 -p "$package" -c android.intent.category.LAUNCHER 1 >/dev/null
watch_app "within ${watch} s of opening"
echo "Tread stayed open for ${watch} s."

# Through the welcome the shortest way: on, past the questions, done. Each
# tap is checked by what the next page shows: the questions' Skip, the
# permissions page's Get started, then the tab bar's run button.
tap_text "Continue" "Skip"
tap_text "Skip" "Get started"
tap_text "Get started" "Start a run"

# A run started the way the home-screen widget starts one.
adb shell am start -a android.intent.action.VIEW -d "tread://record?start=1" "$package" >/dev/null
for _ in 1 2 3 4 5; do adb emu geo fix 2.3522 48.8566 >/dev/null || true; sleep 1; done
watch_app "within ${watch} s of starting a run"

adb exec-out screencap -p > "$out/screen.png" || true
adb logcat -d > "$out/logcat.txt"
echo "Tread opened, started a run and stayed open, with no crash in the log."
