#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
script="$PWD/tests/intelligence-native-a6.sh"
root=$PWD
export BAGYT_QA_PHASE=a6
[[ ${BAGYT_EXPECTED_SHA256:-} =~ ^[0-9a-f]{64}$ ]] || { echo "Pin exact A6 SHA" >&2; exit 66; }
unit=bagyt-intelligence-native-a6.scope
if [[ ${1:-} != --inside ]]; then
  bash apps/native/arch-build.sh --probe
  exec systemd-run --user --scope --unit="$unit" -p MemoryHigh=850M -p MemoryMax=1G -p MemorySwapMax=0 \
    timeout -k 8 235 bash "$script" --inside
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */"$unit" && $(<"$cg/memory.max") == 1073741824 && $(<"$cg/memory.swap.max") == 0 ]]
base="${BAGYT_NATIVE_OUTPUT_BASE:-$PWD/.cache/qa-1612-a6/accepted/intelligence}"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
echo "Evidence: $out"
binary=$(realpath target/debug/bagyt-desktop)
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
export BAGYT_NATIVE_BINARY=$binary BAGYT_EVIDENCE=$out BAGYT_WD_PORT=47269
dbus-run-session -- bash -c '
set -e
WebKitWebDriver --host=127.0.0.1 --port="$BAGYT_WD_PORT" >"$BAGYT_EVIDENCE/webdriver.log" 2>&1 &
driver=$!
cleanup(){ kill "$driver" 2>/dev/null || :; wait "$driver" 2>/dev/null || :; }
trap cleanup EXIT
node tests/intelligence-native-a6.mjs >"$BAGYT_EVIDENCE/actions.log" 2>&1 || { cat "$BAGYT_EVIDENCE/actions.log"; exit 1; }
sha256sum --quiet -c "$BAGYT_EVIDENCE/binary.sha256"
cat "$BAGYT_EVIDENCE/actions.log"
'
python - "$out" <<'PYDB'
from pathlib import Path
import json, sqlite3, sys
p=Path(sys.argv[1]);db=p/"data/kz.bagyt.desktop/guest/guest.sqlite"
with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as con:
    assert con.execute("pragma quick_check").fetchone()[0]=="ok"
    a=[]
    for slot,rev,raw in con.execute("select slot,generation,document from shelf"):
        ext=json.loads(raw).get("extensions",{}).get("bagyt-intelligence-study-v1")
        if not isinstance(ext,dict) or ext.get("plot",{}).get("formula")!="3*cos(x)-1":continue
        assert ext["circle"]=={"angle":45,"radius":1,"unit":"rad"}
        first,second,third=ext["attempts"]
        assert first["data"]["rows"]==second["data"]["rows"]==third["data"]["rows"]
        assert [x["data"]["seed"] for x in (first,second,third)]==[13,13,9]
        assert [len(x["curve"]) for x in (first,second,third)]==[12,80,12]
        assert second["score"]["train"]["loss"] < first["score"]["train"]["loss"]
        assert second["score"]["validation"]["loss"] > first["score"]["validation"]["loss"]
        a.append({"slot":slot,"generation":rev,"circle":ext["circle"],"train":[x["score"]["train"]["loss"] for x in (first,second)],"validation":[x["score"]["validation"]["loss"] for x in (first,second)]})
    assert len(a)==1
    (p/"sqlite-summary.json").write_text(json.dumps({"integrity":"ok",**a[0]},indent=2)+"\n")
PYDB
