//! Cooperative writers share one OS lock per worktree, including sibling vaults.
#[path = "guarded_metadata.rs"]
mod metadata;
use fs2::FileExt;
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

pub(crate) fn file_revision(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

pub(crate) fn io_code(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::NotFound => "missing",
        io::ErrorKind::PermissionDenied => "read_only",
        _ => "io",
    }
    .into()
}

// A gitfile (linked worktree/submodule) counts as metadata too. A broken
// pointer, unreadable ancestor or failed provider must not look like a gitless vault.
fn worktree(root: &Path) -> Result<(PathBuf, bool), String> {
    let canonical = root.canonicalize().map_err(io_code)?;
    for ancestor in canonical.ancestors() {
        match fs::symlink_metadata(ancestor.join(".git")) {
            Ok(_) => {
                let workspace = crate::git::GitWorkspace::resolve(&canonical)
                    .map_err(|_| "unavailable")?
                    .ok_or("unavailable")?;
                if workspace.git_root() != ancestor {
                    return Err("unavailable".into());
                }
                return Ok((workspace.git_root().into(), true));
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(_) => return Err("unavailable".into()),
        }
    }
    Ok((canonical, false))
}

#[cfg(not(test))]
fn lock_directory() -> Result<PathBuf, String> {
    dirs::state_dir()
        .or_else(dirs::data_local_dir)
        .map(|p| p.join("io.github.hdoria.metis").join("worktree-locks"))
        .ok_or_else(|| "unavailable".into())
}

#[cfg(test)]
fn lock_directory() -> Result<PathBuf, String> {
    static DIR: std::sync::OnceLock<tempfile::TempDir> = std::sync::OnceLock::new();
    // Only the two re-executed libtest children share this disposable directory.
    if let Some(directory) = std::env::var_os("METIS_TEST_KANBAN_LOCK_DIRECTORY") {
        let locks = PathBuf::from(directory).canonicalize().map_err(io_code)?;
        let scratch = locks.parent().ok_or("unavailable")?;
        let temp = std::env::temp_dir().canonicalize().map_err(io_code)?;
        let named_scratch = scratch
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n.starts_with("metis-kanban-"));
        if !named_scratch || scratch.parent() != Some(&temp) {
            return Err("unavailable".into());
        }
        if locks.file_name() != Some("locks".as_ref()) || !locks.is_dir() {
            return Err("unavailable".into());
        }
        return Ok(locks);
    }
    Ok(DIR
        .get_or_init(|| tempfile::tempdir().unwrap())
        .path()
        .to_owned())
}

#[derive(Debug)]
struct WorktreeLock(File);

impl Drop for WorktreeLock {
    fn drop(&mut self) {
        // Release before closing: another thread may have forked a child that
        // still holds the same file description until exec. OS close covers exit.
        let _ = FileExt::unlock(&self.0);
    }
}

fn acquire(root: &Path, directory: &Path) -> Result<WorktreeLock, String> {
    fs::create_dir_all(directory).map_err(io_code)?;
    let path = directory.join(file_revision(root.as_os_str().as_encoded_bytes()));
    let file = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(path)
        .map_err(io_code)?;
    FileExt::try_lock_exclusive(&file).map_err(|error| {
        if error.raw_os_error() == fs2::lock_contended_error().raw_os_error() {
            "busy"
        } else {
            "io"
        }
    })?;
    Ok(WorktreeLock(file))
}

pub(crate) fn with_worktree_mutation<T>(
    roots: &[&Path],
    operation: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let keys = roots
        .iter()
        .map(|root| worktree(root).map(|w| w.0))
        .collect::<Result<Vec<_>, _>>()?;
    with_lock_keys(keys.clone(), || {
        for (root, key) in roots.iter().zip(keys) {
            if worktree(root)?.0 != key {
                return Err("busy".into());
            }
        }
        operation()
    })
}

// Provisioning can turn a new directory inside an existing worktree into a
// worktree of its own. Cover both addresses throughout clone/init and seeding.
pub(crate) fn with_new_worktree<T>(
    target: &Path,
    operation: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let mut tail = Vec::new();
    let absolute = if target.is_absolute() {
        target.to_path_buf()
    } else {
        std::env::current_dir().map_err(io_code)?.join(target)
    };
    let mut ancestor = absolute.as_path();
    while !ancestor.try_exists().map_err(io_code)? {
        tail.push(ancestor.file_name().ok_or("ineligible")?);
        ancestor = ancestor.parent().ok_or("ineligible")?;
    }
    let mut destination = ancestor.canonicalize().map_err(io_code)?;
    for part in tail.into_iter().rev() {
        destination.push(part);
    }
    let (enclosing, git) = worktree(ancestor)?;
    let mut keys = vec![destination];
    if git {
        keys.push(enclosing);
    }
    with_lock_keys(keys, operation)
}

