#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
[[ ${BAGYT_EXPECTED_SHA256:-} =~ ^[0-9a-f]{64}$ ]] || { echo "Pin the exact A8 SHA before running" >&2; exit 66; }
fault="${BAGYT_STORAGE_FAULT:-none}"
case "$fault" in none|full|read-only) ;; *) exit 66;; esac
unit=bagyt-geometry-native-a8.scope
[[ $fault == none ]] || unit="bagyt-geometry-native-a10-$fault.scope"
if [[ "${BAGYT_CHECK_SCHEMA_BACKUP:-0}" == 1 ]]; then
  [[ $fault == none ]]
  unit=bagyt-geometry-native-a10-backup.scope
fi
if [[ -n "${BAGYT_PREVIOUS_NATIVE_BINARY:-}" ]]; then
  [[ $fault == none && "${BAGYT_CHECK_SCHEMA_BACKUP:-0}" == 0 ]]
  unit=bagyt-geometry-native-a10-upgrade.scope
fi
if [[ ${1:-} != --inside ]]; then
  bash apps/native/arch-build.sh --probe
  probe=(bash "$0" --inside)
  if [[ $fault == full ]]; then
    # Kernel filesystem limit scoped to this synthetic directory. The private
    # mount never appears on the user's desktop and dies with the namespace.
    probe=(unshare --user --map-root-user --mount --propagation private "${probe[@]}")
  fi
  exec systemd-run --user --scope --unit="$unit" -p MemoryHigh=850M -p MemoryMax=1G -p MemorySwapMax=0 \
    timeout -k 8 235 "${probe[@]}"
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */"$unit" && $(<"$cg/memory.max") == 1073741824 && $(<"$cg/memory.swap.max") == 0 ]]
base=$(realpath -m "${BAGYT_NATIVE_EVIDENCE_BASE:-$PWD/.cache/qa-1612-a8/native/geometry}")
[[ "$base" == "$PWD/.cache/"* ]]
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
echo "Evidence: $out"
BAGYT_GEOMETRY_V1=$(realpath "${BAGYT_GEOMETRY_V1:?Pin the real Web export}")
[[ -f $BAGYT_GEOMETRY_V1 && $(stat -c %s "$BAGYT_GEOMETRY_V1") -le 1048576 ]]
export BAGYT_GEOMETRY_V1
binary=$(realpath "${BAGYT_NATIVE_EXACT_BINARY:-target/debug/bagyt-desktop}")
test -x "$binary"
sha256sum "$binary" > "$out/binary.sha256"
if [[ -n ${BAGYT_EXPECTED_SHA256:-} ]]; then
  [[ $BAGYT_EXPECTED_SHA256 =~ ^[0-9a-f]{64}$ ]]
  [[ $(cut -d" " -f1 "$out/binary.sha256") == "$BAGYT_EXPECTED_SHA256" ]] || { echo "Final binary hash mismatch" >&2; exit 66; }
fi
if [[ -n "${BAGYT_PREVIOUS_NATIVE_BINARY:-}" ]]; then
  BAGYT_PREVIOUS_NATIVE_BINARY=$(realpath "$BAGYT_PREVIOUS_NATIVE_BINARY")
  [[ -x $BAGYT_PREVIOUS_NATIVE_BINARY && "${BAGYT_PREVIOUS_NATIVE_SHA256:-}" =~ ^[0-9a-f]{64}$ ]]
  printf '%s  %s\n' "$BAGYT_PREVIOUS_NATIVE_SHA256" "$BAGYT_PREVIOUS_NATIVE_BINARY" | sha256sum --quiet -c
  export BAGYT_PREVIOUS_NATIVE_BINARY
