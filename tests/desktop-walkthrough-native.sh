#!/usr/bin/env bash
# The whole Desktop application, driven like a person would: a real Tauri window with its own
# SQLite, on a private X display and with an empty profile. The owner's projects are never read.
#   bash tests/desktop-walkthrough-native.sh            (after bash scripts/bagyt-lab.sh --check)
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
unit=bagyt-desktop-walkthrough.scope
if [[ ${1:-} != --inside ]]; then
  exec systemd-run --user --scope --unit="$unit" -p MemoryHigh=1800M -p MemoryMax=2G -p MemorySwapMax=0 \
    timeout -k 8 540 bash "$0" --inside
fi
binary=$(realpath "${BAGYT_NATIVE_BINARY:-target/debug/bagyt-desktop}")
test -x "$binary"
mkdir -p .cache/desktop-walkthrough
out=$(mktemp -d "$root/.cache/desktop-walkthrough/run.XXXXXX")
echo "Evidence: $out"
sha256sum "$binary" > "$out/binary.sha256"
mkdir "$out"/{home,data,config,cache,run,tmp} "$out/home/Downloads"
echo 'XDG_DOWNLOAD_DIR="$HOME/Downloads"' > "$out/config/user-dirs.dirs"
export HOME=$out/home XDG_DATA_HOME=$out/data XDG_CONFIG_HOME=$out/config XDG_CACHE_HOME=$out/cache XDG_RUNTIME_DIR=$out/run TMPDIR=$out/tmp
export DISPLAY=:191 XAUTHORITY=$out/authority GDK_BACKEND=x11 TAURI_WEBVIEW_AUTOMATION=true OPENAI_API_KEY=off
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X191-lock && ! -e /tmp/.X11-unix/X191 ]] || { echo "Isolated display busy" >&2; exit 75; }
xvfb=$(command -v Xvfb || echo "$root/.cache/arch-qa/x11/usr/bin/Xvfb"); xauth=$(command -v xauth || echo "$root/.cache/arch-qa/x11/usr/bin/xauth")
touch "$XAUTHORITY"
"$xauth" -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
"$xvfb" "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x900x24 >"$out/x.log" 2>&1 &
x=$!
trap 'kill "$x" 2>/dev/null || :; wait "$x" 2>/dev/null || :' EXIT
sleep .6
export BAGYT_NATIVE_BINARY=$binary BAGYT_EVIDENCE=$out BAGYT_WD_PORT=47291
dbus-run-session -- bash -c '
set -e
WebKitWebDriver --host=127.0.0.1 --port="$BAGYT_WD_PORT" >"$BAGYT_EVIDENCE/webdriver.log" 2>&1 &
driver=$!
trap "kill $driver 2>/dev/null || :; wait $driver 2>/dev/null || :" EXIT
node tests/desktop-walkthrough-native.mjs 2>&1 | tee "$BAGYT_EVIDENCE/actions.log"
exit "${PIPESTATUS[0]}"
'
