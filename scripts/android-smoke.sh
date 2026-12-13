#!/usr/bin/env bash
# Arch Linux only. A fresh, private, offline system image; never attach to host adb.
set -euo pipefail
umask 077
if [[ ${1:-} == --guest ]]; then
  [[ $PWD == /qa && $ANDROID_HOME == /sdk && -f /client.apk && $(ip -o link | awk '{print $2}') == lo: ]] || exit 77
  mkdir -p home/{avd/Bagyt.avd,user,run}
  export HOME=/qa/home ANDROID_USER_HOME=/qa/home/user ANDROID_AVD_HOME=/qa/home/avd XDG_RUNTIME_DIR=/qa/home/run
  emulator -accel-check
  cat > "$ANDROID_AVD_HOME/Bagyt.ini" <<'EOF'
avd.ini.encoding=UTF-8
path=/qa/home/avd/Bagyt.avd
target=android-33
EOF
  cat > "$ANDROID_AVD_HOME/Bagyt.avd/config.ini" <<'EOF'
AvdId=Bagyt
avd.ini.displayname=Bagyt
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=2
hw.ramSize=1536
hw.lcd.width=360
hw.lcd.height=720
hw.lcd.density=160
hw.keyboard=no
hw.mainKeys=no
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader
hw.sdCard=no
hw.audioInput=no
hw.audioOutput=no
disk.dataPartition.size=4G
image.sysdir.1=system-images/android-33/default/x86_64/
tag.id=default
tag.display=Default
PlayStore.enabled=false
EOF
  adb=/sdk/platform-tools/adb
  [[ -x $adb ]] || exit 69
  "$adb" start-server
  # Exclude the host's USB, runtime dirs, sockets and network. The only possible
  # target lives in this short-lived network/PID namespace.
  # API 33 otherwise enforces a 2 GiB guest. Exercise the supported low-RAM
  # device profile; do not weaken either host pressure guard.
  emulator -avd Bagyt -port 5554 -accel on -lowram -memory 1536 -no-snapshot -no-window -no-audio \
    -gpu swiftshader -feature -Vulkan -camera-front none -camera-back none \
    -no-boot-anim -no-metrics >emulator.log 2>&1 &
  emu=$!
  dev() { timeout 20 "$adb" -s emulator-5554 "$@"; }
  cleanup() {
    grep -Ev 'key|pubkey' emulator.log | tail -14 || :
    kill "$emu" 2>/dev/null || :
  }
  trap cleanup EXIT
  for n in {1..90}; do
    kill -0 "$emu" || exit 1
    if grep -Eq 'Increasing RAM size' emulator.log; then echo 'HOLD: unexpected AVD RAM'; exit 75; fi
    if [[ $(dev shell getprop sys.boot_completed 2>/dev/null || :) == 1 ]]; then break; fi
    sleep 2
  done
  [[ $(dev shell getprop sys.boot_completed) == 1 && $(dev shell getprop ro.product.cpu.abi) == x86_64 ]] || exit 1
  [[ $(dev shell getprop ro.build.version.sdk) == 33 ]] || exit 1
  [[ $("$adb" devices | awk 'NR>1 && NF {print $1,$2}') == "emulator-5554 device" ]] || exit 77
  [[ $(dev shell getprop ro.boot.qemu) == 1 || $(dev shell getprop ro.kernel.qemu) == 1 ]] || exit 77
  echo 'Booted API 33, x86_64.'
  dev shell cat /proc/meminfo | grep '^MemTotal:'
  dev shell cmd connectivity airplane-mode enable
  [[ $(dev shell settings get global airplane_mode_on) == 1 ]] || exit 1
  dev shell dumpsys webviewupdate | grep -m1 'Current WebView package' || :
  dev shell input keyevent KEYCODE_WAKEUP
  dev shell wm dismiss-keyguard
  [[ ${BAGYT_APK_SHA256:-} =~ ^[0-9a-f]{64}$ &&
     $(sha256sum /client.apk | cut -d' ' -f1) == "$BAGYT_APK_SHA256" ]] ||
    { echo 'HOLD: APK inside the isolated test no longer matches the inspected digest' >&2; exit 65; }
  dev install --no-streaming /client.apk
  launch() {
    local report
    report=$(dev shell am start -W -n kz.bagyt.mobile/.MainActivity)
    printf '%s\n' "$report"
    grep -q '^Status: ok' <<<"$report" && grep -q '^Activity: kz\.bagyt\.mobile/\.MainActivity' <<<"$report"
  }
  snap() {
    sleep 1.5
    dev shell dumpsys activity activities | grep -m1 'mResumedActivity\|topResumedActivity' || :
    printf -v out '%02d.png' "$n"
    dev exec-out screencap -p > "$out"
    printf 'PNG: %s\n' "$out"; n=$((n+1))
  }
  launch; n=1; sleep 3; snap
  while read -r act a b c d; do
    case "$act" in
      quit) break ;;
      tap) [[ $a:$b =~ ^[0-9]+:[0-9]+$ ]] || continue; dev shell input tap "$a" "$b" ;;
      swipe) [[ $a:$b:$c:$d =~ ^[0-9]+:[0-9]+:[0-9]+:[0-9]+$ ]] || continue; dev shell input swipe "$a" "$b" "$c" "$d" 400 ;;
      text) [[ $a =~ ^[A-Za-z0-9_]{1,60}$ && -z $b ]] || continue; dev shell input text "$a" ;;
      back) dev shell input keyevent KEYCODE_BACK ;;
      stats)
        dev shell dumpsys meminfo kz.bagyt.mobile | grep -E 'TOTAL PSS|TOTAL RSS|TOTAL SWAP|MEMINFO in pid' || :
        dev logcat -b crash -d -t 200 | grep -E 'FATAL EXCEPTION|Process: kz.bagyt.mobile|Caused by:' | tail -12 || :
        dev logcat -d -t 400 | grep -E 'chromium.*(Uncaught|TypeError|Error:|SyntaxError)' | tail -5 || :
        continue ;;
      landscape) dev shell wm user-rotation lock 1 ;;
      portrait) dev shell wm user-rotation lock 0 ;;
      restart) dev shell am force-stop kz.bagyt.mobile; launch; sleep 2 ;;
      snapshot)
        db=$(dev shell run-as kz.bagyt.mobile find . -name guest.sqlite)
        [[ "$db" =~ ^\./[a-zA-Z0-9_./-]+/guest.sqlite$ ]] || { echo 'No uniquely identified guest database'; continue; }
        dev exec-out run-as kz.bagyt.mobile cat "$db" | python3 -IB -c '
