use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const PREFIX: &str = "lyrical-sync-recovery";
const MAX_ENTRIES: usize = 128;
const MAX_MARKER_BYTES: u64 = 16384;
const MAX_MARKER_FILES: usize = 4096;
const MAX_MARKER_STORE_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryValue {
    key: String,
    value: String,
}

#[derive(Serialize, Deserialize)]
struct Marker {
    version: u8,
    fingerprints: Vec<String>,
    #[serde(default)]
    cancelled: bool,
}

#[derive(Clone, Copy, Default)]
struct MarkerStoreUsage {
    files: usize,
    bytes: u64,
}

fn check_marker_capacity(
    usage: MarkerStoreUsage,
    added_bytes: u64,
    replaces_existing: bool,
    max_files: usize,
    max_bytes: u64,
) -> Result<(), String> {
    let files = usage.files + usize::from(!replaces_existing);
    let bytes = if replaces_existing {
        usage.bytes
    } else {
        usage
            .bytes
            .checked_add(added_bytes)
            .ok_or("Recovery discard store is full")?
    };
    if files > max_files || bytes > max_bytes {
        return Err("Recovery discard store is full; recovery data was kept".into());
    }
    Ok(())
}

// Separate processes and windows share the same directory. Keep a stable lock
// file instead of locking a marker which is replaced during publication.
fn lock_store(dir: &Path) -> Result<fs::File, String> {
    lock_store_with_timeout(dir, std::time::Duration::from_secs(2))
}

fn lock_store_with_timeout(dir: &Path, timeout: std::time::Duration) -> Result<fs::File, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let file = fs::OpenOptions::new().read(true).write(true).create(true)
        .open(dir.join("store.lock")).map_err(|e| e.to_string())?;
    let start = std::time::Instant::now();
    loop {
        match file.try_lock() {
            Ok(()) => return Ok(file),
            Err(fs::TryLockError::Error(error)) => return Err(error.to_string()),
            Err(fs::TryLockError::WouldBlock) if start.elapsed() >= timeout => return Err("Recovery discard store is busy".into()),
            Err(fs::TryLockError::WouldBlock) => std::thread::sleep(std::time::Duration::from_millis(10)),
        }
    }
}

fn validate_key(key: &str) -> bool {
    key == PREFIX || key.strip_prefix(PREFIX).is_some_and(|suffix| {
        suffix.starts_with(':') && suffix.len() > 1 && suffix.len() <= 512
    })
}

fn fingerprint(value: &RecoveryValue) -> Result<String, String> {
    if !validate_key(&value.key) {
        return Err("Invalid recovery key".into());
    }
    let mut digest = Sha256::new();
    digest.update((value.key.len() as u64).to_be_bytes());
    digest.update(value.key.as_bytes());
    digest.update(value.value.as_bytes());
    Ok(format!("{:x}", digest.finalize()))
}

fn is_marker_name(name: &str) -> bool {
    name.strip_suffix(".json").is_some_and(|id| {
        id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
    })
}

fn marker_directory(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map(|dir| dir.join("recovery-discard-markers")).map_err(|e| e.to_string())
}

fn read_markers(dir: &Path) -> Result<(HashSet<String>, MarkerStoreUsage), String> {
    let mut known = HashSet::new();
    let mut usage = MarkerStoreUsage::default();
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok((known, usage)),
        Err(error) => return Err(error.to_string()),
    };
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else { continue };
        if !is_marker_name(&name) { continue; }
        let metadata = fs::symlink_metadata(entry.path()).map_err(|e| e.to_string())?;
        if !metadata.is_file() || metadata.len() > MAX_MARKER_BYTES { return Err("Invalid recovery discard marker".into()); }
        usage.files += 1;
        usage.bytes = usage.bytes.checked_add(metadata.len()).ok_or("Recovery discard store is full")?;
        if usage.files > MAX_MARKER_FILES || usage.bytes > MAX_MARKER_STORE_BYTES {
            return Err("Recovery discard store exceeds its safe limit".into());
        }
        let data = fs::read(entry.path()).map_err(|e| e.to_string())?;
        let marker: Marker = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
        if marker.version != 1 || marker.fingerprints.len() > MAX_ENTRIES || (marker.cancelled && !marker.fingerprints.is_empty()) || marker.fingerprints.iter().any(|s| s.len() != 64 || !s.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())) {
            return Err("Invalid recovery discard marker".into());
        }
        if !marker.cancelled { known.extend(marker.fingerprints); }
    }
    Ok((known, usage))
}

