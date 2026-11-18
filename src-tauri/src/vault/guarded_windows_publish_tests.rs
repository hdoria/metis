use super::*;
use std::io::Write;
use std::path::PathBuf;
use std::time::{Duration, SystemTime};
use tempfile::TempDir;

struct Files {
    directory: TempDir,
    target: PathBuf,
    original: Handle,
    modified: SystemTime,
}

impl Files {
    fn new() -> Self {
        let directory = tempfile::tempdir().unwrap();
        let target = directory.path().join("note.md");
        fs::write(&target, b"original").unwrap();
        let original = Handle::from_file(
            fs::File::options()
                .read(true)
                .write(true)
                .open(&target)
                .unwrap(),
        )
        .unwrap();
        let modified = SystemTime::UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        original.as_file().set_modified(modified).unwrap();
        Self {
            directory,
            target,
            original,
            modified,
        }
    }

    fn publish(
        &self,
        action: impl FnOnce(&Path, &Path, &Path) -> io::Result<()>,
    ) -> io::Result<()> {
        let mut staged = NamedTempFile::new_in(self.directory.path()).unwrap();
        staged.write_all(b"updated").unwrap();
        staged.as_file().sync_all().unwrap();
        publish_with(staged, &self.target, &self.original, action)
    }

    fn assert_original(&self, path: &Path) {
        assert_eq!(Handle::from_path(path).unwrap(), self.original);
        assert_eq!(fs::read(path).unwrap(), b"original");
        assert_eq!(
            fs::metadata(path).unwrap().modified().unwrap(),
            self.modified
        );
    }

    fn assert_clean(&self) {
        assert_eq!(fs::read_dir(self.directory.path()).unwrap().count(), 1);
    }
}

#[test]
fn failure_before_or_after_backup_rename_restores_the_same_original() {
    for code in [1176, 1177, 5] {
        let files = Files::new();
        let error = files
            .publish(|target, candidate, backup| {
                assert!(!backup.exists());
                assert_eq!(fs::read(candidate)?, b"updated");
                if code == 1177 {
                    fs::rename(target, backup)?;
                }
                Err(io::Error::from_raw_os_error(code))
            })
            .unwrap_err();
        assert_eq!(error.raw_os_error(), Some(code));
        files.assert_original(&files.target);
        files.assert_clean();
    }
}

#[test]
fn occupied_destination_keeps_both_recovery_files_after_error_and_drop() {
    let files = Files::new();
    let mut paths = None;
    files
        .publish(|target, candidate, backup| {
            fs::rename(target, backup)?;
            fs::write(target, b"concurrent edit")?;
            paths = Some((candidate.to_owned(), backup.to_owned()));
            Err(io::Error::from_raw_os_error(1177))
        })
        .unwrap_err();
    let (candidate, backup) = paths.unwrap();
    assert_eq!(fs::read(&files.target).unwrap(), b"concurrent edit");
    files.assert_original(&backup);
    assert_eq!(fs::read(candidate).unwrap(), b"updated");
}

#[test]
fn successful_replacement_cleans_its_backup_and_keeps_updated_content_and_mtime() {
    let files = Files::new();
    files
        .publish(|target, candidate, backup| {
            fs::rename(target, backup)?;
            fs::rename(candidate, target)
        })
        .unwrap();
    assert_eq!(fs::read(&files.target).unwrap(), b"updated");
    assert!(fs::metadata(&files.target).unwrap().modified().unwrap() > files.modified);
    files.assert_clean();
}

#[cfg(windows)]
#[test]
fn windows_replacement_preserves_existing_named_stream() {
    let files = Files::new();
    let mut stream = files.target.clone().into_os_string();
    stream.push(":metis-metadata");
    fs::write(&stream, b"retained").unwrap();
    files.publish(replace_file).unwrap();
    assert_eq!(fs::read(&files.target).unwrap(), b"updated");
    assert_eq!(fs::read(stream).unwrap(), b"retained");
    assert!(fs::metadata(&files.target).unwrap().modified().unwrap() > files.modified);
    files.assert_clean();
}
