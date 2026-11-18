use std::collections::HashSet;

use notify::event::{
    AccessKind, CreateKind, EventAttributes, MetadataKind, ModifyKind, RemoveKind,
};
use notify::{Event, EventKind};

use super::*;

fn event(kind: EventKind, paths: &[&str]) -> Event {
    Event {
        kind,
        paths: paths.iter().map(PathBuf::from).collect(),
        attrs: EventAttributes::default(),
    }
}

#[test]
fn validate_vault_path_accepts_existing_directories_only() {
    let dir = tempfile::TempDir::new().unwrap();

    assert_eq!(
        validate_vault_path(dir.path().to_path_buf()).unwrap(),
        dir.path()
    );
    assert_eq!(
        validate_vault_path(PathBuf::new()).unwrap_err(),
        "Vault path is required"
    );
    assert!(validate_vault_path(dir.path().join("missing"))
        .unwrap_err()
        .contains("Vault path is not a directory"));
}

#[test]
fn changed_paths_ignores_access_events() {
    let paths = changed_paths(
        event(EventKind::Access(AccessKind::Read), &["notes/today.md"]),
        None,
        &mut ContentFingerprints::new(Path::new("vault")),
    );

    assert!(paths.is_empty());
}

#[test]
fn changed_paths_filters_unwatchable_paths() {
    let paths = changed_paths(
        event(
            EventKind::Create(CreateKind::File),
            &[
                ".git/index.lock",
                "node_modules/pkg/index.js",
                "notes/today.md",
            ],
        ),
        None,
        &mut ContentFingerprints::new(Path::new("vault")),
    );

    assert_eq!(paths, vec!["notes/today.md"]);
}

#[test]
fn changed_paths_filters_editor_temporary_files() {
    let paths = changed_paths(
        event(
            EventKind::Create(CreateKind::File),
            &[
                ".DS_Store",
                ".metis-rename-txn",
                ".#draft.md",
                "draft.md~",
                "draft.tmp",
                "draft.swp",
                "draft.swx",
                "notes/keep.md",
            ],
        ),
        None,
        &mut ContentFingerprints::new(Path::new("vault")),
    );

    assert_eq!(paths, vec!["notes/keep.md"]);
}

fn modify_any(path: &Path) -> Event {
    event(
        EventKind::Modify(ModifyKind::Any),
        &[path.to_str().unwrap()],
    )
}

#[test]
fn attribute_only_modifications_do_not_reach_the_frontend() {
    let dir = tempfile::TempDir::new().unwrap();
    let note = dir.path().join("note.md");
    std::fs::write(&note, "# Note\n").unwrap();
    let mut fingerprints = ContentFingerprints::new(dir.path());

    let first = changed_paths(modify_any(&note), None, &mut fingerprints);
    let mut permissions = std::fs::metadata(&note).unwrap().permissions();
    permissions.set_readonly(true);
    std::fs::set_permissions(&note, permissions).unwrap();
    let attribute_only = changed_paths(modify_any(&note), None, &mut fingerprints);

    assert_eq!(first.len(), 1);
    assert!(attribute_only.is_empty());
}

#[test]
fn ambiguous_events_observe_same_size_edits_with_restored_mtime() {
    let vault = tempfile::tempdir().unwrap();
    std::fs::create_dir(vault.path().join("views")).unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    for (relative, kind) in [
        ("note.MARKDOWN", EventKind::Modify(ModifyKind::Any)),
        ("card.md", EventKind::Any),
        (
            "views/tasks.yml",
            EventKind::Modify(ModifyKind::Metadata(MetadataKind::Any)),
        ),
    ] {
        let path = vault.path().join(relative);
        let change = || event(kind, &[path.to_str().unwrap()]);
        std::fs::write(&path, b"old!").unwrap();
        let mtime = path.metadata().unwrap().modified().unwrap();
        assert_eq!(changed_paths(change(), None, &mut fingerprints).len(), 1);
        std::fs::write(&path, b"new!").unwrap();
        std::fs::File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_modified(mtime)
            .unwrap();
        assert_eq!(path.metadata().unwrap().modified().unwrap(), mtime);
        assert_eq!(
            changed_paths(change(), None, &mut fingerprints),
            [path.to_str().unwrap()]
        );
        assert!(changed_paths(change(), None, &mut fingerprints).is_empty());
    }
}