import hashlib,sqlite3,sys
data=sys.stdin.buffer.read()
if not data.startswith(b"SQLite format 3\0"): sys.exit("No project database")
c=sqlite3.connect(":memory:")
c.deserialize(data)
print("integrity_check",c.execute("pragma integrity_check").fetchone())
for table in ("draft","shelf"):
    for revision,body in c.execute("select generation,document from "+table+" order by generation"):
        print(table,revision,hashlib.sha256(body.encode()).hexdigest())
' || echo 'Could not verify database'; continue ;;
      snap) ;;
      *) echo 'snap | tap X Y | swipe X Y X Y | text ASCII_TOKEN | back | landscape | portrait | restart | snapshot | stats | quit'; continue ;;
    esac
    snap
  done
  exit
fi

cd "$(dirname "$0")/.."
ready() {
  awk '/^MemAvailable:/ {mem=$2/1024} /^full/ {psi=$2}
    END {print "MiB",mem,psi; if (mem < 4352 || psi != "avg10=0.00") exit 75}' /proc/meminfo /proc/pressure/memory
  if ps -eo comm= | grep -E '^(rustc|cargo|gradle|ninja|emulator|qemu-system|java)'; then exit 75; fi
}
if [[ $# == 0 ]]; then
  ready; sleep 4; ready
  exec systemd-run --user --scope --expand-environment=no --unit=bagyt-android-qa.scope \
    -p MemoryHigh=2560M -p MemoryMax=2816M -p MemorySwapMax=0 \
    timeout -k 6 420 nice -n 12 bash scripts/android-smoke.sh --scope
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $# == 1 && $1 == --scope && $cg == */bagyt-android-qa.scope &&
   $(<"$cg/memory.max") == 2952790016 && $(<"$cg/memory.swap.max") == 0 ]] || exit 75