fi
mkdir "$out"/{home,data,config,cache,run,tmp}
export HOME=$out/home XDG_DATA_HOME=$out/data XDG_CONFIG_HOME=$out/config XDG_CACHE_HOME=$out/cache XDG_RUNTIME_DIR=$out/run TMPDIR=$out/tmp
if [[ $fault == full ]]; then
  guest="$XDG_DATA_HOME/kz.bagyt.desktop/guest"
  mkdir -p "$guest"
  mount -t tmpfs -o size=12M,mode=0700,nosuid,nodev,noexec bagyt-store-qa "$guest"
  [[ $(findmnt -n -o SOURCE --mountpoint "$guest") == bagyt-store-qa ]]
  findmnt -n -o SOURCE,FSTYPE,OPTIONS --mountpoint "$guest" >"$out/private-mount.txt"
fi
display=188 port=47280
[[ $fault == none ]] || { display=190; port=47290; }
[[ -z "${BAGYT_PREVIOUS_NATIVE_BINARY:-}" ]] || { display=190; port=47290; }
if [[ "${BAGYT_CHECK_SCHEMA_BACKUP:-0}" == 1 ]]; then
  display=190 port=47290
  python tests/native-backup-fixture-a10.py seed "$out"
fi
export DISPLAY=:$display XAUTHORITY=$out/authority GDK_BACKEND=x11 TAURI_WEBVIEW_AUTOMATION=true
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X$display-lock && ! -e /tmp/.X11-unix/X$display ]] || { echo "Isolated display busy" >&2; exit 75; }
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
"$root/.cache/arch-qa/x11/usr/bin/Xvfb" "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x900x24 >"$out/x.log" 2>&1 &
x=$!
trap 'kill "$x" 2>/dev/null || :; wait "$x" 2>/dev/null || :; cat "$cg/memory.peak" "$cg/memory.events.local" > "$out/memory.txt"' EXIT
sleep .6
export BAGYT_NATIVE_BINARY=$binary BAGYT_EVIDENCE=$out BAGYT_WD_PORT=$port
dbus-run-session -- bash -c '
set -e
WebKitWebDriver --host=127.0.0.1 --port="$BAGYT_WD_PORT" >"$BAGYT_EVIDENCE/webdriver.log" 2>&1 &
driver=$!
ffmpeg -hide_banner -loglevel warning -nostdin -f x11grab -framerate 15 -video_size 1440x900 -i "$DISPLAY" -c:v libx264 -threads 2 -preset ultrafast -pix_fmt yuv420p "$BAGYT_EVIDENCE/native-continuous.mkv" >"$BAGYT_EVIDENCE/ffmpeg.log" 2>&1 &
rec=$!
cleanup(){ kill -INT "$rec" 2>/dev/null || :; wait "$rec" 2>/dev/null || :; kill "$driver" 2>/dev/null || :; wait "$driver" 2>/dev/null || :; }
trap cleanup EXIT
node tests/geometry-a8-native.mjs >"$BAGYT_EVIDENCE/actions.log" 2>&1 || { cat "$BAGYT_EVIDENCE/actions.log"; exit 1; }
sha256sum --quiet -c "$BAGYT_EVIDENCE/binary.sha256"
cat "$BAGYT_EVIDENCE/actions.log"
'
python - "$out" <<'PYDB'
from pathlib import Path
import json, sqlite3, sys
p=Path(sys.argv[1]); key="bagyt-motion-study-v1"
target=json.loads((p/"native-v2-export.json").read_text())["extensions"][key]
with sqlite3.connect((p/"data/kz.bagyt.desktop/guest/guest.sqlite").as_uri()+"?mode=ro",uri=True) as con:
    assert con.execute("pragma quick_check").fetchone()[0]=="ok"
    rows=[generation for generation,raw in con.execute("select generation,document from shelf") if json.loads(raw).get("extensions",{}).get(key)==target]
    assert len(rows)==1
    (p/"sqlite-summary.json").write_text(json.dumps({"integrity":"ok","generation":rows[0],"version":target["version"],"calibration":target["calibration"]},indent=2)+"\n")
PYDB
sha256sum "$out/native-continuous.mkv" "$out/native-v2-export.json" > "$out/deliverables.sha256"
if [[ "${BAGYT_CHECK_SCHEMA_BACKUP:-0}" == 1 ]]; then
  python tests/native-backup-fixture-a10.py verify "$out"
fi
