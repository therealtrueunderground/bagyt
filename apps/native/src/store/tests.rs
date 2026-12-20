use super::*;
use tempfile::tempdir;

fn read(dir: &Path, revision: Option<u32>) -> Result<Option<Snapshot>> {
    read_slot(dir, LEGACY, revision)
}

fn write(dir: &Path, expected: Option<Token>, document: &str) -> Result<Token> {
    write_slot(dir, LEGACY, expected, document)
}

const SAMPLE: &str = r#"{"v":1,"id":"test","title":"Оқу","room":{"width":460,"depth":330},"items":[{"id":"table1","kind":"table","label":"Үстел","x":0,"y":0,"width":80,"depth":140}],"extensions":{"next":{"x":1.00000000000000000001}}}"#;

#[test]
fn plan_floor_covering_reopens_as_exact_opaque_extension() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    let text = SAMPLE.replace(
        r#""next":"#,
        r#""plan-rugs-v1":[{"kind":"rug","id":"r","label":"Кілем","width":180,"depth":150,"x":0,"y":0}],"next":"#,
    );
    let second = write(path, Some(first.clone()), &text).unwrap();
    assert_eq!(read(path, None), Ok(Some((second, text))));
    assert_eq!(read(path, Some(1)), Ok(Some((first, SAMPLE.into()))));
}

#[test]
fn tool_document_has_no_room_and_does_not_rewrite_legacy_revisions() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    let text = r#"{"v":2,"id":"guide","title":"Әңгіме","extensions":{"bagyt-work-kind-v1":"guide","audio-guide-v1":{"v":1},"next":{"n":9007199254740993}}}"#;
    assert_eq!(write(path, Some(first.clone()), text), Err("conflict"));
    let second = write_slot(path, A, None, text).unwrap();
    assert_eq!(
        write_slot(path, A, Some(second.clone()), SAMPLE),
        Err("conflict")
    );
    assert_eq!(read(path, None), Ok(Some((first, SAMPLE.into()))));
    for wrong in [
        text.replace("\"v\":2", "\"v\":1"),
        text.replace("\"v\":2", "\"v\":3"),
        text.replace("\"v\":2", "\"v\":2,\"items\":[]"),
        text.replace("\"v\":2", "\"v\":2,\"room\":null"),
        text.replace("\"next\":", "\"next\":1,\"next\":"),
        text.replace("\"next\"", "\"constructor\""),
        r#"{"v":2,"id":"guide","title":"Әңгіме"}"#.into(),
    ] {
        assert_eq!(
            write_slot(path, A, Some(second.clone()), &wrong),
            Err("invalid")
        );
    }
    assert_eq!(read_slot(path, A, None), Ok(Some((second, text.into()))));
}

#[test]
fn opens_empty_then_reopens_exact_bytes() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    assert_eq!(read(path, None), Ok(None));
    let first = write(path, None, SAMPLE).unwrap();
    assert_eq!(first.0, 1);
    assert_eq!(read(path, None), Ok(Some((first.clone(), SAMPLE.into()))));
    assert_eq!(write(path, None, SAMPLE), Err("conflict"));
    let edited = SAMPLE.replace("Оқу", "Изучение");
    let next = write(path, Some(first.clone()), &edited).unwrap();
    assert_eq!(next.0, 2);
    assert_eq!(write(path, Some(first.clone()), SAMPLE), Err("conflict"));
    assert_eq!(read(path, None), Ok(Some((next, edited))));
}

