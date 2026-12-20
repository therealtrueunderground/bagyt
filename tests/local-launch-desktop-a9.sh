#!/usr/bin/env bash
# Actual public launcher smoke in an isolated X11 session, without the user's WebView data.
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
out=$(realpath -m "${BAGYT_EVIDENCE:-$root/.cache/qa-1612-a9/native/launcher}")
[[ "$out" == "$root/.cache/"* && ! -e "$out" ]]
mkdir -p "$out"/{home,data,config,cache,run,tmp}
[[ "${BAGYT_DESKTOP_SHA256:-}" =~ ^[0-9a-f]{64}$ ]]
export BAGYT_DESKTOP="$(realpath "${BAGYT_DESKTOP:-target/debug/bagyt-desktop}")"
export HOME="$out/home" XDG_DATA_HOME="$out/data" XDG_CONFIG_HOME="$out/config" XDG_CACHE_HOME="$out/cache" XDG_RUNTIME_DIR="$out/run" TMPDIR="$out/tmp"
export DISPLAY=:197 XAUTHORITY="$out/authority" GDK_BACKEND=x11
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X197-lock && ! -e /tmp/.X11-unix/X197 ]]
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
"$root/.cache/arch-qa/x11/usr/bin/Xvfb" "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x900x24 >"$out/x.log" 2>&1 &
x=$!
l=
cleanup(){
 test -z "$l" || kill -TERM "$l" 2>/dev/null || :
 test -z "$l" || wait "$l" 2>/dev/null || :
 kill "$x" 2>/dev/null || :
 wait "$x" 2>/dev/null || :
}
trap cleanup EXIT
for _ in {1..40}; do if xwininfo -root >/dev/null 2>&1; then break; fi; sleep .05; done
timeout -k 4 31 node scripts/launch.mjs desktop >"$out/launcher.log" 2>&1 &
l=$!
wid=$(timeout 16 xdotool search --sync --onlyvisible --name 'BAĞYT Studio|BAĞYT' | head -1)
test -n "$wid"
xdotool getwindowname "$wid" | tee "$out/window.txt"
grep -q 'BAĞYT' "$out/window.txt"
grep -q 'Desktop: выбран готовый файл с проверенным SHA-256' "$out/launcher.log"
sleep .5
ffmpeg -v error -nostdin -threads 1 -f x11grab -framerate 1 -video_size 1440x900 -i "$DISPLAY" -frames:v 1 -update 1 "$out/native-entry.png"
test -s "$out/native-entry.png"
sha256sum "$BAGYT_DESKTOP" "$out/native-entry.png" >"$out/proof.sha256"
# Smoke checked launch and window. The separate native document scenario
# verifies graceful close and cold reopen via WebDriver.
