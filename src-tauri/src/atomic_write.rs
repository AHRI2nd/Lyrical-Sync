use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock, Weak};
#[cfg(unix)]
use std::os::unix::io::AsRawFd;
use std::path::Path;

#[cfg(unix)]
use libc;
use sha2::{Digest, Sha256};

fn open_existing_regular_file(path: &Path) -> io::Result<fs::Metadata> {
    let mut options = OpenOptions::new();
    options.write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK);
    }
    let file = options.open(path)?;
    let metadata = file.metadata()?;
    if !metadata.is_file() {
        return Err(io::Error::other("Destination is not a regular file"));
    }
    #[cfg(windows)]
    reject_windows_hard_links(&file)?;
    Ok(metadata)
}

#[cfg(windows)]
fn reject_windows_hard_links(file: &File) -> io::Result<()> {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;

    // std::os::windows::fs::MetadataExt::number_of_links is unstable. Query
    // the already-open file handle so this check follows the resolved target.
    #[repr(C)]
    struct FileTime {
        low: u32,
        high: u32,
    }
    #[repr(C)]
    struct ByHandleFileInformation {
        attributes: u32,
        created: FileTime,
        accessed: FileTime,
        modified: FileTime,
        volume_serial: u32,
        size_high: u32,
        size_low: u32,
        link_count: u32,
        index_high: u32,
        index_low: u32,
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetFileInformationByHandle(
            handle: *mut c_void,
            information: *mut ByHandleFileInformation,
        ) -> i32;
    }

    let mut information = std::mem::MaybeUninit::<ByHandleFileInformation>::uninit();
    if unsafe { GetFileInformationByHandle(file.as_raw_handle(), information.as_mut_ptr()) } == 0 {
        return Err(io::Error::last_os_error());
    }
    if unsafe { information.assume_init() }.link_count > 1 {
        return Err(io::Error::other(
            "Destination has multiple hard links; use Save As to preserve linked files",
        ));
    }
    Ok(())
}

pub fn write_atomic(path: &Path, content: &str) -> io::Result<()> {
    write_with(path, |file| file.write_all(content.as_bytes()))
}

pub fn write_atomic_if_unchanged(
    path: &Path,
    content: &str,
    expected_sha256: &str,
) -> io::Result<String> {
    write_with_expected(
        path,
        |file| file.write_all(content.as_bytes()),
        Some(expected_sha256),
    )?;
    Ok(sha256_hex(content.as_bytes()))
}

fn write_with(path: &Path, write: impl FnOnce(&mut File) -> io::Result<()>) -> io::Result<()> {
    write_with_expected(path, write, None)
}

fn write_with_expected(
    path: &Path,
    write: impl FnOnce(&mut File) -> io::Result<()>,
    expected_sha256: Option<&str>,
) -> io::Result<()> {
    with_target_write_lock(path, |target| {
        write_with_expected_unlocked(target, write, expected_sha256)
    })
}

fn with_target_write_lock<T>(
    path: &Path,
    operation: impl FnOnce(&Path) -> io::Result<T>,
) -> io::Result<T> {
    static LOCKS: OnceLock<Mutex<HashMap<PathBuf, Weak<Mutex<()>>>>> = OnceLock::new();

    let parent = path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let parent = fs::canonicalize(parent)?;
    let name = path.file_name().ok_or_else(|| {
        io::Error::new(io::ErrorKind::InvalidInput, "Destination has no file name")
    })?;
    let selected_target = parent.join(name);
    let key = match fs::metadata(&selected_target) {
        Ok(_) => fs::canonicalize(&selected_target)?,
        Err(error) if error.kind() == io::ErrorKind::NotFound => selected_target,
        Err(error) => return Err(error),
    };

    let locks = LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
    let lock = {
        let mut locks = locks.lock().unwrap_or_else(|error| error.into_inner());
        locks.retain(|_, lock| lock.strong_count() > 0);
        if let Some(lock) = locks.get(&key).and_then(Weak::upgrade) {
            lock
        } else {
            let lock = Arc::new(Mutex::new(()));
            locks.insert(key.clone(), Arc::downgrade(&lock));
            lock
        }
    };

    let _guard = lock.lock().unwrap_or_else(|error| error.into_inner());
    operation(&key)
}

fn write_with_expected_unlocked(
    path: &Path,
    write: impl FnOnce(&mut File) -> io::Result<()>,
    expected_sha256: Option<&str>,
) -> io::Result<()> {
    write_with_expected_unlocked_and_sync(path, write, expected_sha256, |parent| {
        #[cfg(unix)]
        {
            File::open(parent)?.sync_all()
        }
        #[cfg(not(unix))]
        {
            let _ = parent;
            Ok(())
        }
    })
}