#[test]
fn rejects_broken_input_without_overwriting() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    for invalid in [
        SAMPLE.replace("\"v\":1", "\"v\":2"),
        SAMPLE.replace("\"v\":1", "\"v\":1,\"v\":1"),
        SAMPLE.replace("\"width\":80", "\"width\":461"),
        SAMPLE.replace("\"width\":80", "\"width\":4294967295"),
        SAMPLE.replace("Оқу", "   "),
        SAMPLE.replace("next", "__proto__"),
        SAMPLE.replace("\"next\":{", "\"next\":{\"x\":2,"),
        "{}".into(),
    ] {
        assert_eq!(write(path, Some(first.clone()), &invalid), Err("invalid"));
    }
    assert_eq!(
        write(path, Some(first.clone()), &"қ".repeat(524_289)),
        Err("oversize")
    );
    assert_eq!(read(path, None), Ok(Some((first.clone(), SAMPLE.into()))));
}

#[test]
fn write_fault_preserves_the_committed_version() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    open(path)
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER fail_write AFTER INSERT ON draft
             BEGIN SELECT RAISE(ABORT, 'test'); END;",
        )
        .unwrap();
    assert_eq!(
        write(path, Some(first.clone()), &SAMPLE.replace("Оқу", "Test")),
        Err("storage")
    );
    assert_eq!(read(path, None), Ok(Some((first.clone(), SAMPLE.into()))));
}

#[test]
fn unsupported_storage_or_damaged_file_is_not_reinitialized() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    open(path)
        .unwrap()
        .execute_batch("PRAGMA user_version=3")
        .unwrap();
    assert_eq!(read(path, None), Err("unsupported_storage"));
    assert_eq!(
        write(path, Some(first.clone()), SAMPLE),
        Err("unsupported_storage")
    );
    let file = path.join("guest.sqlite");
    std::fs::write(&file, b"not SQLite").unwrap();
    assert!(read(path, None).is_err());
    assert!(write(path, None, SAMPLE).is_err());
    assert_eq!(std::fs::read(file).unwrap(), b"not SQLite");
}

#[test]
fn simultaneous_writers_do_not_lose_updates_silently() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    std::thread::scope(|scope| {
        let a = scope.spawn(|| write(path, Some(first.clone()), &SAMPLE.replace("Оқу", "A")));
        let second = scope.spawn(|| write(path, Some(first.clone()), &SAMPLE.replace("Оқу", "B")));
        let results = [a.join().unwrap(), second.join().unwrap()];
        assert!(results.iter().any(|r| matches!(r, Ok((2, _)))));
        assert!(results.contains(&Err("conflict")));
    });
    assert_eq!(read(path, None).unwrap().unwrap().0 .0, 2);
}

#[test]
fn snapshots_are_bounded_and_replaced_database_does_not_match_a_stale_stamp() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write(path, None, SAMPLE).unwrap();
    assert_eq!(
        write(path, Some((1, String::new())), SAMPLE),
        Err("conflict")
    );
    let mut token = first;
    for _ in 2..=10 {
        token = write(path, Some(token), SAMPLE).unwrap();
    }
    assert_eq!(read(path, Some(2)), Ok(None));
    assert_eq!(read(path, Some(3)).unwrap().unwrap().0 .0, 3);
    assert_eq!(read(path, None).unwrap().unwrap().0, token);
}

const A: &str = "project:6c132267-d063-4604-a099-a42bb62f55a0";
const B: &str = "project:60ed1734-94af-40d2-9401-037e61ecf3de";