fn record_marker(dir: &Path, entries: &[RecoveryValue], id: &str) -> Result<String, String> {
    if entries.is_empty() || entries.len() > MAX_ENTRIES { return Err("Invalid recovery discard entry count".into()); }
    if !is_marker_name(&format!("{id}.json")) { return Err("Invalid recovery discard marker ID".into()); }
    let fingerprints = entries.iter().map(fingerprint).collect::<Result<Vec<_>, _>>()?;
    let _lock = lock_store(dir)?;
    // Verify the existing store before writing, including malformed markers.
    let (_, usage) = read_markers(dir)?;
    let path = dir.join(format!("{id}.json"));
    if path.exists() { return Err("Recovery discard marker already exists".into()); }
    let serialized = serde_json::to_string(&Marker { version: 1, fingerprints, cancelled: false }).map_err(|e| e.to_string())?;
    check_marker_capacity(usage, serialized.len() as u64, false, MAX_MARKER_FILES, MAX_MARKER_STORE_BYTES)?;
    crate::atomic_write::write_atomic(&path, &serialized).map_err(|e| e.to_string())?;
    Ok(id.to_owned())
}

fn matching_keys(dir: &Path, entries: &[RecoveryValue]) -> Result<Vec<String>, String> {
    let _lock = lock_store(dir)?;
    let (known, _) = read_markers(dir)?;
    let mut matches = Vec::new();
    for entry in entries {
        if known.contains(&fingerprint(entry)?) { matches.push(entry.key.clone()); }
    }
    Ok(matches)
}