fn write_with_expected_unlocked_and_sync(
    path: &Path,
    write: impl FnOnce(&mut File) -> io::Result<()>,
    expected_sha256: Option<&str>,
    sync_directory: impl FnOnce(&Path) -> io::Result<()>,
) -> io::Result<()> {
    // Resolve the selected parent before inspecting the destination. Every
    // subsequent read, stage, publication and directory sync must use this
    // resolved location, even if a symlink in the caller's path is retargeted.
    let parent = path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let parent = fs::canonicalize(parent)?;
    let name = path.file_name().ok_or_else(|| {
        io::Error::new(io::ErrorKind::InvalidInput, "Destination has no file name")
    })?;
    let selected_target = parent.join(name);

    // Follow an existing symlink, as the previous direct write did, but never
    // replace a dangling link or bypass a read-only destination by renaming.
    // Use symlink_metadata to NOT follow symlinks, so we can detect dangling links.
    let metadata = fs::symlink_metadata(&selected_target);
    
    let (target, permissions, is_existing, _target_metadata, _macos_flags) = match metadata {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                // It's a symlink - resolve it but keep track of the link path
                let target = fs::canonicalize(&selected_target)?;
                let metadata = open_existing_regular_file(&target)?;
                #[cfg(target_os = "macos")]
                {
                    use std::os::unix::fs::MetadataExt;
                    if metadata.nlink() > 1 {
                        return Err(io::Error::other(
                            "Destination has multiple hard links; use Save As to preserve linked files",
                        ));
                    }
                }
                let macos_flags = preservable_macos_flags(&metadata)?;
                (target, Some(metadata.permissions()), true, Some(metadata), macos_flags)
            } else if meta.is_file() {
                // Regular file
                let metadata = open_existing_regular_file(&selected_target)?;
                #[cfg(target_os = "macos")]
                {
                    use std::os::unix::fs::MetadataExt;
                    if metadata.nlink() > 1 {
                        return Err(io::Error::other(
                            "Destination has multiple hard links; use Save As to preserve linked files",
                        ));
                    }
                }
                let macos_flags = preservable_macos_flags(&metadata)?;
                (
                    selected_target.clone(),
                    Some(metadata.permissions()),
                    true,
                    Some(metadata),
                    macos_flags,
                )
            } else {
                return Err(io::Error::other("Destination is not a regular file"));
            }
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            // File doesn't exist - check if it's a dangling symlink
            if selected_target.symlink_metadata().is_ok() {
                // It's a dangling symlink - we'll replace it
                (selected_target.clone(), None, false, None, None)
            } else {
                // File truly doesn't exist
                (selected_target.clone(), None, false, None, None)
            }
        }
        Err(error) => return Err(error),
    };

    // Check if destination is a FIFO or other special file before attempting atomic write
    #[cfg(unix)]
    if let Some(ref meta) = _target_metadata {
        use std::os::unix::fs::FileTypeExt;
        if meta.file_type().is_fifo() {
            return Err(io::Error::other("Destination is a FIFO; cannot atomic write"));
        }
    }

    #[cfg(windows)]
    let replace_existing = permissions.is_some();
    
    // The target is either inside the resolved selected parent or the resolved
    // destination of a leaf symlink. Keep staging and commit in that directory.
    let target_parent = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut stage = tempfile::NamedTempFile::new_in(target_parent).map_err(staging_creation_error)?;
    
    write(stage.as_file_mut())?;

    #[cfg(unix)]
    if let Some(original_metadata) = _target_metadata.as_ref() {
        ensure_target_identity(&target, original_metadata)?;
    }
    
    if let Some(permissions) = permissions.clone() {
        stage.as_file().set_permissions(permissions)?;
    }
    
    #[cfg(target_os = "macos")]
    if permissions.is_some() {
        preserve_macos_metadata(&target, stage.path(), stage.as_file())?;
        preserve_macos_file_flags(stage.as_file(), _macos_flags)?;
    }
    
    stage.as_file_mut().flush()?;
    stage.as_file().sync_all()?;

    if let Some(expected_sha256) = expected_sha256 {
        let current_sha256 = match hash_file(&target) {
            Ok(hash) => hash,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                return Err(io::Error::other("LYRICS_FILE_CHANGED"));
            }
            Err(error) => return Err(error),
        };
        if current_sha256 != expected_sha256 {
            return Err(io::Error::other("LYRICS_FILE_CHANGED"));
        }
    }

    #[cfg(unix)]
    if let Some(original_metadata) = _target_metadata.as_ref() {
        ensure_target_identity(&target, original_metadata)?;
    }

    // Recheck the hard-link policy close to publication. This narrows the
    // window for a newly created alias, but does not make the SHA check and
    // replacement an atomic compare-and-swap against other processes.
    #[cfg(windows)]
    if is_existing {
        open_existing_regular_file(&target)?;
    }
    
    #[cfg(target_os = "macos")]
    if is_existing && expected_sha256.is_some() {
        return persist_checked_macos(stage, &target, expected_sha256.unwrap(), _target_metadata.as_ref().unwrap(), sync_directory);
    }

    #[cfg(windows)]
    {
        persist_windows(stage, &target, replace_existing)?;
    }

    #[cfg(not(windows))]
    {
        // Use persist_noclobber for new files to avoid overwriting existing
        if is_existing {
            stage.persist(&target).map_err(|error| error.error)?;
        } else {
            stage.persist_noclobber(&target).map_err(|error| error.error)?;
        }
    }
    
    // A successful return includes directory durability on Unix. If this fails,
    // publication already happened, so explain the uncertain persistence state.
    #[cfg(unix)]
    {
        sync_directory(target_parent).map_err(|error| {
            io::Error::new(
                error.kind(),
                format!(
                    "SAVE_PUBLISHED_DURABILITY_UNCONFIRMED: Destination was replaced, but directory durability could not be confirmed: {error}"
                ),
            )
        })?;
    }
    #[cfg(not(unix))]
    let _ = sync_directory;
    
    Ok(())
}

