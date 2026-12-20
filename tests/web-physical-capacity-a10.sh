#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --inside ]]; then
  bash apps/native/arch-build.sh --probe
  exec systemd-run --user --scope --unit=bagyt-chromium-capacity-a10.scope \
    -p MemoryHigh=768M -p MemoryMax=1G -p MemorySwapMax=0 timeout -k 5 120 \
    unshare --user --map-root-user --mount --propagation private bash "$0" --inside
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */bagyt-chromium-capacity-a10.scope && $(<"$cg/memory.max") == 1073741824 && $(<"$cg/memory.swap.max") == 0 ]]
base="$PWD/.cache/qa-1712-a10/store/browser-physical"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
mkdir "$out"/{profile,evidence}
mount -t tmpfs -o size=64M,mode=0700,nosuid,nodev,noexec bagyt-chromium-qa "$out/profile"
[[ "$(findmnt -n -o SOURCE --mountpoint "$out/profile")" == bagyt-chromium-qa ]]
findmnt -n -o SOURCE,FSTYPE,OPTIONS --mountpoint "$out/profile" >"$out/evidence/mount.txt"
trap 'cat "$cg/memory.peak" "$cg/memory.events.local" > "$out/evidence/memory.txt"' EXIT
echo "$out/evidence"
BAGYT_TEST_FULL_BROWSER_PROFILE="$out/profile" BAGYT_EVIDENCE="$out/evidence" \
 node tests/web-project-quota-a10.cjs >"$out/evidence/actions.log" 2>&1
