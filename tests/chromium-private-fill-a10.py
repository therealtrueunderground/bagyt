"""Fill one tester-owned tmpfs, never a real Chrome profile or user volume."""
import errno
import json
import os
from pathlib import Path
import sys

p = Path(sys.argv[1]).resolve(strict=True)
assert p.name == "profile" and p.parent.name.startswith("run.") and ".cache" in p.parts
assert p.is_mount() and "bagyt-chromium-qa" in Path("/proc/self/mountinfo").read_text()
disk = os.statvfs(p)
available, capacity = disk.f_bavail * disk.f_frsize, disk.f_blocks * disk.f_frsize
assert 0 < available <= capacity <= 64 * 1024 * 1024
pad, sentinel = p / "test-capacity-fill", p / "test-capacity-proof"
try:
    with pad.open("xb") as f:
        os.posix_fallocate(f.fileno(), 0, available)
    try:
        with sentinel.open("xb", buffering=0) as f:
            f.write(b"probe")
    except OSError as e:
        assert e.errno == errno.ENOSPC, e
    else:
        raise AssertionError("The synthetic browser filesystem was not full")
    remaining = os.statvfs(p).f_bavail * disk.f_frsize
    assert remaining == 0
    print(json.dumps({"capacity": capacity, "initialFree": available, "remaining": remaining, "kernelErrno": errno.ENOSPC}), flush=True)
    sys.stdin.readline()
finally:
    sentinel.unlink(missing_ok=True)
    pad.unlink(missing_ok=True)