#[test]
fn migration_preserves_legacy_bytes_tokens_and_independent_retention() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let legacy = Connection::open(path.join("guest.sqlite")).unwrap();
    legacy
        .execute_batch(
            "CREATE TABLE draft (stamp TEXT NOT NULL, generation INTEGER PRIMARY KEY,
          document TEXT NOT NULL) STRICT; PRAGMA user_version=1;",
        )
        .unwrap();
    let mut originals = Vec::new();
    for n in 4..=11 {
        let token = (n, format!("{n:032x}"));
        let raw = SAMPLE.replace("Оқу", &format!("Оқу {n}"));
        legacy
            .execute(
                "INSERT INTO draft VALUES(?1,?2,?3)",
                params![token.1, n, raw],
            )
            .unwrap();
        originals.push((token, raw));
    }
    drop(legacy);
    assert_eq!(
        list(path, false).unwrap(),
        vec![(
            LEGACY.into(),
            Some("Оқу 11".into()),
            11,
            format!("{:032x}", 11),
            false
        )]
    );
    assert_eq!(version(&open(path).unwrap()), Ok(2));
    let backups: Vec<_> = std::fs::read_dir(path.join("migration-backups"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    assert_eq!(backups.len(), 1);
    assert!(backups[0]
        .file_name()
        .unwrap()
        .to_string_lossy()
        .ends_with(".sqlite"));
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(
            backups[0].metadata().unwrap().permissions().mode() & 0o777,
            0o600
        );
    }
    let standalone =
        Connection::open_with_flags(&backups[0], OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
    assert_eq!(version(&standalone), Ok(1));
    let contents: Vec<(Token, String)> = standalone
        .prepare("SELECT generation, stamp, document FROM draft ORDER BY generation")
        .unwrap()
        .query_map([], |row| Ok(((row.get(0)?, row.get(1)?), row.get(2)?)))
        .unwrap()
        .collect::<std::result::Result<_, _>>()
        .unwrap();
    assert_eq!(contents, originals);
    assert!(standalone.prepare("SELECT * FROM shelf").is_err());
    let mut token_a = write_slot(path, A, None, SAMPLE).unwrap();
    let token_b = write_slot(path, B, None, SAMPLE).unwrap();
    assert_eq!(write_slot(path, B, None, SAMPLE), Err("conflict"));
    assert_eq!(
        write_slot(path, A, Some(token_b.clone()), SAMPLE),
        Err("conflict")
    );
    for n in 2..=11 {
        token_a = write_slot(
            path,
            A,
            Some(token_a),
            &SAMPLE.replace("Оқу", &format!("A {n}")),
        )
        .unwrap();
    }
    assert_eq!(read_slot(path, A, Some(3)), Ok(None));
    assert_eq!(
        read_slot(path, A, Some(4)).unwrap().unwrap().1,
        SAMPLE.replace("Оқу", "A 4")
    );
    assert_eq!(read_slot(path, B, None), Ok(Some((token_b, SAMPLE.into()))));
    let entries = list(path, false).unwrap();
    assert_eq!(entries.len(), 3);
    assert!(entries.contains(&(A.into(), Some("A 11".into()), 11, token_a.1, false)));
    for (token, raw) in originals {
        assert_eq!(read(path, Some(token.0)), Ok(Some((token, raw))));
    }
}

#[test]
fn unreadable_project_is_isolated_and_rollback_cannot_prune_a_neighbor() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let first = write_slot(path, A, None, SAMPLE).unwrap();
    let second = write_slot(path, B, None, SAMPLE).unwrap();
    let db = open(path).unwrap();
    db.execute("UPDATE shelf SET document = '{}' WHERE slot = ?1", [A])
        .unwrap();
    let entries = list(path, false).unwrap();
    assert!(entries.contains(&(A.into(), None, 1, first.1.clone(), false)));
    assert!(entries.contains(&(B.into(), Some("Оқу".into()), 1, second.1.clone(), false)));
    assert_eq!(read_slot(path, A, None), Err("invalid"));
    assert_eq!(write_slot(path, A, Some(first), SAMPLE), Err("invalid"));
    db.execute_batch(
        "CREATE TRIGGER fail_shelf AFTER INSERT ON shelf
         BEGIN SELECT RAISE(ABORT, 'test'); END;",
    )
    .unwrap();
    assert_eq!(
        write_slot(path, B, Some(second.clone()), SAMPLE),
        Err("storage")
    );
    assert_eq!(read_slot(path, B, None), Ok(Some((second, SAMPLE.into()))));
    assert_eq!(list(path, false).unwrap(), entries);
}