fn remove_marker(dir: &Path, id: &str) -> Result<(), String> {
    let name = format!("{id}.json");
    if !is_marker_name(&name) { return Err("Invalid recovery discard marker ID".into()); }
    let _lock = lock_store(dir)?;
    let (_, usage) = read_markers(dir)?;
    let cancelled = Marker { version: 1, fingerprints: Vec::new(), cancelled: true };
    let serialized = serde_json::to_string(&cancelled).map_err(|e| e.to_string())?;
    // Persist the cancellation even if the record has not arrived yet.
    // A late record with this ID will then be rejected, including after restart.
    let path = dir.join(name);
    check_marker_capacity(usage, serialized.len() as u64, path.exists(), MAX_MARKER_FILES, MAX_MARKER_STORE_BYTES)?;
    crate::atomic_write::write_atomic(&path, &serialized).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn record_recovery_discard(app: AppHandle, entries: Vec<RecoveryValue>, id: String) -> Result<String, String> {
    let dir = marker_directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || record_marker(&dir, &entries, &id)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn match_recovery_discards(app: AppHandle, entries: Vec<RecoveryValue>) -> Result<Vec<String>, String> {
    let dir = marker_directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || matching_keys(&dir, &entries)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn remove_recovery_discard(app: AppHandle, id: String) -> Result<(), String> {
    let dir = marker_directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || remove_marker(&dir, &id)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(key: &str, value: &str) -> RecoveryValue {
        RecoveryValue { key: key.into(), value: value.into() }
    }

    #[test]
    fn marker_matches_only_the_exact_key_and_value() {
        let dir = tempfile::tempdir().unwrap();
        let old = entry("lyrical-sync-recovery:old", "original");
        record_marker(dir.path(), &[old.clone()], &"a".repeat(32)).unwrap();
        let matched = matching_keys(dir.path(), &[old, entry("lyrical-sync-recovery:old", "changed"), entry("lyrical-sync-recovery:other", "original")]).unwrap();
        assert_eq!(matched, ["lyrical-sync-recovery:old"]);
    }

    #[test]
    fn independently_written_markers_do_not_replace_each_other() {
        let dir = tempfile::tempdir().unwrap();
        let a = entry("lyrical-sync-recovery:a", "a");
        let b = entry("lyrical-sync-recovery:b", "b");
        assert_ne!(record_marker(dir.path(), &[a.clone()], &"a".repeat(32)).unwrap(), record_marker(dir.path(), &[b.clone()], &"b".repeat(32)).unwrap());
        assert_eq!(matching_keys(dir.path(), &[a, b]).unwrap().len(), 2);
    }

    #[test]
    fn malformed_store_fails_closed() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join(format!("{}.json", "a".repeat(32))), b"invalid").unwrap();
        assert!(matching_keys(dir.path(), &[entry("lyrical-sync-recovery", "draft")]).is_err());
        assert!(record_marker(dir.path(), &[entry("lyrical-sync-recovery", "draft")], &"b".repeat(32)).is_err());
    }

    #[test]
    fn rejects_unrelated_storage_keys() {
        let dir = tempfile::tempdir().unwrap();
        assert!(record_marker(dir.path(), &[entry("settings", "value")], &"a".repeat(32)).is_err());
        assert!(matching_keys(dir.path(), &[entry("lyrical-sync-recovery-other", "value")]).is_err());
    }

    #[test]
    fn rollback_removes_only_its_own_marker() {
        let dir = tempfile::tempdir().unwrap();
        let a = entry("lyrical-sync-recovery:a", "a");
        let b = entry("lyrical-sync-recovery:b", "b");
        let first = record_marker(dir.path(), &[a.clone()], &"a".repeat(32)).unwrap();
        record_marker(dir.path(), &[b.clone()], &"b".repeat(32)).unwrap();
        remove_marker(dir.path(), &first).unwrap();
        assert_eq!(matching_keys(dir.path(), &[a, b]).unwrap(), ["lyrical-sync-recovery:b"]);
        assert!(remove_marker(dir.path(), "../escape").is_err());
    }

    #[test]
    fn rollback_before_a_delayed_record_prevents_the_marker_from_appearing() {
        let dir = tempfile::tempdir().unwrap();
        let draft = entry("lyrical-sync-recovery:old", "draft");
        let id = "c".repeat(32);
        remove_marker(dir.path(), &id).unwrap();
        assert!(record_marker(dir.path(), &[draft.clone()], &id).is_err());
        assert!(matching_keys(dir.path(), &[draft]).unwrap().is_empty());
    }

    #[test]
    fn a_busy_store_returns_an_error_instead_of_waiting_forever() {
        let dir = tempfile::tempdir().unwrap();
        let _held = lock_store(dir.path()).unwrap();
        let start = std::time::Instant::now();
        let result = lock_store_with_timeout(dir.path(), std::time::Duration::from_millis(30));
        assert!(result.is_err());
        assert!(start.elapsed() < std::time::Duration::from_secs(2));
    }

    #[test]
    fn marker_store_limits_reject_new_records_but_allow_replacing_an_existing_decision() {
        let full = MarkerStoreUsage { files: 2, bytes: 8 };
        assert!(check_marker_capacity(full, 1, false, 2, 16).is_err());
        assert!(check_marker_capacity(full, 9, false, 3, 16).is_err());
        assert!(check_marker_capacity(full, 16, true, 2, 8).is_ok());
        assert!(check_marker_capacity(full, 1, false, 3, 8).is_err());
    }

    #[test]
    fn marker_store_scan_at_the_file_limit_is_bounded_and_excess_fails_closed() {
        let dir = tempfile::tempdir().unwrap();
        let marker = serde_json::to_vec(&Marker { version: 1, fingerprints: Vec::new(), cancelled: true }).unwrap();
        for index in 0..MAX_MARKER_FILES {
            fs::write(dir.path().join(format!("{index:032x}.json")), &marker).unwrap();
        }

        let start = std::time::Instant::now();
        assert!(matching_keys(dir.path(), &[entry("lyrical-sync-recovery:old", "draft")]).unwrap().is_empty());
        assert!(start.elapsed() < std::time::Duration::from_secs(5));

        fs::write(dir.path().join(format!("{:032x}.json", MAX_MARKER_FILES)), &marker).unwrap();
        assert!(matching_keys(dir.path(), &[entry("lyrical-sync-recovery:old", "draft")]).is_err());
    }

    #[test]
    fn concurrent_record_and_rollback_leave_a_cancelled_decision() {
        use std::sync::{Arc, Barrier};
        let dir = tempfile::tempdir().unwrap();
        for n in 0..20 {
            let id = format!("{n:032x}");
            let draft = entry("lyrical-sync-recovery:old", "draft");
            let barrier = Arc::new(Barrier::new(2));
            std::thread::scope(|scope| {
                let ready = barrier.clone();
                let id_for_record = id.clone();
                let value = draft.clone();
                let path = dir.path();
                scope.spawn(move || {
                    ready.wait();
                    let _ = record_marker(path, &[value], &id_for_record);
                });
                let ready = barrier.clone();
                let id_for_rollback = id.clone();
                scope.spawn(move || {
                    ready.wait();
                    remove_marker(path, &id_for_rollback).unwrap();
                });
            });
            assert!(matching_keys(dir.path(), &[draft]).unwrap().is_empty());
        }
    }

    #[test]
    fn cross_process_lock_fixture() {
        let Ok(dir) = std::env::var("LYRICAL_RECOVERY_TEST_DIR") else { return };
        let id = std::env::var("LYRICAL_RECOVERY_TEST_ID").unwrap();
        let mode = std::env::var("LYRICAL_RECOVERY_TEST_MODE").unwrap();
        let path = Path::new(&dir);
        if mode == "record" {
            let _ = record_marker(path, &[entry("lyrical-sync-recovery:old", "draft")], &id);
        } else {
            assert_eq!(mode, "rollback");
            remove_marker(path, &id).unwrap();
        }
    }

    #[test]
    fn separate_processes_serialize_record_and_rollback() {
        use std::process::{Command, Stdio};
        let dir = tempfile::tempdir().unwrap();
        let exe = std::env::current_exe().unwrap();
        for n in 0..10 {
            let id = format!("{n:032x}");
            let spawn = |mode| {
                Command::new(&exe)
                    .args(["--exact", "recovery_discard::tests::cross_process_lock_fixture", "--test-threads=1"])
                    .env("LYRICAL_RECOVERY_TEST_DIR", dir.path())
                    .env("LYRICAL_RECOVERY_TEST_ID", &id)
                    .env("LYRICAL_RECOVERY_TEST_MODE", mode)
                    .stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap()
            };
            let mut record = spawn("record");
            let mut rollback = spawn("rollback");
            assert!(record.wait().unwrap().success());
            assert!(rollback.wait().unwrap().success());
            assert!(matching_keys(dir.path(), &[entry("lyrical-sync-recovery:old", "draft")]).unwrap().is_empty());
        }
    }
}
