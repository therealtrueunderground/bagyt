#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
[[ ${BAGYT_EXPECTED_SHA256:-} =~ ^[0-9a-f]{64}$ ]] || { echo "Pin the exact A10 SHA before running" >&2; exit 66; }
unit=bagyt-spatial-author-native-a10.scope
if [[ ${1:-} != --inside ]]; then
  exec systemd-run --user --scope --unit="$unit" -p MemoryHigh=850M -p MemoryMax=1G -p MemorySwapMax=0 \
    timeout -k 8 235 bash "$0" --inside
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */"$unit" && $(<"$cg/memory.max") == 1073741824 && $(<"$cg/memory.swap.max") == 0 ]]
base="$PWD/.cache/qa-1612-a10/native/spatial-author"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
echo "Evidence: $out"
binary=$(realpath "${BAGYT_NATIVE_EXACT_BINARY:?Pin A10 native executable}")
test -x "$binary"
sha256sum "$binary" > "$out/binary.sha256"
if [[ -n ${BAGYT_EXPECTED_SHA256:-} ]]; then
  [[ $BAGYT_EXPECTED_SHA256 =~ ^[0-9a-f]{64}$ ]]
  [[ $(cut -d" " -f1 "$out/binary.sha256") == "$BAGYT_EXPECTED_SHA256" ]] || { echo "Final binary hash mismatch" >&2; exit 66; }
fi
mkdir "$out"/{home,data,config,cache,run,tmp}
export HOME=$out/home XDG_DATA_HOME=$out/data XDG_CONFIG_HOME=$out/config XDG_CACHE_HOME=$out/cache XDG_RUNTIME_DIR=$out/run TMPDIR=$out/tmp
export DISPLAY=:188 XAUTHORITY=$out/authority GDK_BACKEND=x11 TAURI_WEBVIEW_AUTOMATION=true
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X188-lock && ! -e /tmp/.X11-unix/X188 ]] || { echo "Isolated display busy" >&2; exit 75; }
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
"$root/.cache/arch-qa/x11/usr/bin/Xvfb" "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x900x24 >"$out/x.log" 2>&1 &
x=$!
trap 'kill "$x" 2>/dev/null || :; wait "$x" 2>/dev/null || :; cat "$cg/memory.peak" "$cg/memory.events.local" > "$out/memory.txt"' EXIT
sleep .6
export BAGYT_NATIVE_BINARY=$binary BAGYT_EVIDENCE=$out BAGYT_WD_PORT=47279
dbus-run-session -- bash -c '
set -e
WebKitWebDriver --host=127.0.0.1 --port="$BAGYT_WD_PORT" >"$BAGYT_EVIDENCE/webdriver.log" 2>&1 &
driver=$!
ffmpeg -hide_banner -loglevel warning -nostdin -f x11grab -framerate 15 -video_size 1440x900 -i "$DISPLAY" -c:v libx264 -threads 2 -preset ultrafast -pix_fmt yuv420p "$BAGYT_EVIDENCE/native-continuous.mkv" >"$BAGYT_EVIDENCE/ffmpeg.log" 2>&1 &
rec=$!
cleanup(){ kill -INT "$rec" 2>/dev/null || :; wait "$rec" 2>/dev/null || :; kill "$driver" 2>/dev/null || :; wait "$driver" 2>/dev/null || :; }
trap cleanup EXIT
node tests/spatial-author-a10-native.mjs >"$BAGYT_EVIDENCE/actions.log" 2>&1 || { cat "$BAGYT_EVIDENCE/actions.log"; exit 1; }
sha256sum --quiet -c "$BAGYT_EVIDENCE/binary.sha256"
cat "$BAGYT_EVIDENCE/actions.log"
'
