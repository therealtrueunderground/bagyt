#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --inside ]]; then
  bash apps/native/arch-build.sh --probe
  exec systemd-run --user --scope --unit=bagyt-reader-capacity-a10.scope     -p CPUQuota=170% -p MemoryHigh=870M -p MemoryMax=1340M -p MemorySwapMax=0 timeout -k 5 130     unshare --user --map-root-user --mount --propagation private bash "$0" --inside
fi
cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
[[ $cg == */bagyt-reader-capacity-a10.scope && $(<"$cg/memory.max") == 1405091840 && $(<"$cg/memory.swap.max") == 0 ]]
base="$PWD/.cache/qa-1712-a10/reading-commit-proof/physical"
mkdir -p "$base"
out=$(mktemp -d "$base/run.XXXXXX")
mkdir "$out"/{profile,evidence}
mount -t tmpfs -o size=64M,mode=0700,nosuid,nodev,noexec bagyt-chromium-qa "$out/profile"
[[ "$(findmnt -n -o SOURCE --mountpoint "$out/profile")" == bagyt-chromium-qa ]]
findmnt -n -o SOURCE,FSTYPE,OPTIONS --mountpoint "$out/profile" >"$out/evidence/mount.txt"
trap 'cat "$cg/memory.peak" "$cg/memory.events.local" > "$out/evidence/memory.txt"' EXIT
echo "$out/evidence"
BAGYT_READER_PRIVATE_PROFILE="$out/profile" BAGYT_EVIDENCE="$out/evidence"  node tests/reading-local-recovery-qa.cjs >"$out/evidence/actions.log" 2>&1
