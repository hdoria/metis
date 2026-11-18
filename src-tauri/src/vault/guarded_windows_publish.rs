//! Windows can return an error after moving the original into its backup.
use same_file::Handle;
use std::fs;
use std::io;
use std::path::Path;
use tempfile::NamedTempFile;

pub(super) fn publish_with(
    staged: NamedTempFile,
    target: &Path,
    original: &Handle,
    replace: impl FnOnce(&Path, &Path, &Path) -> io::Result<()>,
) -> io::Result<()> {
    let directory = tempfile::Builder::new()
        .prefix(".metis-recovery-")
        .tempdir_in(target.parent().ok_or(io::ErrorKind::InvalidInput)?)?;
    let candidate = directory.path().join("candidate");
    let backup = directory.path().join("original");
    // Only the staging file is at risk until this succeeds. persist_noclobber
    // also clears Windows' temporary file attribute and disarms TempPath.
    staged
        .into_temp_path()
        .persist_noclobber(&candidate)
        .map_err(|e| e.error)?;
    // From here only explicit cleanup may run. TempDir::drop would destroy
    // both recovery copies if another writer occupied the destination.
    let directory = directory.keep();
    let result = replace(target, &candidate, &backup);
    match &result {
        Ok(()) => {
            let _ = fs::remove_file(&backup);
        }
        Err(_) => {
            restore_original(target, &backup, original)?;
            let _ = fs::remove_file(&candidate);
        }
    }
    let _ = fs::remove_dir(directory);
    result
}

fn restore_original(target: &Path, backup: &Path, original: &Handle) -> io::Result<()> {
    match Handle::from_path(backup) {
        Ok(file) if &file == original => return restore_noclobber(backup, target),
        Ok(_) => return Err(io::Error::other("unrecognized replacement backup")),
        Err(error) if error.kind() == io::ErrorKind::NotFound => (),
        Err(error) => return Err(error),
    }
    if &Handle::from_path(target)? == original {
        Ok(())
    } else {
        Err(io::Error::other("original could not be restored"))
    }
}

#[cfg(windows)]
fn wide(path: &Path) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

#[cfg(windows)]
fn check_result(result: i32) -> io::Result<()> {
    if result == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(windows)]
pub(super) fn replace_file(target: &Path, candidate: &Path, backup: &Path) -> io::Result<()> {
    use std::ptr::null;
    use windows_sys::Win32::Storage::FileSystem::ReplaceFileW;
    let (target, candidate, backup) = (wide(target), wide(candidate), wide(backup));
    // Same-volume backup and zero flags: require metadata (DACL/streams) merge.
    check_result(unsafe {
        ReplaceFileW(
            target.as_ptr(),
            candidate.as_ptr(),
            backup.as_ptr(),
            0,
            null(),
            null(),
        )
    })
}

#[cfg(windows)]
fn restore_noclobber(backup: &Path, target: &Path) -> io::Result<()> {
    use windows_sys::Win32::Storage::FileSystem::MoveFileExW;
    let (backup, target) = (wide(backup), wide(target));
    // No REPLACE_EXISTING or COPY_ALLOWED: rename this original only into a vacant name.
    check_result(unsafe { MoveFileExW(backup.as_ptr(), target.as_ptr(), 0) })
}

#[cfg(all(test, not(windows)))]
fn restore_noclobber(backup: &Path, target: &Path) -> io::Result<()> {
    fs::hard_link(backup, target)?;
    fs::remove_file(backup)
}

#[cfg(test)]
#[path = "guarded_windows_publish_tests.rs"]
mod tests;
