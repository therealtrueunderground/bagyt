use rusqlite::{
    backup::{Backup, StepResult},
    params, Connection, OpenFlags, OptionalExtension, TransactionBehavior,
};
use std::path::Path;

mod validation;

pub type Token = (u32, String);
pub type Snapshot = (Token, String);
pub type Result<T> = std::result::Result<T, &'static str>;
// Slot, title, revision, CAS stamp, in local Trash. Never returns a document.
pub type Entry = (String, Option<String>, u32, String, bool);
const LEGACY: &str = "workspace";

// Never interpret IPC keys as file names, paths, or document IDs.
fn valid_slot(slot: &str) -> bool {
    if slot == LEGACY {
        return true;
    }
    let Some(id) = slot.strip_prefix("project:") else {
        return false;
    };
    id.len() == 36
        && id.bytes().enumerate().all(|(i, b)| match i {
            8 | 13 | 18 | 23 => b == b'-',
            14 => b == b'4',
            19 => matches!(b, b'8' | b'9' | b'a' | b'b'),
            _ => b.is_ascii_digit() || (b'a'..=b'f').contains(&b),
        })
}

// Neither archived UUIDs nor the reserved nil UUID for the first document
// match valid_slot(). Even a previous v2 client cannot list an archived
// title or read an earlier generation via the original public key.
const TRASH_LEGACY: &str = "trashed:00000000-0000-0000-0000-000000000000";

fn trash_key(slot: &str) -> String {
    match slot.strip_prefix("project:") {
        Some(id) => format!("trashed:{id}"),
        None => TRASH_LEGACY.to_owned(),
    }
}

fn archived(db: &Connection, slot: &str) -> Result<bool> {
    db.query_row(
        "SELECT EXISTS(SELECT 1 FROM shelf WHERE slot = ?1)",
        [trash_key(slot)],
        |r| r.get(0),
    )
    .map_err(|_| "storage")
}

fn version(db: &Connection) -> Result<u32> {
    db.query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(|_| "storage")
}

// The caller holds BEGIN IMMEDIATE on the source until the migration commits.
// Read from a separate connection through SQLite (including committed WAL pages),
// never copy a live SQLite file with fs::copy.
fn backup_v1(dir: &Path, token: &str) -> Result<()> {
    use std::io::ErrorKind;

    let folder = dir.join("migration-backups");
    let mut builder = std::fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    if let Err(err) = builder.create(&folder) {
        if err.kind() != ErrorKind::AlreadyExists
            || !std::fs::symlink_metadata(&folder)
                .map_err(|_| "migration_backup")?
                .file_type()
                .is_dir()
        {
            return Err("migration_backup");
        }
    }
    let source =
        Connection::open_with_flags(dir.join("guest.sqlite"), OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|_| "migration_backup")?;
    source
        .busy_timeout(std::time::Duration::from_secs(2))
        .map_err(|_| "migration_backup")?;
    let temporary = tempfile::Builder::new()
        .prefix(".v1-backup-")
        .tempfile_in(&folder)
        .map_err(|_| "migration_backup")?;
    let mut destination =
        Connection::open_with_flags(temporary.path(), OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|_| "migration_backup")?;
    if !matches!(
        Backup::new(&source, &mut destination)
            .and_then(|backup| backup.step(-1))
            .map_err(|_| "migration_backup")?,
        StepResult::Done
    ) {
        return Err("migration_backup");
    }
    let integrity: String = destination
        .query_row("PRAGMA quick_check", [], |row| row.get(0))
        .map_err(|_| "migration_backup")?;
    if integrity != "ok" || version(&destination)? != 1 {
        return Err("migration_backup");
    }
    drop(destination);
    temporary
        .as_file()
        .sync_all()
        .map_err(|_| "migration_backup")?;
    temporary
        .persist_noclobber(folder.join(format!("guest-before-v2-{token}.sqlite")))
        .map_err(|_| "migration_backup")?;
    #[cfg(unix)]
    std::fs::File::open(folder)
        .and_then(|directory| directory.sync_all())
        .map_err(|_| "migration_backup")?;
    Ok(())
}

