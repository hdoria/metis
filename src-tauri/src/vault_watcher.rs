use std::collections::HashMap;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use crate::vault::write_scope::WriteScope;
use serde::Serialize;

pub const VAULT_CHANGED_EVENT: &str = "vault-changed";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct VaultChangedPayload {
    vault_path: String,
    paths: Vec<String>,
}

fn has_ignored_component(path: &Path) -> bool {
    path.components().any(|part| {
        let component = part.as_os_str();
        component == OsStr::new(".git") || component == OsStr::new("node_modules")
    })
}

fn is_temp_file_name(name: &OsStr) -> bool {
    let Some(name) = name.to_str() else {
        return false;
    };
    is_exact_temp_file_name(name) || has_temp_file_prefix(name) || has_temp_file_suffix(name)
}

fn is_exact_temp_file_name(name: &str) -> bool {
    [".DS_Store", ".metis-rename-txn"].contains(&name)
}

fn has_temp_file_prefix(name: &str) -> bool {
    [".#", ".gitstatus."]
        .iter()
        .any(|prefix| name.starts_with(prefix))
}

fn has_temp_file_suffix(name: &str) -> bool {
    ["~", ".tmp", ".swp", ".swx", ".icloud"]
        .iter()
        .any(|suffix| name.ends_with(suffix))
}

/// Resolve the real git directory for `vault_path`. Handles three cases:
/// - regular `.git/` directory
/// - `.git` symlink (e.g. the iCloud `.git -> .git.nosync` workaround)
/// - `.git` file containing `gitdir: <path>` (worktrees, submodules)
fn resolve_git_dir(vault_path: &Path) -> Option<PathBuf> {
    let git_path = vault_path.join(".git");
    if let Ok(target) = std::fs::read_link(&git_path) {
        let resolved = if target.is_absolute() {
            target
        } else {
            vault_path.join(target)
        };
        return Some(resolved);
    }
    if git_path.is_dir() {
        return Some(git_path);
    }
    let content = std::fs::read_to_string(&git_path).ok()?;
    let rest = content.lines().next()?.strip_prefix("gitdir:")?.trim();
    let target = Path::new(rest);
    Some(if target.is_absolute() {
        target.to_path_buf()
    } else {
        vault_path.join(target)
    })
}

fn is_watchable_path(path: &Path, git_dir: Option<&Path>) -> bool {
    if has_ignored_component(path) {
        return false;
    }
    if let Some(git_dir) = git_dir {
        if path.starts_with(git_dir) {
            return false;
        }
    }
    match path.file_name() {
        Some(name) => !is_temp_file_name(name),
        None => true,
    }
}

#[derive(PartialEq)]
enum ContentFingerprint {
    Bytes([u8; 32]),
    Metadata(Option<SystemTime>, u64),
}

impl ContentFingerprint {
    fn read_bytes(target: &Path) -> Option<Self> {
        use sha2::{Digest, Sha256};

        let mut file = same_file::Handle::from_file(std::fs::File::open(target).ok()?).ok()?;
        // The canonical target may have been replaced with a link while opening.
        // Validate the opened file before reading any of its bytes.
        let same_target = same_file::Handle::from_path(target).ok()? == file
            && target.canonicalize().ok()? == target;
        if !same_target || !file.as_file().metadata().ok()?.is_file() {
            return None;
        }
        let mut digest = Sha256::new();
        std::io::copy(file.as_file_mut(), &mut digest).ok()?;
        Some(Self::Bytes(digest.finalize().into()))
    }
}

struct ContentFingerprints {
    root: PathBuf,
    #[cfg(test)]
    registered_roots: Option<Vec<PathBuf>>,
    seen: HashMap<PathBuf, ContentFingerprint>,
}

impl ContentFingerprints {
    fn new(root: &Path) -> Self {
        Self {
            root: root.to_owned(),
            #[cfg(test)]
            registered_roots: None,
            seen: HashMap::new(),
        }
    }