#[cfg(unix)]
#[test]
fn saved_view_byte_comparison_includes_an_owned_directory_alias() {
    let vault = tempfile::tempdir().unwrap();
    let directory = vault.path().join("layouts");
    std::fs::create_dir(&directory).unwrap();
    std::os::unix::fs::symlink(&directory, vault.path().join("views")).unwrap();
    let layout = directory.join("team.yml");
    std::fs::write(&layout, "name: Team").unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    assert!(fingerprints.modified_content(&layout));
    assert!(matches!(
        fingerprints.seen[&layout],
        super::super::ContentFingerprint::Bytes(_)
    ));
}

#[cfg(unix)]
#[test]
fn ambiguous_asset_link_events_keep_the_existing_target_metadata_comparison() {
    let vault = tempfile::tempdir().unwrap();
    let asset = vault.path().join("image.png");
    let link = vault.path().join("cover.png");
    std::fs::write(&asset, b"first").unwrap();
    std::os::unix::fs::symlink(&asset, &link).unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    assert!(fingerprints.modified_content(&link));
    assert!(!fingerprints.modified_content(&link));
    std::fs::write(&asset, b"second").unwrap();
    assert!(fingerprints.modified_content(&link));
}

#[test]
fn unknown_events_keep_refreshing_non_document_paths() {
    let vault = tempfile::tempdir().unwrap();
    let asset = vault.path().join("image.png");
    std::fs::write(&asset, b"png").unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    for _ in 0..2 {
        assert_eq!(
            changed_paths(
                event(EventKind::Any, &[asset.to_str().unwrap()]),
                None,
                &mut fingerprints
            ),
            [asset.to_str().unwrap()]
        );
    }
}

#[test]
fn fingerprint_refreshes_ownership_after_registration_changes() {
    let vault = tempfile::tempdir().unwrap();
    let nested = vault.path().join("team");
    std::fs::create_dir(&nested).unwrap();
    let path = nested.join("card.md");
    std::fs::write(&path, "note").unwrap();
    let mut permissions = path.metadata().unwrap().permissions();
    permissions.set_readonly(true);
    std::fs::set_permissions(&path, permissions).unwrap();

    let root = vault.path().canonicalize().unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    fingerprints.registered_roots = Some(vec![]);
    assert!(fingerprints.modified_content(&path));
    assert!(!fingerprints.seen.contains_key(&path));

    fingerprints.registered_roots = Some(vec![root.clone()]);
    assert!(fingerprints.modified_content(&path));
    assert!(!fingerprints.modified_content(&path));
    assert!(matches!(
        fingerprints.seen[&path],
        super::super::ContentFingerprint::Bytes(_)
    ));

    fingerprints.registered_roots = Some(vec![root, nested.canonicalize().unwrap()]);
    assert!(fingerprints.modified_content(&path));
    assert!(!fingerprints.seen.contains_key(&path));
}