// Add a new partitioned table rather than rewriting the only copy of a guest's
// originals. A v1 writer will reject v2 instead of handling a partial shelf.
fn migrate(db: &mut Connection, dir: &Path) -> Result<()> {
    if version(db)? == 2 {
        return Ok(());
    }
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|_| "storage")?;
    match version(&tx)? {
        2 => return Ok(()), // Another connection finished while we waited.
        0 => tx
            .execute_batch(
                "CREATE TABLE draft (
               stamp TEXT NOT NULL CHECK (length(stamp) = 32),
               generation INTEGER PRIMARY KEY CHECK (generation BETWEEN 1 AND 4294967295),
               document TEXT NOT NULL CHECK (length(CAST(document AS BLOB)) <= 1048576)
             ) STRICT;",
            )
            .map_err(|_| "storage")?,
        1 => {
            tx.prepare("SELECT stamp, generation, document FROM draft LIMIT 0")
                .map_err(|_| "storage")?;
            let token: String = tx
                .query_row("SELECT lower(hex(randomblob(16)))", [], |row| row.get(0))
                .map_err(|_| "migration_backup")?;
            backup_v1(dir, &token)?;
        }
        _ => return Err("unsupported_storage"),
    }
    tx.execute_batch(
        "CREATE TABLE shelf (
           slot TEXT NOT NULL CHECK (length(slot) = 44),
           stamp TEXT NOT NULL CHECK (length(stamp) = 32),
           generation INTEGER NOT NULL CHECK (generation BETWEEN 1 AND 4294967295),
           document TEXT NOT NULL CHECK (length(CAST(document AS BLOB)) <= 1048576),
           PRIMARY KEY (slot, generation)
         ) STRICT, WITHOUT ROWID;
         PRAGMA user_version = 2;",
    )
    .map_err(|_| "storage")?;
    tx.commit().map_err(|_| "storage")
}

fn open(dir: &Path) -> Result<Connection> {
    let mut builder = std::fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder.recursive(true).create(dir).map_err(|_| "storage")?;
    let mut db = Connection::open(dir.join("guest.sqlite")).map_err(|_| "storage")?;
    db.busy_timeout(std::time::Duration::from_secs(2))
        .map_err(|_| "storage")?;
    db.execute_batch("PRAGMA trusted_schema = OFF; PRAGMA synchronous = FULL;")
        .map_err(|_| "storage")?;
    migrate(&mut db, dir)?;
    Ok(db)
}

struct Stored {
    token: Token,
    document: String,
    format: u8,
    title: String,
}

fn snapshot(db: &Connection, slot: &str, revision: Option<u32>) -> Result<Option<Stored>> {
    let row = db
        .query_row(
            "SELECT generation, stamp,
                    CASE WHEN length(CAST(document AS BLOB)) <= 1048576 THEN document END
             FROM draft
             WHERE ?1 = 'workspace' AND (?2 IS NULL OR generation = ?2)
             UNION ALL SELECT generation, stamp,
                    CASE WHEN length(CAST(document AS BLOB)) <= 1048576 THEN document END
             FROM shelf
             WHERE slot = ?1 AND (?2 IS NULL OR generation = ?2)
             ORDER BY generation DESC LIMIT 1",
            params![slot, revision],
            |r| Ok(((r.get(0)?, r.get(1)?), r.get::<_, String>(2)?)),
        )
        .optional()
        .map_err(|_| "storage")?;
    row.map(|(token, document)| {
        let (format, title) = validation::check(&document)?;
        Ok(Stored {
            token,
            document,
            format,
            title,
        })
    })
    .transpose()
}

pub fn read_slot(dir: &Path, slot: &str, revision: Option<u32>) -> Result<Option<Snapshot>> {
    if !valid_slot(slot) {
        return Err("invalid_slot");
    }
    let mut db = open(dir)?;
    let tx = db.transaction().map_err(|_| "storage")?;
    if archived(&tx, slot)? {
        return Err("trashed");
    }
    Ok(snapshot(&tx, slot, revision)?.map(|s| (s.token, s.document)))
}

