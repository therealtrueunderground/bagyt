#!/usr/bin/env bash
# Conservative Arch desktop build. No flag: inspect only, no systemd unit.
set -euo pipefail
cd "$(dirname "$0")/../.."
export LC_ALL=C
if (( $# > 1 )); then echo 'usage: bash apps/native/arch-build.sh [--build]' >&2; exit 64; fi
mode=${1:---probe}
case $mode in
    --probe|--build|--inside) ;;
    *) echo 'usage: bash apps/native/arch-build.sh [--build]' >&2; exit 64 ;;
esac

# Check twice: before starting the unit and again inside it. PSI is in percent.
awk '
    $1 == "MemAvailable:" && $2 ~ /^[0-9]+$/ && $3 == "kB" { ram = $2 }
    $1 == "SwapFree:" { swap = $2 }
    $1 == "full" && $2 ~ /^avg10=[0-9]+[.][0-9]+$/ { full = substr($2, 7); found = 1 }
    END {
        printf "MemAvailable = %d MiB, SwapFree = %d MiB, PSI memory full avg10 = %s%%\n", ram/1024, swap/1024, full
        if (ram < 3072*1024 || !found || full+0 > 0) {
            print "HOLD: need >=3072 MiB available and full avg10=0; no compiler started." > "/dev/stderr"
            exit 75
        }
    }
' /proc/meminfo /proc/pressure/memory

[[ $mode != --probe ]] || exit 0
if [[ $mode == --build ]]; then
    exec systemd-run --user --scope --unit=bagyt-gtk.scope \
        -p MemoryHigh=1408M -p MemoryMax=1536M -p MemorySwapMax=0 \
        bash "$PWD/apps/native/arch-build.sh" --inside
fi

# Never fall back to an unrestricted process if user cgroups are unsupported.
scope=/sys/fs/cgroup$(awk -F: '$1 == 0 {print $3}' /proc/self/cgroup)
if [[ $scope != */bagyt-gtk.scope || $(<"$scope/memory.high") != 1476395008 ||
      $(<"$scope/memory.max") != 1610612736 || $(<"$scope/memory.swap.max") != 0 ]]; then
    echo 'HOLD: memory limits not confirmed.' >&2; exit 75
fi
[[ -s apps/desktop/dist/index.html ]] || { echo 'Build @bagyt/desktop assets first.' >&2; exit 66; }
pkg-config --exists gtk+-3.0 webkit2gtk-4.1
export CARGO_HOME="$PWD/.cache/cargo" CARGO_TARGET_DIR="$PWD/target" TMPDIR="$PWD/target"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=1
[[ -d $CARGO_HOME && -d $TMPDIR ]] || { echo 'Need project Cargo cache and target/.' >&2; exit 66; }
trap 'echo "Scope peak (bytes): $(cat "$scope/memory.peak")"; cat "$scope/memory.events.local"' EXIT
timeout -k 5 180 nice -n 10 cargo build --frozen --features custom-protocol \
    -p bagyt-desktop --config profile.dev.package.gtk.debug=0 -j1
