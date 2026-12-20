#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
[[ ${BAGYT_EXPECTED_SHA256:-} =~ ^[0-9a-f]{64}$ && -x ${BAGYT_NATIVE_BINARY:-} ]]
if [[ ${1:-} != --inside ]]; then
 bash apps/native/arch-build.sh --probe
 exec systemd-run --user --scope --unit=bagyt-offline-settings-qa.scope -p MemoryHigh=850M -p MemoryMax=1G -p MemorySwapMax=0 timeout -k 8 120 bash "$0" --inside
fi
export BAGYT_NATIVE_BINARY=$(realpath "$BAGYT_NATIVE_BINARY")
printf '%s  %s\n' "$BAGYT_EXPECTED_SHA256" "$BAGYT_NATIVE_BINARY" | sha256sum -c
base="$root/.cache/qa-1712-a10/native-offline-settings"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
echo "Evidence: $out"
export BAGYT_EVIDENCE=$out BAGYT_WD_PORT=47283
mkdir "$out"/{home,data,config,cache,run,tmp}
export HOME=$out/home XDG_DATA_HOME=$out/data XDG_CONFIG_HOME=$out/config XDG_CACHE_HOME=$out/cache XDG_RUNTIME_DIR=$out/run TMPDIR=$out/tmp
export DISPLAY=:191 XAUTHORITY=$out/authority GDK_BACKEND=x11 TAURI_WEBVIEW_AUTOMATION=true
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X191-lock && ! -e /tmp/.X11-unix/X191 ]]
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
"$root/.cache/arch-qa/x11/usr/bin/Xvfb" "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x900x24 >"$out/x.log" 2>&1 &
x=$!
trap 'kill "$x" 2>/dev/null || :; wait "$x" 2>/dev/null || :' EXIT
runner=(dbus-run-session --)
if [[ ${BAGYT_NO_HARDWARE:-} == 1 ]]; then
  # Kernel namespaces remove actual device access, not just change a masked
  # renderer label. Xvfb is already isolated; only the QA output is writable.
  export LIBGL_ALWAYS_SOFTWARE=1
  export DBUS_SYSTEM_BUS_ADDRESS="unix:path=$out/absent-system-bus"
  mkdir -p "$out/tmp/.X11-unix"
  runner=(bwrap --unshare-user --unshare-net --unshare-pid --die-with-parent
    --ro-bind / / --dev /dev --proc /proc --bind "$out" "$out"
    --bind "$out/tmp" /tmp --ro-bind /tmp/.X11-unix /tmp/.X11-unix --
    bash -ec '
      test ! -e /dev/dri && test ! -e /dev/nvidia0
      { printf "%s\n" NO_GPU_DEVICE_NODES; ip -brief link; ip route; } >"$BAGYT_EVIDENCE/namespace.txt"
      exec "$@"
    ' bagyt-offline dbus-run-session --)
fi
"${runner[@]}" bash -c '
WebKitWebDriver --host=127.0.0.1 --port="$BAGYT_WD_PORT" >"$BAGYT_EVIDENCE/webdriver.log" 2>&1 &
driver=$!
trap "kill $driver 2>/dev/null || :" EXIT
node tests/desktop-offline-settings-native.mjs
'
