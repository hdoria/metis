use super::*;
use std::fs;
use tempfile::TempDir;

fn vault_root(dir: &TempDir) -> PathBuf {
    dir.path().to_path_buf()
}

fn note_path(dir: &TempDir, name: &str) -> PathBuf {
    dir.path().join(name)
}

#[tokio::test]
async fn note_content_commands_roundtrip_with_requested_vault() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    let note = note_path(&dir, "notes/command-note.md");

    create_note_content(
        note.clone(),
        "# Command Note\n".to_string(),
        Some(root.clone()),
    )
    .await
    .unwrap();
    assert_eq!(
        get_note_content(note.clone(), Some(root.clone()))
            .await
            .unwrap(),
        "# Command Note\n"
    );

    save_note_content(
        note.clone(),
        "---\ntitle: Command Note\n---\n# Command Note\nBody\n".to_string(),
        Some(root.clone()),
        Some(crate::vault::guarded_write::file_revision(
            &fs::read(&note).unwrap(),
        )),
    )
    .await
    .unwrap();
    assert!(!sync_note_title(note.clone(), Some(root.clone()))
        .await
        .unwrap());

    save_note_content(
        note.clone(),
        "# Updated Command Note\n".to_string(),
        Some(root.clone()),
        Some(crate::vault::guarded_write::file_revision(
            &fs::read(&note).unwrap(),
        )),
    )
    .await
    .unwrap();
    assert!(sync_note_title(note.clone(), Some(root.clone()))
        .await
        .unwrap());
    assert!(get_note_content(note, Some(root))
        .await
        .unwrap()
        .contains("title: Command Note"));
}

#[tokio::test]
async fn note_content_commands_run_their_io_off_the_calling_thread() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    let note = note_path(&dir, "async-note.md");

    create_note_content(note.clone(), "# Async\n".to_string(), Some(root.clone()))
        .await
        .unwrap();

    assert_eq!(
        get_note_content(note.clone(), Some(root.clone()))
            .await
            .unwrap(),
        "# Async\n"
    );
    assert!(
        validate_note_content(note, "# Async\n".to_string(), Some(root))
            .await
            .unwrap()
    );
}

#[tokio::test]
async fn note_content_commands_accept_windows_sensitive_valid_segments() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    let note = root
        .join("@raflymln")
        .join("notes with spaces")
        .join("résumé note.md");

    create_note_content(
        note.clone(),
        "# Windows-Sensitive Path\n\nBody\n".to_string(),
        Some(root.clone()),
    )
    .await
    .unwrap();

    assert_eq!(
        get_note_content(note, Some(root)).await.unwrap(),
        "# Windows-Sensitive Path\n\nBody\n"
    );
}

#[tokio::test]
async fn folder_and_listing_commands_use_expanded_vault_root() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    fs::write(dir.path().join("root.md"), "# Root\n").unwrap();

    assert_eq!(
        create_vault_folder(root.clone(), PathBuf::from("Projects"), None).unwrap(),
        "Projects"
    );
    fs::write(dir.path().join("Projects/project.md"), "# Project\n").unwrap();

    let entries = list_vault(root.clone()).await.unwrap();
    assert!(entries.iter().any(|entry| entry.filename == "root.md"));
    assert!(entries.iter().any(|entry| entry.filename == "project.md"));

    let folders = list_vault_folders(root).await.unwrap();
    assert!(folders.iter().any(|folder| folder.name == "Projects"));
}