fn with_lock_keys<T>(
    mut keys: Vec<PathBuf>,
    operation: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    keys.sort();
    keys.dedup();
    let directory = lock_directory()?;
    let _locks = keys
        .iter()
        .map(|key| acquire(key, &directory))
        .collect::<Result<Vec<_>, _>>()?;
    operation()
}

pub(crate) fn check_git_state(root: &Path) -> Result<(), String> {
    let (repo, is_git) = worktree(root)?;
    if is_git {
        crate::git::check_write_state(&repo)?;
    }
    Ok(())
}

#[derive(PartialEq, Eq)]
struct ExistingTarget {
    handle: same_file::Handle,
    bytes: Vec<u8>,
    permissions: fs::Permissions,
    #[cfg(unix)]
    change_time: (i64, i64),
}

fn read_target(root: &Path, path: &Path) -> Result<ExistingTarget, String> {
    let root = root.canonicalize().map_err(io_code)?;
    let parent = path
        .parent()
        .ok_or("ineligible")?
        .canonicalize()
        .map_err(io_code)?;
    if !parent.starts_with(&root) {
        return Err("ineligible".into());
    }
    let metadata = path.symlink_metadata().map_err(io_code)?;
    if !metadata.is_file() || !path.canonicalize().map_err(io_code)?.starts_with(&root) {
        return Err("ineligible".into());
    }
    let mut handle = same_file::Handle::from_file(
        OpenOptions::new()
            .read(true)
            .write(true)
            .open(path)
            .map_err(io_code)?,
    )
    .map_err(io_code)?;
    let metadata = handle.as_file().metadata().map_err(io_code)?;
    let permissions = metadata.permissions();
    #[cfg(unix)]
    let change_time = {
        use std::os::unix::fs::MetadataExt;
        (metadata.ctime(), metadata.ctime_nsec())
    };
    if permissions.readonly() {
        return Err("read_only".into());
    }
    let mut bytes = Vec::new();
    handle
        .as_file_mut()
        .read_to_end(&mut bytes)
        .map_err(io_code)?;
    Ok(ExistingTarget {
        handle,
        bytes,
        permissions,
        #[cfg(unix)]
        change_time,
    })
}

fn read_at_revision(
    root: &Path,
    target: &Path,
    expected_revision: &str,
) -> Result<ExistingTarget, String> {
    check_git_state(root)?;
    let original = read_target(root, target)?;
    if file_revision(&original.bytes) != expected_revision {
        return Err("stale".into());
    }
    Ok(original)
}

/// The caller holds the worktree lock through the revision check and removal.
pub(crate) fn remove_existing_checked(
    root: &Path,
    target: &Path,
    expected_revision: &str,
) -> Result<(), String> {
    let original = match read_at_revision(root, target, expected_revision) {
        Ok(original) => original,
        Err(error) if error == "missing" => return Ok(()),
        Err(error) => return Err(error),
    };
    check_git_state(root)?;
    if read_target(root, target)? != original {
        return Err("stale".into());
    }
    fs::remove_file(target).map_err(io_code)
}