#[test]
fn unknown_slots_rejected_before_access_and_migration_rolls_back_on_conflict() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    for invalid in [
        "",
        "other",
        "project:",
        "project:6c132267-d063-4604-0099-a42bb62f55a0",
    ] {
        assert_eq!(read_slot(path, invalid, None), Err("invalid_slot"));
        assert_eq!(write_slot(path, invalid, None, SAMPLE), Err("invalid_slot"));
    }
    assert!(!path.join("guest.sqlite").exists());
    let v1 = Connection::open(path.join("guest.sqlite")).unwrap();
    v1.execute_batch(
        "CREATE TABLE draft (stamp TEXT NOT NULL, generation INTEGER PRIMARY KEY, document TEXT NOT NULL) STRICT;
         CREATE TABLE shelf (unrelated TEXT); PRAGMA user_version=1;",
    ).unwrap();
    v1.execute(
        "INSERT INTO draft VALUES (hex(randomblob(16)),1,?1)",
        [SAMPLE],
    )
    .unwrap();
    assert_eq!(list(path, false), Err("storage"));
    assert_eq!(version(&v1), Ok(1));
    assert_eq!(
        v1.query_row("SELECT document FROM draft", [], |r| r.get::<_, String>(0))
            .unwrap(),
        SAMPLE
    );
}

fn listed_token(path: &Path, slot: &str, trashed: bool) -> Token {
    let row = list(path, true)
        .unwrap()
        .into_iter()
        .find(|e| e.0 == slot)
        .unwrap();
    assert_eq!(row.4, trashed);
    (row.2, row.3)
}

#[test]
fn trash_is_private_to_old_v2_preserves_bytes_and_blocks_stale_writers() {
    for slot in [A, LEGACY] {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let other = write_slot(path, B, None, SAMPLE).unwrap();
        let mut original = Vec::new();
        let mut expected = None;
        for i in 1..=9 {
            let raw = SAMPLE.replace("Оқу", &format!("Оқу {i}"));
            let token = write_slot(path, slot, expected, &raw).unwrap();
            expected = Some(token.clone());
            original.push((token, raw));
        }
        let head = expected.unwrap();
        assert_eq!(
            set_trash(path, slot, head.clone(), "wrong", true),
            Err("conflict")
        );
        assert_eq!(
            set_trash(path, slot, original[6].0.clone(), "Оқу 9", true),
            Err("conflict")
        );
        set_trash(path, slot, head.clone(), "Оқу 9", true).unwrap();
        let hidden = listed_token(path, slot, true);
        assert_eq!(hidden.0, head.0);
        assert_ne!(hidden.1, head.1);
        assert_eq!(
            list(path, false).unwrap(),
            vec![(B.into(), Some("Оқу".into()), 1, other.1.clone(), false)]
        );
        assert_eq!(read_slot(path, slot, None), Err("trashed"));
        assert_eq!(read_slot(path, slot, Some(3)), Err("trashed"));
        assert_eq!(read_slot(path, &trash_key(slot), None), Err("invalid_slot"));
        assert_eq!(write_slot(path, slot, None, SAMPLE), Err("conflict"));
        assert_eq!(
            write_slot(path, slot, Some(head.clone()), SAMPLE),
            Err("conflict")
        );
        assert_eq!(
            set_trash(path, slot, head.clone(), "Оқу 9", false),
            Err("conflict")
        );

        // Bypass the new app-level guard: these are the old v2 reads and
        // generation-1 INSERT. A previous client has no access to hidden keys.
        let old = open(path).unwrap();
        assert_eq!(version(&old), Ok(2));
        assert!(!valid_slot(&trash_key(slot)));
        for revision in [None, Some(2), Some(9)] {
            assert!(snapshot(&old, slot, revision).unwrap().is_none());
        }
        let old_insert = if slot == LEGACY {
            old.execute(
                "INSERT INTO draft (stamp,generation,document) VALUES (hex(randomblob(16)),1,?1)",
                [SAMPLE],
            )
        } else {
            old.execute(
                "INSERT INTO shelf (slot,stamp,generation,document) VALUES (?1,hex(randomblob(16)),1,?2)",
                params![slot,SAMPLE],
            )
        };
        assert_eq!(
            old_insert.unwrap_err().sqlite_error_code(),
            Some(rusqlite::ErrorCode::ConstraintViolation)
        );
        drop(old);
        let refreshed = write_slot(path, B, Some(other), SAMPLE).unwrap();
        set_trash(path, slot, hidden.clone(), "Оқу 9", false).unwrap();
        let live = listed_token(path, slot, false);
        assert_ne!(live.1, hidden.1);
        assert_ne!(live.1, head.1);
        assert_eq!(
            set_trash(path, slot, head.clone(), "Оқу 9", true),
            Err("conflict")
        );
        assert_eq!(write_slot(path, slot, Some(head), SAMPLE), Err("conflict"));
        assert_eq!(read_slot(path, slot, Some(1)), Ok(None));
        for (token, raw) in original.into_iter().skip(1) {
            let actual = read_slot(path, slot, Some(token.0)).unwrap().unwrap();
            assert_eq!(actual.0, if token.0 == 9 { live.clone() } else { token });
            assert_eq!(actual.1.as_bytes(), raw.as_bytes());
        }
        set_trash(path, slot, live, "Оқу 9", true).unwrap();
        assert_eq!(
            set_trash(path, slot, hidden, "Оқу 9", false),
            Err("conflict")
        );
        let current = listed_token(path, slot, true);
        set_trash(path, slot, current, "Оқу 9", false).unwrap();
        let restored = listed_token(path, slot, false);
        assert_eq!(
            write_slot(path, slot, Some(restored), SAMPLE).unwrap().0,
            10
        );
        assert_eq!(
            read_slot(path, B, None),
            Ok(Some((refreshed, SAMPLE.into())))
        );
    }
}

