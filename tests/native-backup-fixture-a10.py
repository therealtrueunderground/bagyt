import hashlib
import json
from pathlib import Path
import sqlite3
import sys

mode = sys.argv[1]
out = Path(sys.argv[2]).resolve(strict=True)
assert out.name.startswith("run.") and ".cache" in out.parts
guest = out / "data/kz.bagyt.desktop/guest"
db = guest / "guest.sqlite"
stamp = "a" * 32
title = "Частный тест старой SQLite"
document = (
    '{"v":1,"id":"qa-older-work","title":"' + title
    + '","room":{"width":460,"depth":330},"items":[{"id":"qa-table","kind":"table",'
    + '"label":"Стол для проверки","x":0,"y":0,"width":80,"depth":140}],'
    + '"extensions":{"next":{"x":1.00000000000000000001}}}'
)
if mode == "seed":
    assert not guest.exists()
    guest.mkdir(parents=True, mode=0o700)
    with sqlite3.connect(db) as conn:
        conn.execute(
            "CREATE TABLE draft (stamp TEXT NOT NULL,generation INTEGER PRIMARY KEY,document TEXT NOT NULL) STRICT"
        )
        conn.execute("PRAGMA user_version=1")
        conn.execute("INSERT INTO draft VALUES(?1,8,?2)", (stamp, document))
    (out / "legacy-private-fixture.json").write_text(document)
elif mode == "verify":
    backups = list((guest / "migration-backups").glob("guest-before-v2-*.sqlite"))
    assert len(backups) == 1
    info = {}
    for label, f, expected in [("pre_upgrade_backup", backups[0], 1), ("active_database", db, 2)]:
        with sqlite3.connect(f.as_uri() + "?mode=ro", uri=True) as conn:
            assert conn.execute("PRAGMA user_version").fetchone()[0] == expected
            assert conn.execute("PRAGMA quick_check").fetchone()[0] == "ok"
            token, before = conn.execute("SELECT stamp, document FROM draft WHERE generation=8").fetchone()
            assert (token, before) == (stamp, document) and (out / "legacy-private-fixture.json").read_text() == before
            info[label] = {"userVersion": expected, "integrity": "ok",
                "legacyRevision": 8, "legacySha": hashlib.sha256(before.encode()).hexdigest()}
    assert (out / "00b-legacy-authored-project-opened.png").stat().st_size > 0
    (out / "migration-backup-result.json").write_text(json.dumps({
        "syntheticProfile": True, "realNativeUI": True, "legacyRecordByteExact": True,
        "preservedStandalonePreviousSchema": True, **info
    }, ensure_ascii=False, indent=2))
else:
    raise ValueError(mode)