apk="$PWD/apps/mobile/src-tauri/gen/android/app/build/outputs/apk/x86_64/debug/app-x86_64-debug.apk"
sdk=${BAGYT_EMULATOR_SDK:-$HOME/Android/Sdk}
img=system-images/android-33/default/x86_64
[[ -x $sdk/emulator/emulator && -r .cache/android/sdk/$img/system.img && -c /dev/kvm &&
   -d .cache/android && ! -L .cache && ! -L .cache/android && -f $apk && ! -L $apk ]] || exit 66
[[ $(df -Pk . | tail -1 | awk '{print $4}') -gt 6291456 ]] || exit 75
root=$PWD/.cache/android
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk ANDROID_HOME="$root/sdk" NDK_HOME="$root/sdk/ndk/30.0.16248370"
export PATH="$JAVA_HOME/bin:$PATH"
export HOME="$root/home" TMPDIR="$root/tmp" JAVA_TOOL_OPTIONS="-Duser.home=$root/home -XX:ActiveProcessorCount=2"
expected=${BAGYT_APK_SHA256:-}
[[ $expected =~ ^[0-9a-f]{64}$ ]] || { echo 'HOLD: set BAGYT_APK_SHA256 to the exact inspected build digest'; exit 64; }
node apps/mobile/apk-policy.mjs "$apk" x86_64 "$expected"
ready
qa=$(mktemp -d "$root/avd.XXXXXX")
printf 'Isolated QA: %s\n' "$qa"
# Watch only this test; preserve host headroom and stop on sustained pressure.
(
  while sleep 4; do
    if ! awk '/^MemAvailable:/{m=$2} /^full /{split($2,a,"=")} END{
      if (m<1572864 || a[2]+0>0.50) {print "MemAvailable KiB",m,"full avg10",a[2]; exit 1}
    }' /proc/meminfo /proc/pressure/memory; then
      echo 'HOLD: memory pressure' >&2; kill -TERM "$$"; break
    fi
  done
) </dev/null &
watcher=$!
finish() {
  kill "$watcher" 2>/dev/null || :
  echo "peak=$(cat "$cg/memory.peak")"; cat "$cg/memory.events.local"
}
trap finish EXIT
bwrap --die-with-parent --new-session --unshare-pid --unshare-net --unshare-ipc --clearenv \
  --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib /lib64 \
  --ro-bind /etc/ld.so.cache /etc/ld.so.cache --ro-bind /sys/devices/system/cpu /sys/devices/system/cpu \
  --proc /proc --dev /dev --dev-bind /dev/kvm /dev/kvm --tmpfs /tmp --tmpfs /run \
  --ro-bind "$sdk/emulator" /sdk/emulator --ro-bind "$root/sdk/$img" "/sdk/$img" \
  --ro-bind "$root/sdk/platform-tools" /sdk/platform-tools --ro-bind "$apk" /client.apk \
  --ro-bind "$PWD/scripts/android-smoke.sh" /smoke.sh --bind "$qa" /qa --chdir /qa \
  --setenv PATH /usr/bin:/sdk/emulator:/sdk/platform-tools --setenv ANDROID_HOME /sdk \
  --setenv BAGYT_APK_SHA256 "$expected" \
  /usr/bin/bash /smoke.sh --guest