#[test]
fn trash_and_restore_are_atomic_when_the_head_update_fails() {
    for slot in [A, LEGACY] {
        let dir = tempdir().unwrap();
        let path = dir.path();
        for trashed in [true, false] {
            assert_eq!(
                set_trash(path, slot, (1, "missing".into()), "Оқу", trashed),
                Err("conflict")
            );
        }
        let first = write_slot(path, slot, None, SAMPLE).unwrap();
        let second = write_slot(path, slot, Some(first.clone()), SAMPLE).unwrap();
        let db = open(path).unwrap();
        for trashed in [true, false] {
            let token = listed_token(path, slot, !trashed);
            let list_before = list(path, true).unwrap();
            db.execute_batch(
                "CREATE TRIGGER fail_draft_stamp AFTER UPDATE OF stamp ON draft
                 BEGIN SELECT RAISE(ABORT,'stop'); END;
                 CREATE TRIGGER fail_shelf_stamp AFTER UPDATE OF stamp ON shelf
                 BEGIN SELECT RAISE(ABORT,'stop'); END;",
            )
            .unwrap();
            assert_eq!(
                set_trash(path, slot, token.clone(), "Оқу", trashed),
                Err("storage")
            );
            assert_eq!(list(path, true).unwrap(), list_before);
            if trashed {
                assert_eq!(
                    read_slot(path, slot, None),
                    Ok(Some((second.clone(), SAMPLE.into())))
                );
            } else {
                assert_eq!(read_slot(path, slot, None), Err("trashed"));
            }
            db.execute_batch("DROP TRIGGER fail_draft_stamp; DROP TRIGGER fail_shelf_stamp;")
                .unwrap();
            set_trash(path, slot, token, "Оқу", trashed).unwrap();
        }
        assert_eq!(
            read_slot(path, slot, Some(1)),
            Ok(Some((first, SAMPLE.into())))
        );
        assert_eq!(read_slot(path, slot, None).unwrap().unwrap().1, SAMPLE);
    }
}

