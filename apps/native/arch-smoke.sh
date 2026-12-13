#!/usr/bin/env bash
# Arch-only interactive QA: real Tauri window, no personal desktop or guest data.
# Input: snap | click X Y | scroll 4|5 N | key KEY | restart | quit. Captures in .cache/.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

# Different budget from arch-build.sh: the compiler never runs here.
awk '$1=="full" && $2=="avg10=0.00" {ok=1} $1=="MemAvailable:"{mem=$2}
     END {if(!ok || mem<2306868){print "HOLD: need 2.2 GiB and full avg10=0"; exit 75}}' \
     /proc/meminfo /proc/pressure/memory
if [[ $# == 0 ]]; then
    exec systemd-run --user --scope --unit=bagyt-desktop-qa.scope \
      -p MemoryHigh=544M -p MemoryMax=640M -p MemorySwapMax=0 \
      timeout -k 5 180 bash apps/native/arch-smoke.sh --scope
fi
[[ $# == 1 && $1 == --scope ]] || exit 64
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */bagyt-desktop-qa.scope && $(<"$cg/memory.max") == 671088640 &&
   $(<"$cg/memory.swap.max") == 0 ]] || exit 75
bin=${BAGYT_DESKTOP:-target/debug/bagyt-desktop}
[[ -x $bin ]] || { echo "Build bagyt-desktop first." >&2; exit 66; }
sha256sum -- "$bin"
for tool in Xvfb xauth xdotool import dbus-run-session mcookie python; do
    command -v "$tool" >/dev/null || { echo "Missing: $tool" >&2; exit 69; }
done

mkdir -p .cache
qa=$(mktemp -d "$PWD/.cache/desktop.XXXXXX")
echo "Synthetic profile: $qa"
mkdir "$qa"/{home,data,config,cache,run,tmp}
export HOME="$qa/home" XDG_DATA_HOME="$qa/data" XDG_CONFIG_HOME="$qa/config"
export XDG_CACHE_HOME="$qa/cache" XDG_RUNTIME_DIR="$qa/run" TMPDIR="$qa/tmp"
export DISPLAY=:184 XAUTHORITY="$qa/authority" GDK_BACKEND=x11
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_CURRENT_DESKTOP
[[ ! -e /tmp/.X184-lock && ! -e /tmp/.X11-unix/X184 ]] || exit 75
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(mcookie)"
Xvfb "$DISPLAY" -auth "$XAUTHORITY" -nolisten tcp -screen 0 1440x940x24 >"$qa/x.log" 2>&1 &
xpid=$!
cleanup() {
    kill "$xpid" 2>/dev/null || :
    wait "$xpid" || :
    echo "Scope peak (bytes): $(cat "$cg/memory.peak")"
    cat "$cg/memory.events.local"
}
trap cleanup EXIT
sleep 0.8
kill -0 "$xpid"
xdotool getdisplaygeometry
# Keep standard input for the operator; pass only this static harness as code.
dbus-run-session -- python -u -c "$(cat <<'PY'
from pathlib import Path
import hashlib
import sqlite3
import subprocess as sp
import sys
import time

exe, profile = sys.argv[1], Path(sys.argv[2])
db = profile / "data/kz.bagyt.desktop/guest/guest.sqlite"


def xdo(*args):
    return sp.check_output(["xdotool", *args], timeout=4, text=True).strip()


def window(app):
    for _ in range(60):
        if app.poll() is not None:
            break
        time.sleep(0.2)
        try:
            win = xdo("search", "--all", "--onlyvisible", "--pid", str(app.pid),
                      "--name", "^BAĞYT$").splitlines()[0]
        except (sp.CalledProcessError, IndexError):
            continue
        print("PID", app.pid, xdo("getwindowgeometry", win))
        time.sleep(1.3)
        return win
    raise SystemExit("No BAĞYT window. Inspect app.log.")


def capture(win, index):
    out = profile / f"{index:02}.png"
    sp.run(["import", "-window", win, str(out)], timeout=5, check=True)
    print("PNG:", out)
    if not db.exists():
        print("No guest SQLite database yet.")
        return
    con = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)
    try:
        if con.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise SystemExit("SQLite integrity failed")
        for table in ("draft", "shelf"):
            for rev, doc in con.execute(f"SELECT generation,document FROM {table}"):
                print(table, rev, hashlib.sha256(doc.encode()).hexdigest())
    finally:
        con.close()


index, restart = 0, True
with (profile / "app.log").open("a") as log:
    while restart:
        restart = False
        app = sp.Popen([exe], stdout=log, stderr=log, stdin=sp.DEVNULL)
        try:
            win = window(app)
            while True:
                capture(win, index)
                index += 1
                try:
                    cmd = input("snap | click X Y | scroll 4|5 N | key KEY | restart | quit > ").split()
                except EOFError:
                    break
                if cmd in (["restart"], ["quit"]):
                    restart = cmd == ["restart"]
                    break
                if len(cmd) == 2 and cmd[0] == "key" and cmd[1] in {
                    "Escape", "Return", "F6", "Tab", "shift+Tab", "ctrl+z", "ctrl+shift+z", "ctrl+d",
                    "Left", "Right", "Up", "Down", "shift+Left", "shift+Right", "shift+Up", "shift+Down",
                    "ctrl+Left", "ctrl+Right", "ctrl+Up", "ctrl+Down",
                }:
                    xdo("windowfocus", "--sync", win)
                    xdo("key", "--clearmodifiers", cmd[1])
                if len(cmd) == 3 and all(v.isdecimal() and len(v) <= 4 for v in cmd[1:]):
                    if cmd[0] == "click" and int(cmd[1]) < 1440 and int(cmd[2]) < 940:
                        xdo("mousemove", "--window", win, *cmd[1:], "click", "1")
                    elif cmd[0] == "scroll" and cmd[1] in ("4", "5") and 1 <= int(cmd[2]) <= 18:
                        xdo("mousemove", "--window", win, "720", "620", "click",
                            "--repeat", cmd[2], cmd[1])
                time.sleep(1.1)
        finally:
            if app.poll() is None:
                app.terminate()
                app.wait(timeout=4)
PY
)" "$bin" "$qa" 2>"$qa/session.log"