/// The caller holds the worktree lock through the transform and publish.
/// A noncooperating process can still race the final check and rename.
pub(crate) fn replace_existing_checked(
    root: &Path,
    target: &Path,
    expected_revision: &str,
    transform: impl FnOnce(&[u8]) -> Result<Vec<u8>, String>,
) -> Result<(), String> {
    let original = read_at_revision(root, target, expected_revision)?;
    let replacement = transform(&original.bytes)?;
    let revalidate = || {
        check_git_state(root)?;
        if read_target(root, target)? != original {
            return Err("stale".into());
        }
        Ok(())
    };
    if replacement == original.bytes {
        return revalidate();
    }
    let mut staged =
        tempfile::NamedTempFile::new_in(target.parent().ok_or("ineligible")?).map_err(io_code)?;
    staged.write_all(&replacement).map_err(io_code)?;
    metadata::preserve(original.handle.as_file(), staged.as_file()).map_err(io_code)?;
    staged.as_file().sync_all().map_err(io_code)?;
    revalidate()?;
    metadata::publish(staged, target, &original.handle).map_err(io_code)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn write(root: &Path, target: &Path, base: &str, new: &[u8]) -> Result<(), String> {
        with_worktree_mutation(&[root], || {
            replace_existing_checked(root, target, base, |_| Ok(new.to_vec()))
        })
    }

    fn git(root: &Path, args: &[&str]) {
        assert!(Command::new("git")
            .current_dir(root)
            .args(args)
            .output()
            .unwrap()
            .status
            .success());
    }

    #[test]
    fn offline_writers_share_a_baseline_but_only_one_can_commit() {
        let vault = tempfile::tempdir().unwrap();
        let file = vault.path().join("view.yml");
        fs::write(&file, b"abc").unwrap();
        let base = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        let start = std::sync::Barrier::new(2);
        std::thread::scope(|scope| {
            let writers: Vec<_> = [b'a', b'b']
                .iter()
                .map(|value| {
                    scope.spawn(|| {
                        start.wait();
                        write(vault.path(), &file, base, &[*value])
                    })
                })
                .collect();
            let results: Vec<_> = writers.into_iter().map(|w| w.join().unwrap()).collect();
            assert_eq!(results.iter().filter(|r| r.is_ok()).count(), 1);
            let failure = results.into_iter().find_map(Result::err).unwrap();
            assert!(matches!(failure.as_str(), "stale" | "busy"));
        });
        assert!(matches!(fs::read(&file).unwrap().as_slice(), b"a" | b"b"));
        fs::remove_file(&file).unwrap();
        assert_eq!(
            write(vault.path(), &file, base, b"x"),
            Err("missing".into())
        );
        assert!(!file.exists());
    }

    #[test]
    fn rejects_readonly_and_rechecks_after_transform() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, b"old").unwrap();
        let base = file_revision(b"old");
        let result = with_worktree_mutation(&[dir.path()], || {
            replace_existing_checked(dir.path(), &note, &base, |_| {
                fs::write(&note, b"external").unwrap();
                Ok(b"replacement".to_vec())
            })
        });
        assert_eq!(result, Err("stale".into()));
        let writable = note.metadata().unwrap().permissions();
        let mut readonly = writable.clone();
        readonly.set_readonly(true);
        fs::set_permissions(&note, readonly).unwrap();
        assert_eq!(
            write(dir.path(), &note, &file_revision(b"external"), b"mine"),
            Err("read_only".into())
        );
        fs::set_permissions(&note, writable).unwrap();
        assert_eq!(fs::read(&note).unwrap(), b"external");
    }

    #[cfg(unix)]
    #[test]
    fn refuses_symlink_target_and_escaping_parent() {
        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let actual = outside.path().join("note.md");
        fs::write(&actual, b"old").unwrap();
        std::os::unix::fs::symlink(&actual, root.path().join("linked")).unwrap();
        std::os::unix::fs::symlink(outside.path(), root.path().join("folder")).unwrap();
        for path in ["linked", "folder/note.md"] {
            assert_eq!(
                write(
                    root.path(),
                    &root.path().join(path),
                    &file_revision(b"old"),
                    b"new"
                ),
                Err("ineligible".into())
            );
        }
        assert_eq!(fs::read(actual).unwrap(), b"old");
    }

    #[test]
    fn sibling_vault_refuses_a_held_pull_and_git_conflict_states() {
        let root = tempfile::tempdir().unwrap();
        git(root.path(), &["init"]);
        let left = root.path().join("left");
        let right = root.path().join("right");
        fs::create_dir(&left).unwrap();
        fs::create_dir(&right).unwrap();
        let note = right.join("note.md");
        fs::write(&note, b"old").unwrap();
        let base = file_revision(b"old");
        let gate = std::sync::Barrier::new(2);
        std::thread::scope(|scope| {
            let pull = scope.spawn(|| {
                with_worktree_mutation(&[&left], || {
                    gate.wait();
                    gate.wait();
                    Ok(())
                })
            });
            gate.wait();
            let result = write(&right, &note, &base, b"new");
            gate.wait();
            pull.join().unwrap().unwrap();
            assert_eq!(result, Err("busy".into()));
        });
        for state in ["MERGE_HEAD", "rebase-merge", "rebase-apply"] {
            let marker = root.path().join(".git").join(state);
            fs::write(&marker, b"").unwrap();
            assert_eq!(
                write(&right, &note, &base, b"new"),
                Err("git_conflict".into())
            );
            fs::remove_file(marker).unwrap();
        }
        fs::write(left.join("other.md"), b"base").unwrap();
        git(root.path(), &["add", "left/other.md"]);
        let oid = Command::new("git")
            .current_dir(root.path())
            .args(["rev-parse", ":left/other.md"])
            .output()
            .unwrap();
        let oid = String::from_utf8(oid.stdout).unwrap();
        let record = format!("100644 {} 2\tleft/name\twith tab.md\0", oid.trim());
        let mut child = Command::new("git")
            .current_dir(root.path())
            .args(["update-index", "-z", "--index-info"])
            .stdin(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(record.as_bytes())
            .unwrap();
        assert!(child.wait().unwrap().success());
        assert_eq!(
            write(&right, &note, &base, b"new"),
            Err("git_conflict".into())
        );
        assert_eq!(fs::read(&note).unwrap(), b"old");
    }

    #[cfg(unix)]
    #[test]
    fn linked_worktree_cannot_ignore_an_unreadable_merge_marker() {
        use std::os::unix::fs::symlink;

        let dir = tempfile::tempdir().unwrap();
        let repo = dir.path().join("repo");
        let linked = dir.path().join("linked");
        fs::create_dir(&repo).unwrap();
        git(&repo, &["init", "-q"]);
        git(
            &repo,
            &[
                "-c",
                "user.name=fixture",
                "-c",
                "user.email=fixture@example.invalid",
                "commit",
                "--allow-empty",
                "-m",
                "fixture",
            ],
        );
        git(
            &repo,
            &["worktree", "add", "--detach", linked.to_str().unwrap()],
        );
        let note = linked.join("note.md");
        fs::write(&note, b"original").unwrap();
        symlink(
            "missing-target",
            repo.join(".git/worktrees/linked/MERGE_HEAD"),
        )
        .unwrap();
        let failure = write(&linked, &note, &file_revision(b"original"), b"new").unwrap_err();
        assert!(matches!(failure.as_str(), "git_conflict" | "unavailable"));
        assert_eq!(fs::read(note).unwrap(), b"original");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn guarded_save_retains_acl_and_extended_attribute() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("Example.md");
        fs::write(&note, b"old").unwrap();
        let run = |command: &str, args: &[&str]| {
            let result = Command::new(command)
                .args(args)
                .arg(&note)
                .output()
                .unwrap();
            assert!(result.status.success(), "{:?}", result.stderr);
            String::from_utf8(result.stdout).unwrap()
        };
        let old_time = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(123456);
        File::open(&note).unwrap().set_modified(old_time).unwrap();
        run("chmod", &["+a", "everyone deny execute"]);
        run("xattr", &["-w", "org.example.metis.tag", "fixture"]);
        write(dir.path(), &note, &file_revision(b"old"), b"new").unwrap();
        assert!(note.metadata().unwrap().modified().unwrap() > old_time);
        assert!(run("ls", &["-le"]).contains("everyone deny execute"));
        assert_eq!(
            run("xattr", &["-p", "org.example.metis.tag"]).trim(),
            "fixture"
        );
        assert_eq!(fs::read(&note).unwrap(), b"new");
        let plain = dir.path().join("plain.md");
        fs::write(&plain, b"old").unwrap();
        write(dir.path(), &plain, &file_revision(b"old"), b"new").unwrap();
        assert_eq!(fs::read(plain).unwrap(), b"new");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn target_handle_checks_effective_write_permission_without_truncating() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("owned.md");
        fs::write(&note, "original").unwrap();
        let user = Command::new("id").arg("-un").output().unwrap();
        let ace = format!(
            "user:{} deny write",
            std::str::from_utf8(&user.stdout).unwrap().trim()
        );
        assert!(Command::new("chmod")
            .args(["+a", &ace])
            .arg(&note)
            .status()
            .unwrap()
            .success());
        let rejected = read_target(dir.path(), &note).err();
        assert!(Command::new("chmod")
            .arg("-N")
            .arg(&note)
            .status()
            .unwrap()
            .success());
        assert_eq!(rejected.as_deref(), Some("read_only"));
        assert_eq!(fs::read(&note).unwrap(), b"original");
    }

    #[test]
    fn process_exit_releases_the_same_lock_file() {
        const CHILD: &str = "METIS_GUARD_TEST_CHILD";
        if let Some(work) = std::env::var_os(CHILD) {
            let directory = PathBuf::from(work);
            let _lock = acquire(&directory, &directory).unwrap();
            fs::write(directory.join("ready"), b"").unwrap();
            loop {
                std::thread::park();
            }
        }
        let directory = tempfile::tempdir().unwrap();
        let mut child = Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "vault::guarded_write::tests::process_exit_releases_the_same_lock_file",
            ])
            .env(CHILD, directory.path())
            .spawn()
            .unwrap();
        let timeout = std::time::Instant::now() + std::time::Duration::from_secs(10);
        while !directory.path().join("ready").exists() && std::time::Instant::now() < timeout {
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        let ready = directory.path().join("ready").exists();
        let blocked = acquire(directory.path(), directory.path());
        let _ = child.kill();
        child.wait().unwrap();
        assert!(ready);
        assert_eq!(blocked.unwrap_err(), "busy");
        acquire(directory.path(), directory.path()).unwrap();
    }
}