#[test]
fn app_layout_and_view_yaml_are_hidden_but_user_yaml_remains_a_note() {
    let dir = TempDir::new().unwrap();
    for relative in [
        "layouts/YnVpbHRpbjphbGw.yml",
        "layouts/dHlwZTpFc3NheQ.yml",
        "views/active-projects.yml",
        "notes/my-config.yml",
        "layouts/my-config.yml",
        "notes/layouts/user-config.yml",
        "notes/views/user-view.yml",
    ] {
        let path = dir.path().join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, "name: Settings\n").unwrap();
    }
    let entries = vault::scan_vault(dir.path(), &std::collections::HashMap::new()).unwrap();
    let visible = filter_visible_vault_entries(dir.path(), entries, false);
    for path in [
        "layouts/YnVpbHRpbjphbGw.yml",
        "layouts/dHlwZTpFc3NheQ.yml",
        "views/active-projects.yml",
    ] {
        assert!(
            dir.path().join(path).is_file(),
            "settings file was removed: {path}"
        );
    }

    let visible_paths = visible
        .iter()
        .map(|entry| {
            Path::new(&entry.path)
                .strip_prefix(dir.path())
                .unwrap()
                .to_str()
                .unwrap()
        })
        .collect::<std::collections::HashSet<_>>();
    assert_eq!(visible_paths.len(), 4);
    assert!(visible_paths.contains("notes/my-config.yml"));
    assert!(visible_paths.contains("layouts/my-config.yml"));
    assert!(visible_paths.contains("notes/layouts/user-config.yml"));
    assert!(visible_paths.contains("notes/views/user-view.yml"));
}

#[test]
fn app_settings_rule_matches_the_shared_contract() {
    let contract: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../src/shared/appSettingsFileContract.json"
    ))
    .unwrap();
    let vault_path = Path::new("/vault");
    for fixture in contract["fixtures"].as_array().unwrap() {
        let path = fixture["path"].as_str().unwrap();
        let entry = VaultEntry {
            path: vault_path.join(path).to_string_lossy().into_owned(),
            ..VaultEntry::default()
        };
        assert_eq!(
            is_app_settings_file(vault_path, &entry),
            fixture["appSettings"].as_bool().unwrap(),
            "{path}"
        );
    }
}

#[test]
fn startup_snapshot_visibility_keeps_snapshot_and_filters_ignored_entries() {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("visible.md"), "# Visible\n").unwrap();
    fs::write(dir.path().join("ignored.md"), "# Ignored\n").unwrap();
    fs::write(dir.path().join(".gitignore"), "ignored.md\n").unwrap();
    std::process::Command::new("git")
        .arg("init")
        .current_dir(dir.path())
        .output()
        .unwrap();
    let entries = vault::scan_vault_cached(dir.path()).unwrap();

    let visible = filter_visible_vault_entries(dir.path(), entries, true);

    assert!(visible.iter().any(|entry| entry.filename == "visible.md"));
    assert!(!visible.iter().any(|entry| entry.filename == "ignored.md"));
}

#[tokio::test]
async fn commands_reject_paths_outside_requested_vault() {
    let vault = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let outside_note = outside.path().join("outside.md");
    fs::write(&outside_note, "# Outside\n").unwrap();

    let error = get_note_content(outside_note, Some(vault.path().to_path_buf()))
        .await
        .unwrap_err();
    assert!(error.contains("Path must stay inside the active vault"));

    let folder_error =
        create_vault_folder(vault.path().to_path_buf(), PathBuf::from("../escape"), None)
            .unwrap_err();
    assert!(folder_error.contains("Path must stay inside the active vault"));
}

#[test]
fn external_file_paths_accept_files_inside_requested_vault() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    let attachment = note_path(&dir, "attachments/photo.png");
    fs::create_dir_all(attachment.parent().unwrap()).unwrap();
    fs::write(&attachment, "image-bytes").unwrap();

    let validated = with_external_file_path(
        attachment.as_path(),
        Some(root.as_path()),
        |validated_path| Ok(validated_path.to_path_buf()),
    )
    .unwrap();

    assert_eq!(validated, attachment);
}

#[test]
fn external_file_paths_reject_files_outside_requested_vault() {
    let vault = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let outside_file = outside.path().join("photo.png");
    fs::write(&outside_file, "image-bytes").unwrap();

    let error = with_external_file_path(
        outside_file.as_path(),
        Some(vault.path()),
        |validated_path| Ok(validated_path.to_path_buf()),
    )
    .unwrap_err();

    assert!(error.contains("Path must stay inside the active vault"));
}

