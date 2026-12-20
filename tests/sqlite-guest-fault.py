"""Hold a real storage outage over one commit, only in an isolated QA fixture."""
import errno
import json
import os
from pathlib import Path
import stat
import sys

fixture = Path(sys.argv[1]).resolve(strict=True)
db = Path(sys.argv[2]).resolve(strict=True)
mode = sys.argv[3]
guest = db.parent
assert fixture.name.startswith("run.") and ".cache" in fixture.parts
assert db == fixture / "data/kz.bagyt.desktop/guest/guest.sqlite"
assert db.is_file() and mode in {"full", "read-only"}
dir_mode = stat.S_IMODE(guest.stat().st_mode)
db_mode = stat.S_IMODE(db.stat().st_mode)
fill = guest / "bağyt-qa-enospc-filler"
sentinel = guest / "bagyt-qa-write-probe"
allowed_failure = errno.ENOSPC if mode == "full" else errno.EACCES
proof = {"fault": mode, "fixtureOnly": True}
try:
    if mode == "full":
        assert guest.is_mount()
        assert "bagyt-store-qa" in Path("/proc/self/mountinfo").read_text()
        fs = os.statvfs(guest)
        capacity = fs.f_blocks * fs.f_frsize
        initial = fs.f_bavail * fs.f_frsize
        assert 0 < initial <= capacity <= 12 * 1024 * 1024
        with fill.open("xb") as f:
            os.posix_fallocate(f.fileno(), 0, initial)
        available = os.statvfs(guest).f_bavail * fs.f_frsize
        assert available == 0
        proof.update(capacity=capacity, availableBefore=initial, availableDuringFault=available)
    else:
        assert os.geteuid() > 0
        db.chmod(0o400)
        guest.chmod(0o500)
    try:
        if mode == "full":
            with sentinel.open("xb", buffering=0) as f:
                f.write(b"write probe")
        else:
            with db.open("r+b"):
                raise AssertionError("Database remained writable")
    except OSError as e:
        assert e.errno == allowed_failure, e
        proof["kernelErrno"] = e.errno
    else:
        raise AssertionError("The storage accepted the test write")
    print(json.dumps(proof), flush=True)
    sys.stdin.readline()
finally:
    if mode == "full":
        sentinel.unlink(missing_ok=True)
        fill.unlink(missing_ok=True)
    else:
        guest.chmod(dir_mode)
        db.chmod(db_mode)