    fn current_scope(&self) -> Option<WriteScope> {
        #[cfg(test)]
        if let Some(roots) = &self.registered_roots {
            return WriteScope::from_registered(&self.root, roots.clone()).ok();
        }
        WriteScope::registered(&self.root).ok()
    }

    fn fingerprint(
        &self,
        path: &Path,
        metadata: &std::fs::Metadata,
        document_candidate: bool,
    ) -> Option<ContentFingerprint> {
        use crate::frontmatter::is_markdown_path;

        let time_and_size = ContentFingerprint::Metadata(metadata.modified().ok(), metadata.len());
        if !document_candidate {
            return Some(time_and_size);
        }
        if !metadata.is_file() {
            return None;
        }
        let scope = self.current_scope()?;
        let target = scope.resolve(path).ok()?;
        // An internal directory alias can also point into ignored Git metadata.
        let git_dir = resolve_git_dir(scope.root()).and_then(|dir| dir.canonicalize().ok());
        if !is_watchable_path(&target, git_dir.as_deref()) {
            return None;
        }
        if !is_markdown_path(&target)
            && !crate::vault::is_saved_view_path(&scope, path, &target).ok()?
        {
            return Some(time_and_size);
        }
        ContentFingerprint::read_bytes(&target)
    }

    fn modified_content(&mut self, path: &Path) -> bool {
        let document_candidate = crate::frontmatter::is_markdown_path(path)
            || path.extension() == Some(OsStr::new("yml"));
        let metadata = if document_candidate {
            path.symlink_metadata()
        } else {
            path.metadata()
        };
        let Ok(metadata) = metadata else {
            self.forget(path);
            return true;
        };
        if metadata.is_dir() {
            return self.seen.remove(path).is_some();
        }
        let fingerprint = self.fingerprint(path, &metadata, document_candidate);
        let previous = self.seen.remove(path);
        let changed = previous.is_none() || previous != fingerprint;
        if let Some(fingerprint) = fingerprint {
            self.seen.insert(path.to_owned(), fingerprint);
        }
        changed
    }

    fn byte_change_or_unknown(&mut self, path: &Path) -> bool {
        self.modified_content(path)
            || !matches!(self.seen.get(path), Some(ContentFingerprint::Bytes(_)))
    }

    fn forget(&mut self, path: &Path) {
        self.seen.remove(path);
    }
}

#[cfg(desktop)]
mod desktop {
    use std::collections::HashSet;
    use std::sync::Mutex;

    use notify::event::ModifyKind;
    use notify::{
        recommended_watcher, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher,
    };
    use tauri::Emitter;

    use super::{
        is_watchable_path, resolve_git_dir, ContentFingerprints, Path, PathBuf,
        VaultChangedPayload, VAULT_CHANGED_EVENT,
    };

    struct ActiveVaultWatcher {
        owners: HashSet<String>,
        path: PathBuf,
        _watcher: RecommendedWatcher,
    }

    fn register_watcher_owner(owners: &mut HashSet<String>, owner: &str) {
        owners.insert(owner.to_string());
    }

    fn unregister_watcher_owner(owners: &mut HashSet<String>, owner: &str) -> bool {
        owners.remove(owner);
        owners.is_empty()
    }

    pub struct VaultWatcherState {
        active: Mutex<Vec<ActiveVaultWatcher>>,
    }

    impl Default for VaultWatcherState {
        fn default() -> Self {
            Self::new()
        }
    }

    impl VaultWatcherState {
        pub fn new() -> Self {
            Self {
                active: Mutex::new(Vec::new()),
            }
        }
    }

    fn validate_vault_path(vault_path: PathBuf) -> Result<PathBuf, String> {
        if vault_path.as_os_str().is_empty() {
            return Err("Vault path is required".to_string());
        }
        if !vault_path.is_dir() {
            return Err(format!(
                "Vault path is not a directory: {}",
                vault_path.display()
            ));
        }
        Ok(vault_path)
    }