#[test]
fn windows_folder_reveal_opens_nested_directory() {
    let dir = TempDir::new().unwrap();
    let nested = dir.path().join("Folder With Spaces").join("Nested");
    fs::create_dir_all(&nested).unwrap();

    let action = file_manager_reveal_action(nested.as_path(), RevealPlatform::Windows).unwrap();

    assert_eq!(action, FileManagerRevealAction::OpenPath(nested));
}

#[test]
fn windows_file_reveal_still_selects_file_in_parent() {
    let dir = TempDir::new().unwrap();
    let file = note_path(&dir, "Folder With Spaces/project.md");
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(&file, "# Project\n").unwrap();

    let action = file_manager_reveal_action(file.as_path(), RevealPlatform::Windows).unwrap();

    assert_eq!(action, FileManagerRevealAction::RevealItemInDir(file));
}

#[test]
fn non_windows_folder_reveal_still_selects_folder_in_parent() {
    let dir = TempDir::new().unwrap();
    let nested = dir.path().join("Folder With Spaces").join("Nested");
    fs::create_dir_all(&nested).unwrap();

    let action = file_manager_reveal_action(nested.as_path(), RevealPlatform::Other).unwrap();

    assert_eq!(action, FileManagerRevealAction::RevealItemInDir(nested));
}

#[test]
fn file_manager_reveal_rejects_missing_paths() {
    let dir = TempDir::new().unwrap();
    let missing = dir.path().join("missing");

    let error = file_manager_reveal_action(missing.as_path(), RevealPlatform::Windows).unwrap_err();

    assert!(error.starts_with(LOCALIZED_ERROR_PREFIX));
    assert!(error.contains(FILE_ACTION_PATH_MISSING_ERROR_KEY));
    assert!(error.contains("missing"));
}

#[tokio::test]
async fn validate_note_content_compares_against_disk() {
    let dir = TempDir::new().unwrap();
    let root = vault_root(&dir);
    let note = note_path(&dir, "note.md");
    fs::write(&note, "# Fresh\n").unwrap();

    assert!(
        validate_note_content(note.clone(), "# Fresh\n".to_string(), Some(root.clone()),)
            .await
            .unwrap()
    );
    assert!(
        !validate_note_content(note, "# Stale\n".to_string(), Some(root))
            .await
            .unwrap()
    );
}

#[tokio::test]
async fn guarded_write_editor_without_baseline_preserves_existing_bytes() {
    let dir = TempDir::new().unwrap();
    let note = dir.path().join("existing.md");
    fs::write(&note, b"another editor").unwrap();
    let result = save_note_content(note.clone(), "mine".into(), Some(vault_root(&dir)), None).await;
    assert_eq!(result, Err("stale".into()));
    assert_eq!(fs::read(note).unwrap(), b"another editor");
}

#[tokio::test]
async fn guarded_write_large_bytes_and_raw_view_share_the_json_precondition() {
    use base64::Engine;
    let dir = TempDir::new().unwrap();
    let views = dir.path().join("views");
    fs::create_dir(&views).unwrap();
    let path = views.join("日本語.yml");
    fs::write(&path, b"name: old\n").unwrap();
    let mut headers = tauri::http::HeaderMap::new();
    for (header, value) in [
        ("x-metis-note-path", path.as_path()),
        ("x-metis-vault-path", dir.path()),
    ] {
        let encoded = base64::engine::general_purpose::STANDARD.encode(value.to_str().unwrap());
        headers.insert(header, encoded.parse().unwrap());
    }
    let revision = crate::vault::guarded_write::file_revision(b"name: old\n");
    headers.insert("x-metis-expected-revision", revision.parse().unwrap());
    let large = vec![b'x'; 1024 * 1024];
    save_note_bytes_body(&tauri::ipc::InvokeBody::Raw(large.clone()), &headers)
        .await
        .unwrap();
    let stale = save_note_content(
        path.clone(),
        "earlier renderer".into(),
        Some(vault_root(&dir)),
        Some(revision),
    )
    .await;
    assert_eq!(stale, Err("stale".into()));
    headers.remove("x-metis-expected-revision");
    assert_eq!(
        save_note_bytes_body(&tauri::ipc::InvokeBody::Raw(vec![b'y']), &headers).await,
        Err("stale".into())
    );
    assert_eq!(fs::read(path).unwrap(), large);
}