pub fn list(dir: &Path, include_trash: bool) -> Result<Vec<Entry>> {
    let db = open(dir)?;
    let mut query = db
        .prepare(
            "SELECT 'workspace', generation,
                    CASE WHEN length(CAST(document AS BLOB)) <= 1048576 THEN document END, stamp
             FROM draft
             WHERE generation = (SELECT MAX(generation) FROM draft)
             UNION ALL SELECT s.slot, s.generation,
                    CASE WHEN length(CAST(s.document AS BLOB)) <= 1048576 THEN s.document END, s.stamp
             FROM shelf s
             WHERE s.generation = (SELECT MAX(generation) FROM shelf WHERE slot = s.slot)",
        )
        .map_err(|_| "storage")?;
    let mut entries = Vec::new();
    let mut rows = query.query([]).map_err(|_| "storage")?;
    while let Some(row) = rows.next().map_err(|_| "storage")? {
        let key: String = row.get(0).map_err(|_| "storage")?;
        let (slot, trashed) = match key.strip_prefix("trashed:") {
            None => (key, false),
            Some(_) if !include_trash => continue,
            Some(_) if key == TRASH_LEGACY => (LEGACY.to_owned(), true),
            Some(id) => (format!("project:{id}"), true),
        };
        if valid_slot(&slot) {
            let generation = row.get(1).map_err(|_| "storage")?;
            let title = row
                .get_ref(2)
                .ok()
                .and_then(|v| v.as_str().ok())
                .and_then(|text| validation::check(text).ok())
                .map(|(_, title)| title);
            let stamp = row.get(3).map_err(|_| "storage")?;
            entries.push((slot, title, generation, stamp, trashed));
        }
    }
    Ok(entries)
}

// A random stamp also detects database replacement by another session at the same revision.
pub fn write_slot(
    dir: &Path,
    slot: &str,
    expected: Option<Token>,
    document: &str,
) -> Result<Token> {
    if !valid_slot(slot) {
        return Err("invalid_slot");
    }
    let (format, _) = validation::check(document)?;
    let mut db = open(dir)?;
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|_| "storage")?;
    let head = snapshot(&tx, slot, None)?;
    if head.as_ref().map(|s| &s.token) != expected.as_ref() || archived(&tx, slot)? {
        return Err("conflict");
    }
    if head.as_ref().is_some_and(|s| s.format != format) {
        return Err("conflict");
    }
    let next = head
        .map_or(0, |s| s.token.0)
        .checked_add(1)
        .ok_or("revision_exhausted")?;
    let stamp = if slot == LEGACY {
        let stamp = tx
            .query_row(
                "INSERT INTO draft (stamp, generation, document)
             VALUES (hex(randomblob(16)), ?1, ?2) RETURNING stamp",
                params![next, document],
                |r| r.get(0),
            )
            .map_err(|_| "storage")?;
        tx.execute("DELETE FROM draft WHERE generation <= ?1 - 8", [next])
            .map_err(|_| "storage")?;
        stamp
    } else {
        let stamp = tx
            .query_row(
                "INSERT INTO shelf (slot, stamp, generation, document)
             VALUES (?1, hex(randomblob(16)), ?2, ?3) RETURNING stamp",
                params![slot, next, document],
                |r| r.get(0),
            )
            .map_err(|_| "storage")?;
        tx.execute(
            "DELETE FROM shelf WHERE slot = ?1 AND generation <= ?2 - 8",
            params![slot, next],
        )
        .map_err(|_| "storage")?;
        stamp
    };
    tx.commit().map_err(|_| "storage")?;
    Ok((next, stamp))
}

