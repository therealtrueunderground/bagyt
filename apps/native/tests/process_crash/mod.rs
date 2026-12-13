//! Kill only our own fixture writer, never an installed application. The reader
//! pins SQLite's DELETE journal before commit; this is not a power-cut test.
use crate::store::{read_slot, write_slot};
use rusqlite::Connection;
use std::process::Command;
use std::time::{Duration, Instant};

const SLOT: &str = "project:01234567-0123-4123-8123-012345678901";
const SAMPLE: &str = r#"{"v":1,"id":"test","title":"Оқу","room":{"width":460,"depth":330},"items":[],"extensions":{"precise":{"x":1.00000000000000000001}}}"#;
const CHILD: &str = "BAGYT_TEST_INTERRUPTED_WRITER";

#[test]
fn interrupted_ninth_save_preserves_both_projects() {
    if std::env::var_os(CHILD).is_some() {
        let path = std::env::current_dir().unwrap();
        assert!(path
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("bagyt-crash-"));
        assert!(path.join("guest.sqlite").is_file());
        let (token, document) = read_slot(&path, SLOT, None).unwrap().unwrap();
        assert_eq!(token.0, 8);
        assert_eq!(document, SAMPLE.replace("Оқу", "Оқу 8"));
        write_slot(&path, SLOT, Some(token), &SAMPLE.replace("Оқу", "Оқу 9")).unwrap();
        return;
    }

    let dir = tempfile::Builder::new()
        .prefix("bagyt-crash-")
        .tempdir()
        .unwrap();
    let path = dir.path();
    let legacy = write_slot(path, "workspace", None, SAMPLE).unwrap();
    let mut saved = Vec::new();
    let mut head = None;
    for i in 1..=8 {
        let text = SAMPLE.replace("Оқу", &format!("Оқу {i}"));
        let token = write_slot(path, SLOT, head, &text).unwrap();
        head = Some(token.clone());
        saved.push((token, text));
    }
    let db = Connection::open(path.join("guest.sqlite")).unwrap();
    db.execute_batch("PRAGMA journal_mode=DELETE; BEGIN; SELECT count(*) FROM shelf;")
        .unwrap();
    let journal = path.join("guest.sqlite-journal");
    assert!(!journal.exists());
    let mut writer = Command::new(std::env::current_exe().unwrap());
    writer.current_dir(path).env(CHILD, "1").args([
        "--exact",
        "process_crash::interrupted_ninth_save_preserves_both_projects",
        "--test-threads=1",
        "--quiet",
    ]);
    let mut child = writer.spawn().unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let mut modified = false;
    while Instant::now() < deadline {
        assert!(
            child.try_wait().unwrap().is_none(),
            "writer exited before the kill"
        );
        if journal.metadata().is_ok_and(|meta| meta.len() > 512) {
            modified = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    child.kill().unwrap();
    assert!(!child.wait().unwrap().success());
    assert!(modified, "never observed an active rollback journal");
    db.execute_batch("ROLLBACK").unwrap();
    drop(db);
    for (i, snapshot) in saved.iter().enumerate() {
        assert_eq!(
            read_slot(path, SLOT, Some(i as u32 + 1)),
            Ok(Some(snapshot.clone()))
        );
    }
    assert_eq!(read_slot(path, SLOT, Some(9)), Ok(None));
    assert_eq!(
        read_slot(path, "workspace", None),
        Ok(Some((legacy, SAMPLE.into())))
    );
    // Now let that exact operation commit. It must discard only revision 1.
    assert!(writer.status().unwrap().success());
    assert_eq!(read_slot(path, SLOT, Some(1)), Ok(None));
    for (i, snapshot) in saved.into_iter().enumerate().skip(1) {
        assert_eq!(
            read_slot(path, SLOT, Some(i as u32 + 1)),
            Ok(Some(snapshot))
        );
    }
    assert_eq!(
        read_slot(path, SLOT, None).unwrap().unwrap().1,
        SAMPLE.replace("Оқу", "Оқу 9")
    );
}
