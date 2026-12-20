#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
[[ ${BAGYT_EXPECTED_SHA256:-} =~ ^[0-9a-f]{64}$ ]] || { echo "Pin the exact A8 SHA before running" >&2; exit 66; }
unit=bagyt-notebook-native-a8.scope
if [[ ${1:-} != --inside ]]; then
  bash apps/native/arch-build.sh --probe
  exec systemd-run --user --scope --unit="$unit" -p MemoryHigh=850M -p MemoryMax=1G -p MemorySwapMax=0 \
    timeout -k 8 235 bash "$0" --inside
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */"$unit" && $(<"$cg/memory.max") == 1073741824 && $(<"$cg/memory.swap.max") == 0 ]]
base="$PWD/.cache/qa-1612-a8/native/notebook"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
echo "Evidence: $out"
BAGYT_NOTEBOOK_WEB_JSON=$(realpath "${BAGYT_NOTEBOOK_WEB_JSON:?Pin the real Web export}")
[[ -f $BAGYT_NOTEBOOK_WEB_JSON && $(stat -c %s "$BAGYT_NOTEBOOK_WEB_JSON") -le 1048576 ]]
export BAGYT_NOTEBOOK_WEB_JSON
binary=$(realpath "${BAGYT_NATIVE_EXACT_BINARY:-target/debug/bagyt-desktop}")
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
node tests/knowledge-notebook-a8-native.mjs >"$BAGYT_EVIDENCE/actions.log" 2>&1 || { cat "$BAGYT_EVIDENCE/actions.log"; exit 1; }
sha256sum --quiet -c "$BAGYT_EVIDENCE/binary.sha256"
cat "$BAGYT_EVIDENCE/actions.log"
'
python - "$out" "$BAGYT_NOTEBOOK_WEB_JSON" <<'PYDB'
from pathlib import Path
import json, sqlite3, sys
p=Path(sys.argv[1])
db=p/"data/kz.bagyt.desktop/guest/guest.sqlite"
key="bagyt-knowledge-notebook-v1"
source=json.loads(Path(sys.argv[2]).read_text())["extensions"][key]
target=json.loads((p/"native-export.json").read_text())["extensions"][key]
id=source["active"]
assert target["pages"][id]["draft"]["note"]!=source["pages"][id]["draft"]["note"]
assert target["pages"][id]["snapshots"]==source["pages"][id]["snapshots"]
with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as con:
    assert con.execute("pragma quick_check").fetchone()[0]=="ok"
    records=[(slot,generation) for slot,generation,value in con.execute("select slot,generation,document from shelf")
             if json.loads(value).get("extensions",{}).get(key)==target]
    assert len(records)==1
    (p/"sqlite-summary.json").write_text(json.dumps({"integrity":"ok","slot":records[0][0],"generation":records[0][1],"exercise":id,"snapshotsPreserved":len(source["pages"][id]["snapshots"])},indent=2)+"\n")
PYDB
sha256sum "$out/native-continuous.mkv" "$out/native-export.json" > "$out/deliverables.sha256"