// Old v2 clients can attempt to create a new generation 1 when a project
// vanishes. Persistent guards cover those writers too, even after restart.
// Install only on first use; no table rewrite or schema-version downgrade.
fn reserve_archived_slots(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TRIGGER IF NOT EXISTS bagyt_reserve_workspace
         BEFORE INSERT ON draft
         WHEN EXISTS (SELECT 1 FROM shelf WHERE slot = 'trashed:00000000-0000-0000-0000-000000000000')
         BEGIN SELECT RAISE(ABORT, 'reserved slot'); END;
         CREATE TRIGGER IF NOT EXISTS bagyt_reserve_project
         BEFORE INSERT ON shelf
         WHEN substr(NEW.slot, 1, 8) = 'project:' AND EXISTS (
             SELECT 1 FROM shelf WHERE slot = 'trashed:' || substr(NEW.slot, 9)
         )
         BEGIN SELECT RAISE(ABORT, 'reserved slot'); END;",
    )
    .map_err(|_| "storage")
}

// The first workspace lives in draft. Stage its rows under an inaccessible
// key in the same IMMEDIATE transaction, so the v2 recreation guard can stay
// unconditional. Transfer with SQL: neither parse history nor buffer it in Rust.
fn restore_legacy(db: &Connection) -> Result<()> {
    const STAGING: &str = "restore:00000000-0000-0000-0000-000000000000";
    if snapshot(db, STAGING, None)?.is_some() {
        return Err("storage");
    }
    let moved = db
        .execute(
            "UPDATE shelf SET slot = ?1 WHERE slot = ?2",
            [STAGING, TRASH_LEGACY],
        )
        .map_err(|_| "storage")?;
    if !(1..=8).contains(&moved) {
        return Err("storage");
    }
    let copied = db
        .execute(
            "INSERT INTO draft (stamp, generation, document)
         SELECT stamp, generation, document FROM shelf WHERE slot = ?1",
            [STAGING],
        )
        .map_err(|_| "storage")?;
    if copied != moved
        || db
            .execute("DELETE FROM shelf WHERE slot = ?1", [STAGING])
            .map_err(|_| "storage")?
            != moved
    {
        return Err("storage");
    }
    Ok(())
}

pub fn set_trash(
    dir: &Path,
    slot: &str,
    expected: Token,
    title: &str,
    trashed: bool,
) -> Result<()> {
    if !valid_slot(slot) {
        return Err("invalid_slot");
    }
    let mut db = open(dir)?;
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|_| "storage")?;
    let key = trash_key(slot);
    let (from, to) = if trashed {
        (slot, key.as_str())
    } else {
        (key.as_str(), slot)
    };
    let head = snapshot(&tx, from, None)?.ok_or("conflict")?;
    if head.token != expected || head.title != title || snapshot(&tx, to, None)?.is_some() {
        return Err("conflict");
    }
    if trashed {
        reserve_archived_slots(&tx)?;
    }
    if from == LEGACY {
        let copied = tx
            .execute(
                "INSERT INTO shelf (slot, stamp, generation, document)
             SELECT ?1, stamp, generation, document FROM draft",
                [to],
            )
            .map_err(|_| "storage")?;
        if !(1..=8).contains(&copied)
            || tx.execute("DELETE FROM draft", []).map_err(|_| "storage")? != copied
        {
            return Err("storage");
        }
    } else if to == LEGACY {
        restore_legacy(&tx)?;
    } else {
        tx.execute("UPDATE shelf SET slot = ?1 WHERE slot = ?2", [to, from])
            .map_err(|_| "storage")?;
    }
    // Same history, new writer token. An editor opened before trash/restore
    // cannot silently write on top of the restored head (ABA).
    let updated = if to == LEGACY {
        tx.execute(
            "UPDATE draft SET stamp = hex(randomblob(16)) WHERE generation = ?1",
            [head.token.0],
        )
    } else {
        tx.execute(
            "UPDATE shelf SET stamp = hex(randomblob(16)) WHERE slot = ?1 AND generation = ?2",
            params![to, head.token.0],
        )
    }
    .map_err(|_| "storage")?;
    if updated != 1 || snapshot(&tx, from, None)?.is_some() {
        return Err("storage");
    }
    tx.commit().map_err(|_| "storage")
}

#[cfg(test)]
mod tests;