    fn should_emit_event(event: &Event) -> bool {
        !matches!(event.kind, EventKind::Access(_))
    }

    fn is_content_change(
        kind: &EventKind,
        path: &Path,
        fingerprints: &mut ContentFingerprints,
    ) -> bool {
        match kind {
            EventKind::Any => fingerprints.byte_change_or_unknown(path),
            EventKind::Modify(ModifyKind::Any | ModifyKind::Metadata(_)) => {
                fingerprints.modified_content(path)
            }
            EventKind::Remove(_) => {
                fingerprints.forget(path);
                true
            }
            _ => {
                fingerprints.modified_content(path);
                true
            }
        }
    }

    fn changed_paths(
        event: Event,
        git_dir: Option<&Path>,
        fingerprints: &mut ContentFingerprints,
    ) -> Vec<String> {
        if !should_emit_event(&event) {
            return Vec::new();
        }
        let kind = event.kind;
        event
            .paths
            .into_iter()
            .filter(|path| is_watchable_path(path, git_dir))
            .filter(|path| is_content_change(&kind, path, fingerprints))
            .map(|path| path.to_string_lossy().to_string())
            .collect()
    }

    fn emit_vault_change(app: &tauri::AppHandle, vault_path: &Path, paths: Vec<String>) {
        if paths.is_empty() {
            return;
        }
        let payload = VaultChangedPayload {
            vault_path: vault_path.to_string_lossy().to_string(),
            paths,
        };
        if let Err(err) = app.emit(VAULT_CHANGED_EVENT, payload) {
            log::warn!("Failed to emit vault watcher event: {}", err);
        }
    }

    pub fn start(
        app: tauri::AppHandle,
        state: tauri::State<'_, VaultWatcherState>,
        owner: &str,
        path: PathBuf,
    ) -> Result<(), String> {
        let vault_path = validate_vault_path(path)?;
        let mut active = state
            .active
            .lock()
            .map_err(|_| "Failed to lock vault watcher state".to_string())?;
        if let Some(watcher) = active.iter_mut().find(|watcher| watcher.path == vault_path) {
            register_watcher_owner(&mut watcher.owners, owner);
            return Ok(());
        }

        let event_vault_path = vault_path.clone();
        let event_git_dir = resolve_git_dir(&vault_path);
        let event_app = app.clone();
        let mut fingerprints = ContentFingerprints::new(&vault_path);
        let mut watcher = recommended_watcher(move |event| match event {
            Ok(event) => emit_vault_change(
                &event_app,
                &event_vault_path,
                changed_paths(event, event_git_dir.as_deref(), &mut fingerprints),
            ),
            Err(err) => log::warn!("Vault watcher event failed: {}", err),
        })
        .map_err(|err| format!("Failed to create vault watcher: {err}"))?;
        watcher
            .watch(&vault_path, RecursiveMode::Recursive)
            .map_err(|err| format!("Failed to watch {}: {err}", vault_path.display()))?;

        active.push(ActiveVaultWatcher {
            owners: HashSet::from([owner.to_string()]),
            path: vault_path,
            _watcher: watcher,
        });
        Ok(())
    }

    pub fn stop(state: tauri::State<'_, VaultWatcherState>, owner: &str) -> Result<(), String> {
        let mut active = state
            .active
            .lock()
            .map_err(|_| "Failed to lock vault watcher state".to_string())?;
        active.retain_mut(|watcher| !unregister_watcher_owner(&mut watcher.owners, owner));
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        include!("vault_watcher_desktop_tests.rs");
    }
}

#[cfg(not(desktop))]
mod mobile {
    use super::PathBuf;

    pub struct VaultWatcherState;

    impl Default for VaultWatcherState {
        fn default() -> Self {
            Self::new()
        }
    }

    impl VaultWatcherState {
        pub fn new() -> Self {
            Self
        }
    }

    pub fn start(_path: PathBuf) -> Result<(), String> {
        Ok(())
    }