#[tokio::test]
async fn ordinary_nested_yaml_does_not_require_an_editor_revision() {
    let dir = TempDir::new().unwrap();
    for name in ["config/views/layout.yml", "views/config.yaml"] {
        let path = dir.path().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, "old").unwrap();
        save_note_content(
            path.clone(),
            "ordinary".into(),
            Some(vault_root(&dir)),
            None,
        )
        .await
        .unwrap();
        assert_eq!(fs::read_to_string(path).unwrap(), "ordinary");
    }
}

#[tokio::test]
async fn outer_vault_refuses_a_document_owned_by_a_nested_worktree() {
    let dir = TempDir::new().unwrap();
    let child = dir.path().join("child");
    fs::create_dir(&child).unwrap();
    assert!(std::process::Command::new("git")
        .current_dir(&child)
        .args(["init", "-q"])
        .status()
        .unwrap()
        .success());
    let path = child.join("note.md");
    fs::write(&path, "same").unwrap();
    let result = save_note_content(
        path,
        "same".into(),
        Some(vault_root(&dir)),
        Some(crate::vault::guarded_write::file_revision(b"same")),
    )
    .await;
    assert_eq!(result, Err("ineligible".into()));
}

#[cfg(unix)]
#[tokio::test]
async fn internal_ordinary_link_updates_its_target_but_other_link_targets_are_refused() {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let local = dir.path().join("ordinary.txt");
    let link = dir.path().join("alias.txt");
    fs::write(&local, b"old").unwrap();
    symlink(&local, &link).unwrap();
    save_note_content(link.clone(), "updated".into(), Some(vault_root(&dir)), None)
        .await
        .unwrap();
    assert!(link.symlink_metadata().unwrap().is_symlink());
    assert_eq!(fs::read(local).unwrap(), b"updated");

    for (name, target) in [
        ("foreign", outside.path().join("private.txt")),
        ("dangling", dir.path().join("absent.txt")),
        ("guarded", dir.path().join("note.md")),
    ] {
        if name != "dangling" {
            fs::write(&target, b"keep").unwrap();
        }
        let link = dir.path().join(name);
        symlink(&target, &link).unwrap();
        let expected =
            (name == "guarded").then(|| crate::vault::guarded_write::file_revision(b"keep"));
        assert!(
            save_note_content(link, "updated".into(), Some(vault_root(&dir)), expected)
                .await
                .is_err()
        );
        if name != "dangling" {
            assert_eq!(fs::read(target).unwrap(), b"keep");
        }
    }
}

#[cfg(unix)]
const VIEW_DOCUMENT: &str = "name: Original\nfilters:\n  all: []\n";