// Exchange lets us inspect the actual displaced inode after publication. An
// external writer retaining an open handle can still modify it after inspection.
#[cfg(target_os = "macos")]
fn persist_checked_macos(
    stage: tempfile::NamedTempFile,
    target: &Path,
    expected: &str,
    original: &fs::Metadata,
    sync_directory: impl FnOnce(&Path) -> io::Result<()>,
) -> io::Result<()> {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    let backup = stage.into_temp_path().keep().map_err(|error| error.error)?;
    let source = CString::new(backup.as_os_str().as_bytes()).map_err(|_| io::Error::other("Invalid staging path"))?;
    let destination = CString::new(target.as_os_str().as_bytes()).map_err(|_| io::Error::other("Invalid destination path"))?;
    // RENAME_SWAP is atomic and requires both paths to reside on the same volume.
    if unsafe { libc::renameatx_np(libc::AT_FDCWD, source.as_ptr(), libc::AT_FDCWD, destination.as_ptr(), libc::RENAME_SWAP) } != 0 {
        let error = io::Error::last_os_error();
        let _ = fs::remove_file(&backup);
        return Err(error);
    }
    let matched = ensure_target_identity(&backup, original).is_ok()
        && matches!(hash_file(&backup), Ok(hash) if hash == expected);
    if !matched {
        let _ = sync_directory(target.parent().unwrap_or(Path::new(".")));
        return Err(io::Error::other(format!("SAVE_CONFLICT_PRESERVED:{}", backup.display())));
    }
    // Failure to remove the displaced file is harmless; leave it for recovery.
    let _ = fs::remove_file(&backup);
    sync_directory(target.parent().unwrap_or(Path::new("."))).map_err(|error| {
        io::Error::new(error.kind(), format!("SAVE_PUBLISHED_DURABILITY_UNCONFIRMED: Destination was replaced, but directory durability could not be confirmed: {error}"))
    })
}

fn staging_creation_error(error: io::Error) -> io::Error {
    if error.kind() == io::ErrorKind::PermissionDenied {
        return io::Error::new(
            error.kind(),
            format!(
                "Cannot save atomically because the containing folder does not allow creating a temporary file. Grant write access to the folder or use Save As to a writable location. ({error})"
            ),
        );
    }
    error
}