#[cfg(unix)]
#[test]
fn byte_fingerprints_stay_in_the_owning_vault() {
    use std::os::unix::fs::symlink;
    let vault = tempfile::tempdir().unwrap();
    let other = tempfile::tempdir().unwrap();
    let private = other.path().join("note.md");
    std::fs::write(&private, "outside").unwrap();
    let leaf = vault.path().join("link.md");
    symlink(&private, &leaf).unwrap();
    let directory = vault.path().join("linked");
    symlink(other.path(), &directory).unwrap();
    let nested = vault.path().join("nested");
    std::fs::create_dir_all(nested.join(".git")).unwrap();
    std::fs::write(nested.join("note.md"), "nested").unwrap();
    let git = vault.path().join(".git.nosync");
    std::fs::create_dir(&git).unwrap();
    symlink(".git.nosync", vault.path().join(".git")).unwrap();
    symlink(&git, vault.path().join("alias")).unwrap();
    std::fs::write(git.join("internal.md"), "ignored").unwrap();

    let mut fingerprints = ContentFingerprints::new(vault.path());
    for path in [
        private,
        leaf,
        directory.join("note.md"),
        nested.join("note.md"),
        vault.path().join("alias/internal.md"),
    ] {
        assert!(fingerprints.modified_content(&path));
        assert!(!fingerprints.seen.contains_key(&path));
    }
}

#[test]
fn content_modifications_and_removals_still_reach_the_frontend() {
    let dir = tempfile::TempDir::new().unwrap();
    let note = dir.path().join("note.md");
    std::fs::write(&note, "# Note\n").unwrap();
    let mut fingerprints = ContentFingerprints::new(dir.path());
    changed_paths(modify_any(&note), None, &mut fingerprints);

    std::fs::write(&note, "# Note\n\nEdited elsewhere\n").unwrap();
    let edited = changed_paths(modify_any(&note), None, &mut fingerprints);
    std::fs::remove_file(&note).unwrap();
    let removed = changed_paths(
        event(
            EventKind::Remove(RemoveKind::File),
            &[note.to_str().unwrap()],
        ),
        None,
        &mut fingerprints,
    );

    assert_eq!(edited.len(), 1);
    assert_eq!(removed.len(), 1);
}

fn expect_refresh_after_file_becomes_directory(relative: &str, kind: EventKind) {
    let vault = tempfile::tempdir().unwrap();
    let path = vault.path().join(relative);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, "original").unwrap();
    let mut fingerprints = ContentFingerprints::new(vault.path());
    changed_paths(modify_any(&path), None, &mut fingerprints);
    assert!(matches!(
        fingerprints.seen.get(&path),
        Some(super::super::ContentFingerprint::Bytes(_))
    ));

    std::fs::remove_file(&path).unwrap();
    std::fs::create_dir(&path).unwrap();
    let name = path.to_str().unwrap();
    assert_eq!(
        changed_paths(event(kind, &[name]), None, &mut fingerprints),
        [name]
    );
    assert!(!fingerprints.seen.contains_key(&path));
    assert!(changed_paths(modify_any(&path), None, &mut fingerprints).is_empty());
}

#[test]
fn ambiguous_modify_refreshes_when_a_card_becomes_a_directory() {
    expect_refresh_after_file_becomes_directory("card.md", EventKind::Modify(ModifyKind::Any));
}

#[test]
fn unknown_event_refreshes_when_a_view_becomes_a_directory() {
    expect_refresh_after_file_becomes_directory("views/tasks.yml", EventKind::Any);
}

#[test]
fn unobserved_directory_ignores_ambiguous_modifies_but_forwards_unknown_events() {
    let dir = tempfile::TempDir::new().unwrap();
    let folder = dir.path().join("projects");
    std::fs::create_dir(&folder).unwrap();
    let mut fingerprints = ContentFingerprints::new(dir.path());

    assert!(changed_paths(modify_any(&folder), None, &mut fingerprints).is_empty());
    let name = folder.to_str().unwrap();
    assert_eq!(
        changed_paths(event(EventKind::Any, &[name]), None, &mut fingerprints),
        [name]
    );
}

#[test]
fn watcher_owners_keep_shared_watch_alive_until_the_last_window_stops() {
    let mut owners = HashSet::new();

    register_watcher_owner(&mut owners, "main");
    register_watcher_owner(&mut owners, "note-1");

    assert!(!unregister_watcher_owner(&mut owners, "note-1"));
    assert!(owners.contains("main"));
    assert!(unregister_watcher_owner(&mut owners, "main"));
    assert!(owners.is_empty());
}