#[cfg(unix)]
async fn assert_saved_view_edit_through_directory_alias(reverse: bool) {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let views = dir.path().join("views");
    let boards = dir.path().join("boards");
    let (directory, link) = if reverse {
        (&boards, &views)
    } else {
        (&views, &boards)
    };
    fs::create_dir(directory).unwrap();
    symlink(directory, link).unwrap();
    let canonical = directory.join("status.yml");
    let alias = link.join("status.yml");
    fs::write(&canonical, VIEW_DOCUMENT).unwrap();
    let listed = crate::vault::scan_views(dir.path());
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].definition.name, "Original");

    let root = Some(vault_root(&dir));
    for path in [&canonical, &alias] {
        assert!(is_saved_view_file(
            path.to_string_lossy().into_owned(),
            Some(dir.path().to_string_lossy().into_owned()),
            None,
            None,
        )
        .await
        .unwrap());
        assert_eq!(
            get_note_content(path.clone(), root.clone()).await.unwrap(),
            VIEW_DOCUMENT
        );
        assert_eq!(
            save_note_content(path.clone(), "unversioned".into(), root.clone(), None).await,
            Err("stale".into())
        );
    }

    let revision = Some(crate::vault::guarded_write::file_revision(
        VIEW_DOCUMENT.as_bytes(),
    ));
    let updated = VIEW_DOCUMENT.replace("Original", "Updated");
    save_note_content(alias, updated.clone(), root.clone(), revision.clone())
        .await
        .unwrap();
    assert_eq!(
        save_note_content(canonical.clone(), "stale".into(), root, revision).await,
        Err("stale".into())
    );
    assert_eq!(fs::read_to_string(canonical).unwrap(), updated);
}

#[cfg(unix)]
#[tokio::test]
async fn directory_alias_and_canonical_saved_view_share_classification_and_revision() {
    assert_saved_view_edit_through_directory_alias(false).await;
    assert_saved_view_edit_through_directory_alias(true).await;
}

#[cfg(unix)]
#[tokio::test]
async fn saved_view_leaf_link_is_readable_and_cannot_modify_an_ordinary_backing_file() {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let views = dir.path().join("views");
    fs::create_dir(&views).unwrap();
    let backing = dir.path().join("ordinary.txt");
    let link = views.join("status.yml");
    fs::write(&backing, VIEW_DOCUMENT).unwrap();
    symlink(&backing, &link).unwrap();
    let listed = crate::vault::scan_views(dir.path());
    assert_eq!(listed.len(), 1);
    let root = Some(vault_root(&dir));
    let unversioned =
        save_note_content(link.clone(), "unversioned".into(), root.clone(), None).await;
    assert!(unversioned.is_err());
    assert!(is_saved_view_file(
        link.to_string_lossy().into_owned(),
        Some(dir.path().to_string_lossy().into_owned()),
        None,
        None
    )
    .await
    .unwrap());
    let revision = Some(crate::vault::guarded_write::file_revision(
        VIEW_DOCUMENT.as_bytes(),
    ));
    assert_eq!(
        save_note_content(link.clone(), "updated".into(), root, revision).await,
        Err("ineligible".into())
    );
    assert_eq!(
        crate::commands::vault::save_view_cmd(
            dir.path().to_string_lossy().into_owned(),
            "status.yml".into(),
            crate::vault::ViewMutation::Create {
                definition: listed[0].definition.clone()
            },
        ),
        Err("ineligible".into())
    );
    assert_eq!(fs::read_to_string(backing).unwrap(), VIEW_DOCUMENT);
    assert!(link.symlink_metadata().unwrap().is_symlink());
}

#[cfg(unix)]
#[tokio::test]
async fn saved_view_scan_ignores_foreign_and_dangling_links() {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let views = dir.path().join("views");
    let view = outside.path().join("outside.yml");
    fs::write(&view, VIEW_DOCUMENT).unwrap();
    fs::create_dir(&views).unwrap();
    symlink(&view, views.join("foreign.yml")).unwrap();
    symlink(dir.path().join("absent"), views.join("absent.yml")).unwrap();
    assert!(crate::vault::scan_views(dir.path()).is_empty());
    for name in ["foreign.yml", "absent.yml"] {
        let path = views.join(name);
        assert!(is_saved_view_file(
            path.to_string_lossy().into_owned(),
            Some(dir.path().to_string_lossy().into_owned()),
            None,
            None,
        )
        .await
        .is_err());
        assert!(
            save_note_content(path, "no".into(), Some(vault_root(&dir)), None)
                .await
                .is_err()
        );
    }
    assert_eq!(fs::read_to_string(view).unwrap(), VIEW_DOCUMENT);
}

#[path = "saved_view_directory_tests.rs"]
mod saved_view_directory_tests;