fn hash_file(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 16 * 1024];
    loop {
        let bytes_read = file.read(&mut buffer)?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

#[cfg(unix)]
fn ensure_target_identity(target: &Path, expected: &fs::Metadata) -> io::Result<()> {
    use std::os::unix::fs::MetadataExt;

    let current = fs::symlink_metadata(target)
        .map_err(|_| io::Error::other("Destination changed while staging"))?;
    if !current.is_file() || current.dev() != expected.dev() || current.ino() != expected.ino() {
        return Err(io::Error::other("Destination changed while staging"));
    }
    Ok(())
}

fn sha256_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

#[cfg(target_os = "macos")]
fn preserve_macos_group(stage: &File, gid: u32) -> io::Result<()> {
    if unsafe { libc::fchown(stage.as_raw_fd(), u32::MAX, gid) } != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn preservable_macos_flags(metadata: &fs::Metadata) -> io::Result<Option<u32>> {
    use std::os::macos::fs::MetadataExt;

    const UF_HIDDEN: u32 = 0x0000_8000;
    let flags = metadata.st_flags();
    if flags & !UF_HIDDEN != 0 {
        return Err(io::Error::other(
            "Destination has file flags that cannot be preserved by an atomic save",
        ));
    }
    Ok(Some(flags))
}

#[cfg(not(target_os = "macos"))]
fn preservable_macos_flags(_metadata: &fs::Metadata) -> io::Result<Option<u32>> {
    Ok(None)
}

#[cfg(target_os = "macos")]
fn preserve_macos_file_flags(stage: &File, flags: Option<u32>) -> io::Result<()> {
    use std::os::unix::io::AsRawFd;

    if let Some(flags) = flags {
        if unsafe { libc::fchflags(stage.as_raw_fd(), flags) } != 0 {
            return Err(io::Error::last_os_error());
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn preserve_macos_metadata(source: &Path, stage_path: &Path, stage: &File) -> io::Result<()> {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    use std::os::unix::fs::MetadataExt;
    use xattr::FileExt;

    // Preserve extended attributes
    for name in xattr::list_deref(source)? {
        let value = xattr::get_deref(source, &name)?
            .ok_or_else(|| io::Error::other("Destination metadata changed during atomic save"))?;
        stage.set_xattr(&name, &value)?;
    }

    // Preserve group ownership (gid) - fix for macOS group changes on atomic save
    let source_meta = std::fs::metadata(source)?;
    let source_gid = source_meta.gid();
    let stage_meta = stage.metadata()?;
    if stage_meta.gid() != source_gid {
        preserve_macos_group(stage, source_gid)?;
    }

    type Acl = *mut std::ffi::c_void;
    const ACL_TYPE_EXTENDED: u32 = 0x0000_0100;
    #[link(name = "System")]
    extern "C" {
        fn acl_get_file(path: *const libc::c_char, acl_type: u32) -> Acl;
        fn acl_set_file(path: *const libc::c_char, acl_type: u32, acl: Acl) -> libc::c_int;
        fn acl_free(obj: *mut std::ffi::c_void) -> libc::c_int;
    }

    let source_path = CString::new(source.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "Path contains a NUL byte"))?;
    let stage_path = CString::new(stage_path.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "Path contains a NUL byte"))?;
    let acl = unsafe { acl_get_file(source_path.as_ptr(), ACL_TYPE_EXTENDED) };
    if acl.is_null() {
        let error = io::Error::last_os_error();
        if error.kind() == io::ErrorKind::NotFound {
            return Ok(());
        }
        return Err(error);
    }
    let result = unsafe { acl_set_file(stage_path.as_ptr(), ACL_TYPE_EXTENDED, acl) };
    let error = (result == -1).then(io::Error::last_os_error);
    unsafe { acl_free(acl.cast()) };
    if let Some(error) = error {
        return Err(error);
    }
    Ok(())
}

#[cfg(windows)]
fn persist_windows(
    stage: tempfile::NamedTempFile,
    target: &Path,
    replace_existing: bool,
) -> io::Result<()> {
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn SetFileAttributesW(path: *const u16, attributes: u32) -> i32;
        fn ReplaceFileW(
            replaced: *const u16,
            replacement: *const u16,
            backup: *const u16,
            flags: u32,
            exclude: *mut c_void,
            reserved: *mut c_void,
        ) -> i32;
    }
    if !replace_existing {
        stage
            .persist_noclobber(target)
            .map_err(|error| error.error)?;
        return Ok(());
    }
    // Keep cleanup ownership while closing the file before exclusive replacement.
    let stage = stage.into_temp_path();
    let target: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    let replacement: Vec<u16> = stage.as_os_str().encode_wide().chain(Some(0)).collect();
    if unsafe { SetFileAttributesW(replacement.as_ptr(), 0x80) } == 0 {
        return Err(io::Error::last_os_error());
    }
    // ReplaceFile preserves the destination's DACL, encryption and named streams.
    // Do not ignore metadata merge errors or fall back to a broader temporary ACL.
    let replaced = unsafe {
        ReplaceFileW(
            target.as_ptr(),
            replacement.as_ptr(),
            std::ptr::null(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    if replaced == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    #[cfg(target_os = "macos")]
    use std::os::unix::fs::MetadataExt;

    #[cfg(target_os = "macos")]
    #[test]
    fn displaced_external_change_is_preserved_and_reported() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("song.lrc");
        fs::write(&target, b"original").unwrap();
        let metadata = fs::metadata(&target).unwrap();
        let expected = sha256_hex(b"original");
        let mut stage = tempfile::NamedTempFile::new_in(dir.path()).unwrap();
        stage.write_all(b"app edit").unwrap();
        fs::write(&target, b"external edit").unwrap();
        let error = persist_checked_macos(stage, &target, &expected, &metadata, |_| Ok(())).unwrap_err();
        let message = error.to_string();
        let backup = message.strip_prefix("SAVE_CONFLICT_PRESERVED:").unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"app edit");
        assert_eq!(fs::read(backup).unwrap(), b"external edit");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn matching_displaced_file_is_removed_after_checked_save() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("song.lrc");
        fs::write(&target, b"original").unwrap();
        let metadata = fs::metadata(&target).unwrap();
        let mut stage = tempfile::NamedTempFile::new_in(dir.path()).unwrap();
        stage.write_all(b"app edit").unwrap();
        persist_checked_macos(stage, &target, &sha256_hex(b"original"), &metadata, |_| Ok(())).unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"app edit");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn reports_actionable_error_when_parent_cannot_create_atomic_stage() {
        let error = staging_creation_error(std::io::Error::new(
            std::io::ErrorKind::PermissionDenied,
            "permission denied",
        ));

        assert_eq!(error.kind(), std::io::ErrorKind::PermissionDenied);
        assert!(error.to_string().contains("does not allow creating a temporary file"));
        assert!(error.to_string().contains("Save As"));
    }

    #[cfg(unix)]
    #[test]
    fn serializes_writers_that_refer_to_the_same_file_through_symlink_aliases() {
        use std::os::unix::fs::symlink;
        use std::sync::mpsc;
        use std::time::Duration;

        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("song.lrc");
        let alias = dir.path().join("alias.lrc");
        fs::write(&target, "original").unwrap();
        symlink(&target, &alias).unwrap();

        let (first_started_tx, first_started_rx) = mpsc::channel();
        let (release_first_tx, release_first_rx) = mpsc::channel();
        let first_target = target.clone();
        let first = std::thread::spawn(move || {
            write_with(&first_target, |stage| {
                first_started_tx.send(()).unwrap();
                release_first_rx.recv().unwrap();
                stage.write_all(b"first revision")
            })
            .unwrap();
        });
        first_started_rx.recv().unwrap();

        let (second_started_tx, second_started_rx) = mpsc::channel();
        let second = std::thread::spawn(move || {
            write_with(&alias, |stage| {
                second_started_tx.send(()).unwrap();
                stage.write_all(b"second revision")
            })
            .unwrap();
        });

        assert!(second_started_rx.recv_timeout(Duration::from_millis(50)).is_err());
        release_first_tx.send(()).unwrap();
        second_started_rx.recv_timeout(Duration::from_secs(1)).unwrap();
        first.join().unwrap();
        second.join().unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"second revision");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
    }

    #[test]
    fn interrupted_write_preserves_original_and_removes_stage() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("song.lrc");
        std::fs::write(&path, "original").unwrap();
        let result = write_with(&path, |file| {
            file.write_all(b"partial")?;
            Err(std::io::Error::other("simulated disk full"))
        });
        assert!(result.is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn reports_when_parent_sync_fails_after_the_new_bytes_were_published() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("song.lrc");
        std::fs::write(&path, "original").unwrap();

        let error = write_with_expected_unlocked_and_sync(
            &path,
            |file| file.write_all(b"updated lyrics"),
            None,
            |_| Err(io::Error::other("simulated directory sync failure")),
        )
        .unwrap_err();

        assert!(error.to_string().contains("SAVE_PUBLISHED_DURABILITY_UNCONFIRMED"));
        assert!(error.to_string().contains("Destination was replaced"));
        assert!(error.to_string().contains("durability could not be confirmed"));
        assert!(error.to_string().contains("simulated directory sync failure"));
        assert_eq!(std::fs::read(&path).unwrap(), b"updated lyrics");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn refuses_to_publish_when_existing_target_is_replaced_during_staging() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("song.lrc");
        let original = dir.path().join("song.original.lrc");
        std::fs::write(&path, "original target").unwrap();

        let error = write_with(&path, |_| {
            std::fs::rename(&path, &original)?;
            std::fs::write(&path, "replacement target")?;
            Ok(())
        }).unwrap_err();

        assert!(error.to_string().contains("Destination changed while staging"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "replacement target");
        assert_eq!(std::fs::read_to_string(&original).unwrap(), "original target");
    }

    #[test]
    fn creates_and_replaces_complete_documents() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("song.lrc");
        write_atomic(&path, "first").unwrap();
        write_atomic(&path, "second").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "second");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn stable_symlinked_parent_publishes_new_file_and_cleans_stage() {
        use std::os::unix::fs::symlink;
        let dir = tempfile::tempdir().unwrap();
        let selected = dir.path().join("selected");
        let approved = dir.path().join("approved");
        fs::create_dir(&approved).unwrap();
        symlink(&approved, &selected).unwrap();

        write_with(&selected.join("new.lrc"), |stage| {
            stage.write_all(b"intended lyrics")?;
            assert_eq!(fs::read_dir(&approved)?.count(), 1);
            Ok(())
        }).unwrap();

        assert_eq!(fs::read_to_string(approved.join("new.lrc")).unwrap(), "intended lyrics");
        assert_eq!(fs::read_dir(&approved).unwrap().count(), 1);
        assert!(fs::symlink_metadata(&selected).unwrap().file_type().is_symlink());
    }

    #[cfg(unix)]
    #[test]
    fn retargeting_parent_during_new_save_cannot_redirect_publication() {
        use std::os::unix::fs::symlink;
        let dir = tempfile::tempdir().unwrap();
        let selected = dir.path().join("selected");
        let approved = dir.path().join("approved");
        let alternate = dir.path().join("alternate");
        fs::create_dir(&approved).unwrap();
        fs::create_dir(&alternate).unwrap();
        symlink(&approved, &selected).unwrap();

        write_with(&selected.join("new.lrc"), |stage| {
            stage.write_all(b"intended lyrics")?;
            // The actual stage filename is private but discoverable through the
            // selected directory, as in the original source-exact repro.
            let staged = fs::read_dir(&approved)?.next().unwrap()?.file_name();
            fs::write(alternate.join(&staged), b"decoy stage bytes")?;
            fs::remove_file(&selected)?;
            symlink(&alternate, &selected)?;
            Ok(())
        }).unwrap();

        assert_eq!(fs::read_to_string(approved.join("new.lrc")).unwrap(), "intended lyrics");
        assert!(!alternate.join("new.lrc").exists());
        assert_eq!(fs::read_dir(&approved).unwrap().count(), 1);
        let decoys: Vec<_> = fs::read_dir(&alternate).unwrap().collect();
        assert_eq!(decoys.len(), 1);
        assert_eq!(fs::read(decoys[0].as_ref().unwrap().path()).unwrap(), b"decoy stage bytes");
    }

    #[cfg(unix)]
    #[test]
    fn retargeting_parent_during_replace_preserves_other_directory_bytes() {
        use std::os::unix::fs::symlink;
        let dir = tempfile::tempdir().unwrap();
        let selected = dir.path().join("selected");
        let approved = dir.path().join("approved");
        let alternate = dir.path().join("alternate");
        fs::create_dir(&approved).unwrap();
        fs::create_dir(&alternate).unwrap();
        fs::write(approved.join("song.lrc"), b"previous lyrics").unwrap();
        fs::write(alternate.join("song.lrc"), b"other lyrics").unwrap();
        symlink(&approved, &selected).unwrap();

        write_with(&selected.join("song.lrc"), |stage| {
            stage.write_all(b"updated lyrics")?;
            fs::remove_file(&selected)?;
            symlink(&alternate, &selected)?;
            Ok(())
        }).unwrap();

        assert_eq!(fs::read_to_string(approved.join("song.lrc")).unwrap(), "updated lyrics");
        assert_eq!(fs::read_to_string(alternate.join("song.lrc")).unwrap(), "other lyrics");
        assert_eq!(fs::read_dir(&approved).unwrap().count(), 1);
    }

    #[test]
    fn failed_commit_keeps_existing_directory_intact() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("folder");
        std::fs::create_dir(&target).unwrap();
        assert!(write_atomic(&target, "no").is_err());
        assert!(target.is_dir());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn new_destination_created_during_staging_is_never_overwritten() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("song.lrc");

        let result = write_with(&target, |stage| {
            stage.write_all(b"staged lyrics")?;
            fs::write(&target, b"concurrent lyrics")?;
            Ok(())
        });

        assert!(result.is_err());
        assert_eq!(fs::read(&target).unwrap(), b"concurrent lyrics");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn follows_symlink_without_replacing_link_and_preserves_permissions() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("real.lrc");
        let link = dir.path().join("linked.lrc");
        std::fs::write(&target, "old").unwrap();
        std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o640)).unwrap();
        symlink(&target, &link).unwrap();
        write_atomic(&link, "updated").unwrap();
        assert!(std::fs::symlink_metadata(&link)
            .unwrap()
            .file_type()
            .is_symlink());
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "updated");
        assert_eq!(
            std::fs::metadata(&target).unwrap().permissions().mode() & 0o777,
            0o640
        );
    }

    #[cfg(unix)]
    #[test]
    fn does_not_replace_read_only_file_or_dangling_link() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("readonly.lrc");
        std::fs::write(&target, "old").unwrap();
        std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o400)).unwrap();
        assert!(write_atomic(&target, "updated").is_err());
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "old");
        let link = dir.path().join("dangling.lrc");
        symlink(dir.path().join("missing.lrc"), &link).unwrap();
        assert!(write_atomic(&link, "updated").is_err());
        assert!(std::fs::symlink_metadata(&link)
            .unwrap()
            .file_type()
            .is_symlink());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn preserves_user_extended_attributes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("tagged.lrc");
        std::fs::write(&path, "old").unwrap();
        xattr::set(&path, "com.lyrical-sync.test", b"metadata").unwrap();

        write_atomic(&path, "new").unwrap();

        assert_eq!(
            xattr::get(&path, "com.lyrical-sync.test").unwrap(),
            Some(b"metadata".to_vec())
        );
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn preserves_extended_acl_entries() {
        use std::ffi::{CStr, CString};
        use std::os::unix::ffi::OsStrExt;
        type Acl = *mut std::ffi::c_void;
        const ACL_TYPE_EXTENDED: u32 = 0x0000_0100;
        #[link(name = "System")]
        extern "C" {
            fn acl_get_file(path: *const libc::c_char, acl_type: u32) -> Acl;
            fn acl_to_text(acl: Acl, len: *mut libc::ssize_t) -> *mut libc::c_char;
            fn acl_free(obj: *mut std::ffi::c_void) -> libc::c_int;
        }

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("acl.lrc");
        std::fs::write(&path, "old").unwrap();
        let path_c = CString::new(path.as_os_str().as_bytes()).unwrap();
        let status = std::process::Command::new("chmod")
            .args(["+a", "everyone allow read"])
            .arg(&path)
            .status()
            .unwrap();
        assert!(status.success());

        write_atomic(&path, "new").unwrap();

        let copied = unsafe { acl_get_file(path_c.as_ptr(), ACL_TYPE_EXTENDED) };
        assert!(!copied.is_null());
        let rendered_ptr = unsafe { acl_to_text(copied, std::ptr::null_mut()) };
        assert!(!rendered_ptr.is_null());
        let rendered = unsafe { CStr::from_ptr(rendered_ptr) }
            .to_string_lossy()
            .into_owned();
        assert!(rendered.contains("everyone:12:allow:read"), "{rendered}");
        unsafe {
            acl_free(rendered_ptr.cast());
            acl_free(copied.cast());
        }
    }

    #[cfg(unix)]
    #[test]
    fn symlink_to_fifo_is_rejected_without_blocking() {
        use std::ffi::CString;
        use std::os::unix::ffi::OsStrExt;
        use std::os::unix::fs::symlink;

        let dir = tempfile::tempdir().unwrap();
        let fifo = dir.path().join("pipe.lrc");
        let fifo_path = CString::new(fifo.as_os_str().as_bytes()).unwrap();
        assert_eq!(unsafe { libc::mkfifo(fifo_path.as_ptr(), 0o600) }, 0);
        let link = dir.path().join("linked.lrc");
        symlink(&fifo, &link).unwrap();

        let started = std::time::Instant::now();
        assert!(write_atomic(&link, "lyrics").is_err());
        assert!(started.elapsed() < std::time::Duration::from_secs(1));
        assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn reports_failure_to_preserve_destination_group() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("stage.lrc");
        let stage = File::create(&path).unwrap();
        let original_gid = stage.metadata().unwrap().gid();

        assert!(preserve_macos_group(&stage, u32::MAX - 1).is_err());
        assert_eq!(stage.metadata().unwrap().gid(), original_gid);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn preserves_existing_file_group_during_atomic_save() {
        use std::os::unix::fs::MetadataExt;
        use std::os::unix::io::AsRawFd;

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("shared.lrc");
        std::fs::write(&path, "before").unwrap();
        let directory_gid = std::fs::metadata(dir.path()).unwrap().gid();
        let mut groups = vec![0; 32];
        let count = unsafe { libc::getgroups(groups.len() as i32, groups.as_mut_ptr()) };
        assert!(count >= 0, "getgroups failed: {}", io::Error::last_os_error());
        groups.truncate(count as usize);
        let shared_gid = groups.into_iter().map(|gid| gid as u32)
            .find(|gid| *gid != directory_gid)
            .expect("test account needs a supplementary group different from the temp directory");
        let source = File::open(&path).unwrap();
        assert_eq!(unsafe { libc::fchown(source.as_raw_fd(), u32::MAX, shared_gid) }, 0);
        assert_eq!(std::fs::metadata(&path).unwrap().gid(), shared_gid);

        write_atomic(&path, "after").unwrap();

        assert_eq!(std::fs::read_to_string(&path).unwrap(), "after");
        assert_eq!(std::fs::metadata(&path).unwrap().gid(), shared_gid);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn preserves_hidden_flag_during_atomic_save() {
        use std::os::macos::fs::MetadataExt;

        const UF_HIDDEN: u32 = 0x0000_8000;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("hidden.lrc");
        std::fs::write(&path, "old").unwrap();
        let status = std::process::Command::new("chflags")
            .args(["hidden"])
            .arg(&path)
            .status()
            .unwrap();
        assert!(status.success());

        write_atomic(&path, "new").unwrap();

        assert_eq!(std::fs::read_to_string(&path).unwrap(), "new");
        assert_ne!(std::fs::metadata(&path).unwrap().st_flags() & UF_HIDDEN, 0);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn refuses_to_replace_one_name_of_a_hard_link_pair() {
        use std::os::unix::fs::MetadataExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("song.lrc");
        let other = dir.path().join("alias.lrc");
        std::fs::write(&path, "original").unwrap();
        std::fs::hard_link(&path, &other).unwrap();

        let error = write_atomic(&path, "updated").unwrap_err();

        assert!(error.to_string().contains("hard links"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original");
        assert_eq!(std::fs::read_to_string(&other).unwrap(), "original");
        assert_eq!(std::fs::metadata(&path).unwrap().nlink(), 2);
    }
}

#[cfg(all(test, windows))]
mod windows_metadata_tests {
    use super::*;
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use std::process::Command;
    #[link(name = "advapi32")]
    extern "system" {
        fn ConvertStringSecurityDescriptorToSecurityDescriptorW(
            text: *const u16,
            revision: u32,
            descriptor: *mut *mut c_void,
            size: *mut u32,
        ) -> i32;
        fn SetFileSecurityW(path: *const u16, information: u32, descriptor: *mut c_void) -> i32;
        fn GetSecurityDescriptorDacl(
            descriptor: *mut c_void,
            present: *mut i32,
            dacl: *mut *mut c_void,
            defaulted: *mut i32,
        ) -> i32;
        fn GetSecurityDescriptorControl(
            descriptor: *mut c_void,
            control: *mut u16,
            revision: *mut u32,
        ) -> i32;
        fn GetFileSecurityW(
            path: *const u16,
            information: u32,
            descriptor: *mut c_void,
            size: u32,
            needed: *mut u32,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(memory: *mut c_void) -> *mut c_void;
    }
    fn wide(path: &Path) -> Vec<u16> {
        path.as_os_str().encode_wide().chain(Some(0)).collect()
    }
    fn create_junction(link: &Path, target: &Path) -> io::Result<()> {
        let output = Command::new("cmd.exe")
            .args(["/C", "mklink", "/J"])
            .arg(link)
            .arg(target)
            .output()?;
        if output.status.success() {
            Ok(())
        } else {
            Err(io::Error::other(format!(
                "Failed to create test junction: {}{}",
                String::from_utf8_lossy(&output.stdout),
                String::from_utf8_lossy(&output.stderr)
            )))
        }
    }
    fn dacl(path: &Path) -> (bool, Vec<u8>) {
        let path = wide(path);
        let mut needed = 0;
        unsafe {
            GetFileSecurityW(path.as_ptr(), 4, std::ptr::null_mut(), 0, &mut needed);
        }
        assert!(needed > 0);
        let mut result = vec![0u8; needed as usize];
        assert_ne!(
            unsafe {
                GetFileSecurityW(
                    path.as_ptr(),
                    4,
                    result.as_mut_ptr().cast(),
                    needed,
                    &mut needed,
                )
            },
            0
        );
        let mut present = 0;
        let mut acl: *mut c_void = std::ptr::null_mut();
        let mut defaulted = 0;
        let mut control = 0;
        let mut revision = 0;
        assert_ne!(
            unsafe {
                GetSecurityDescriptorDacl(
                    result.as_mut_ptr().cast(),
                    &mut present,
                    &mut acl,
                    &mut defaulted,
                )
            },
            0
        );
        assert_ne!(present, 0);
        assert!(!acl.is_null());
        assert_ne!(
            unsafe {
                GetSecurityDescriptorControl(
                    result.as_mut_ptr().cast(),
                    &mut control,
                    &mut revision,
                )
            },
            0
        );
        // Compare effective ACL bytes and protection, not Windows' bookkeeping
        // flags such as SE_DACL_AUTO_INHERITED added by ReplaceFile.
        let acl_size = unsafe { std::ptr::read_unaligned(acl.cast::<u16>().add(1)) } as usize;
        let acl = unsafe { std::slice::from_raw_parts(acl.cast::<u8>(), acl_size) }.to_vec();
        (control & 0x1000 != 0, acl)
    }
    #[test]
    fn failed_replacement_preserves_original_and_cleans_temporary_path() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("locked.lrc");
        fs::write(&target, "original").unwrap();
        let lock = OpenOptions::new()
            .read(true)
            .share_mode(3)
            .open(&target)
            .unwrap();
        assert!(write_atomic(&target, "updated").is_err());
        assert_eq!(fs::read_to_string(&target).unwrap(), "original");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        drop(lock);
        write_atomic(&target, "updated").unwrap();
        assert_eq!(fs::read_to_string(&target).unwrap(), "updated");
    }

    #[test]
    fn replacing_a_hard_link_name_does_not_detach_its_alias() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("lyrics.lrc");
        let alias = dir.path().join("alias.lrc");
        fs::write(&target, "original").unwrap();
        fs::hard_link(&target, &alias).unwrap();

        let error = write_atomic(&target, "updated").unwrap_err();
        assert!(error.to_string().contains("hard links"), "{error}");
        assert_eq!(fs::read_to_string(&target).unwrap(), "original");
        assert_eq!(fs::read_to_string(&alias).unwrap(), "original");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
    }

    #[test]
    fn replacement_preserves_explicit_dacl_and_alternate_streams() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("private.lrc");
        fs::write(&target, "original").unwrap();
        let stream = dir.path().join("private.lrc:review-note");
        fs::write(&stream, "keep stream").unwrap();
        let sddl: Vec<u16> = "D:P(A;;FA;;;OW)".encode_utf16().chain(Some(0)).collect();
        let mut descriptor = std::ptr::null_mut();
        assert_ne!(
            unsafe {
                ConvertStringSecurityDescriptorToSecurityDescriptorW(
                    sddl.as_ptr(),
                    1,
                    &mut descriptor,
                    std::ptr::null_mut(),
                )
            },
            0
        );
        let result = unsafe { SetFileSecurityW(wide(&target).as_ptr(), 0x80000004, descriptor) };
        unsafe {
            LocalFree(descriptor);
        }
        assert_ne!(result, 0, "{}", io::Error::last_os_error());
        let before = dacl(&target);
        assert!(before.0, "fixture DACL must be protected from inheritance");
        write_atomic(&target, "updated").unwrap();
        assert_eq!(fs::read_to_string(&target).unwrap(), "updated");
        assert_eq!(
            dacl(&target),
            before,
            "explicit security descriptor must survive save"
        );
        assert_eq!(fs::read_to_string(&stream).unwrap(), "keep stream");
    }

    #[test]
    fn retargeting_parent_junction_during_new_save_keeps_original_destination() {
        let dir = tempfile::tempdir().unwrap();
        let selected = dir.path().join("selected");
        let approved = dir.path().join("approved");
        let alternate = dir.path().join("alternate");
        fs::create_dir(&approved).unwrap();
        fs::create_dir(&alternate).unwrap();
        create_junction(&selected, &approved).unwrap();

        write_with(&selected.join("new.lrc"), |stage| {
            stage.write_all(b"intended lyrics")?;
            let staged_name = fs::read_dir(&approved)?
                .next()
                .ok_or_else(|| io::Error::other("Missing staged lyric file"))??
                .file_name();
            fs::write(alternate.join(staged_name), b"decoy stage bytes")?;
            fs::remove_dir(&selected)?;
            create_junction(&selected, &alternate)?;
            Ok(())
        })
        .unwrap();

        assert_eq!(fs::read(approved.join("new.lrc")).unwrap(), b"intended lyrics");
        assert!(!alternate.join("new.lrc").exists());
        assert_eq!(fs::read_dir(&approved).unwrap().count(), 1);
        let decoys: Vec<_> = fs::read_dir(&alternate).unwrap().collect();
        assert_eq!(decoys.len(), 1);
        assert_eq!(
            fs::read(decoys[0].as_ref().unwrap().path()).unwrap(),
            b"decoy stage bytes"
        );

        write_atomic(&approved.join("control.lrc"), "stable path").unwrap();
        assert_eq!(
            fs::read(approved.join("control.lrc")).unwrap(),
            b"stable path"
        );
    }
}