// Isolated, pipe-only peer for the cross-client acceptance test. This code is
// not compiled into either app, opens no ports and accepts no filesystem path.
#[test]
fn managed_guest_bridge() {
    use serde::Deserialize;
    use serde_json::{json, Value};
    use std::io::{self, BufRead, Write};

    #[derive(Deserialize)]
    #[serde(tag = "command", content = "args", deny_unknown_fields)]
    enum Command {
        #[serde(rename = "project_list")]
        List {
            #[serde(rename = "includeTrash")]
            include_trash: bool,
        },
        #[serde(rename = "project_read")]
        Read { slot: String, revision: Option<u32> },
        #[serde(rename = "project_write")]
        Write {
            slot: String,
            expected: Option<Token>,
            document: String,
        },
    }

    let dir = tempdir().unwrap();
    let path = dir.path();
    let dispatch = |line: &str| -> Result<Value> {
        match serde_json::from_str::<Command>(line).map_err(|_| "invalid")? {
            Command::List { include_trash } => Ok(json!(list(path, include_trash)?)),
            Command::Read { slot, revision } => Ok(json!(read_slot(path, &slot, revision)?)),
            Command::Write {
                slot,
                expected,
                document,
            } => Ok(json!(write_slot(path, &slot, expected, &document)?)),
        }
    };
    assert_eq!(
        dispatch(r#"{"command":"project_list","args":{"includeTrash":true}}"#),
        Ok(json!([]))
    );
    assert_eq!(
        dispatch(r#"{"command":"anything","args":{}}"#),
        Err("invalid")
    );
    if std::env::var("BAGYT_NATIVE_TEST_PIPE").as_deref() != Ok("1") {
        return;
    }
    let out = io::stdout();
    let mut writer = out.lock();
    writeln!(writer, "\n#guest ready").unwrap();
    writer.flush().unwrap();
    for line in io::stdin().lock().lines() {
        let line = line.unwrap();
        assert!(line.len() <= 7 * 1024 * 1024);
        let result = match dispatch(&line) {
            Ok(value) => json!({"value": value}),
            Err(error) => json!({"error": error}),
        };
        writeln!(writer, "#guest {result}").unwrap();
        writer.flush().unwrap();
    }
}

#[test]
fn blocked_backup_does_not_migrate_or_replace_old_data() {
    let dir = tempdir().unwrap();
    let path = dir.path();
    let legacy = Connection::open(path.join("guest.sqlite")).unwrap();
    legacy
        .execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;
        CREATE TABLE draft (stamp TEXT NOT NULL, generation INTEGER PRIMARY KEY,
        document TEXT NOT NULL) STRICT; PRAGMA user_version=1;",
        )
        .unwrap();
    let stamp = "b".repeat(32);
    legacy
        .execute("INSERT INTO draft VALUES(?1,1,?2)", params![stamp, SAMPLE])
        .unwrap();

    // A plain file occupying the dedicated destination makes backup impossible,
    // but never authorizes rewriting the database or replacing that file.
    let blocked = path.join("migration-backups");
    std::fs::write(&blocked, b"keep exact").unwrap();
    assert_eq!(list(path, false), Err("migration_backup"));
    assert_eq!(version(&legacy), Ok(1));
    let raw: String = legacy
        .query_row("SELECT document FROM draft", [], |row| row.get(0))
        .unwrap();
    assert_eq!(raw, SAMPLE);
    assert_eq!(std::fs::read(&blocked).unwrap(), b"keep exact");
    std::fs::rename(blocked, path.join("previous-owner-file")).unwrap();

    assert_eq!(list(path, false).unwrap()[0].2, 1);
    let backup = std::fs::read_dir(path.join("migration-backups"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let read = Connection::open_with_flags(backup, OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
    assert_eq!(version(&read), Ok(1));
    let copied: String = read
        .query_row("SELECT document FROM draft WHERE generation=1", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(copied, SAMPLE);
    assert_eq!(version(&legacy), Ok(2));
}