    pub fn stop() -> Result<(), String> {
        Ok(())
    }
}

#[cfg(desktop)]
pub use desktop::VaultWatcherState;
#[cfg(not(desktop))]
pub use mobile::VaultWatcherState;

#[cfg(desktop)]
#[tauri::command]
pub fn start_vault_watcher(
    app: tauri::AppHandle,
    state: tauri::State<'_, VaultWatcherState>,
    window: tauri::Window,
    path: PathBuf,
) -> Result<(), String> {
    desktop::start(app, state, window.label(), path)
}

#[cfg(desktop)]
#[tauri::command]
pub fn stop_vault_watcher(
    state: tauri::State<'_, VaultWatcherState>,
    window: tauri::Window,
) -> Result<(), String> {
    desktop::stop(state, window.label())
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn start_vault_watcher(_window: tauri::Window, path: PathBuf) -> Result<(), String> {
    mobile::start(path)
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn stop_vault_watcher(_window: tauri::Window) -> Result<(), String> {
    mobile::stop()
}

#[cfg(test)]
mod tests {
    use super::{is_watchable_path, resolve_git_dir};
    use std::path::{Path, PathBuf};

    #[test]
    fn ignores_git_and_dependency_directory_changes() {
        assert!(!is_watchable_path(Path::new(".git/index.lock"), None));
        assert!(!is_watchable_path(
            Path::new("node_modules/package/index.js"),
            None
        ));
    }

    #[test]
    fn ignores_common_temporary_files() {
        assert!(!is_watchable_path(Path::new("note.md.tmp"), None));
        assert!(!is_watchable_path(Path::new("note.md.swp"), None));
        assert!(!is_watchable_path(Path::new("draft.md~"), None));
        assert!(!is_watchable_path(Path::new(".DS_Store"), None));
        assert!(!is_watchable_path(Path::new(".metis-rename-txn"), None));
        assert!(!is_watchable_path(Path::new(".gitstatus.KASSUJ"), None));
        assert!(!is_watchable_path(Path::new("notes/draft.md.icloud"), None));
    }

    #[test]
    fn keeps_notes_assets_and_saved_views_watchable() {
        assert!(is_watchable_path(Path::new("notes/day.md"), None));
        assert!(is_watchable_path(Path::new("attachments/image.png"), None));
        assert!(is_watchable_path(Path::new("views/work.yml"), None));
    }

    #[test]
    fn ignores_paths_inside_resolved_git_dir() {
        // .git -> .git.nosync symlink trick used for iCloud/Dropbox vaults
        let git_dir = PathBuf::from("/vault/.git.nosync");
        assert!(!is_watchable_path(
            Path::new("/vault/.git.nosync/index.lock"),
            Some(&git_dir)
        ));
        assert!(!is_watchable_path(
            Path::new("/vault/.git.nosync/refs/remotes/origin/HEAD"),
            Some(&git_dir)
        ));
        assert!(is_watchable_path(
            Path::new("/vault/notes/day.md"),
            Some(&git_dir)
        ));
    }

    #[test]
    fn resolves_real_git_dir_through_symlink() {
        let dir = tempfile::tempdir().unwrap();
        let real_git = dir.path().join(".git.nosync");
        std::fs::create_dir(&real_git).unwrap();
        std::os::unix::fs::symlink(".git.nosync", dir.path().join(".git")).unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, dir.path().join(".git.nosync"));
    }

    #[test]
    fn resolves_real_git_dir_for_regular_directory() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join(".git")).unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, dir.path().join(".git"));
    }

    #[test]
    fn resolves_real_git_dir_for_worktree_pointer_file() {
        let dir = tempfile::tempdir().unwrap();
        let worktree_target = dir.path().join("main/.git/worktrees/foo");
        std::fs::create_dir_all(&worktree_target).unwrap();
        std::fs::write(
            dir.path().join(".git"),
            format!("gitdir: {}\n", worktree_target.display()),
        )
        .unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, worktree_target);
    }
}
