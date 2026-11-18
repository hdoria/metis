use super::*;

#[cfg(unix)]
#[tokio::test]
async fn excluded_saved_view_directory_preserves_owned_yaml_edits() {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let root = Some(vault_root(&dir));
    let vault = Some(dir.path().to_string_lossy().into_owned());
    let views = dir.path().join("views");
    let settings = dir.path().join("config/settings.yml");
    let foreign = outside.path().join("status.yml");
    fs::create_dir(settings.parent().unwrap()).unwrap();
    fs::write(&foreign, VIEW_DOCUMENT).unwrap();
    symlink(&settings, outside.path().join("local.yml")).unwrap();
    for target in [outside.path().to_path_buf(), dir.path().join("absent")] {
        symlink(&target, &views).unwrap();
        fs::write(&settings, "key: old").unwrap();
        assert!(crate::vault::scan_views(dir.path()).is_empty());
        assert!(get_note_content(views.join("status.yml"), root.clone())
            .await
            .is_err());
        for name in ["status.yml", "local.yml"] {
            let excluded = views.join(name);
            let result = is_saved_view_file(
                excluded.to_string_lossy().into_owned(),
                vault.clone(),
                None,
                None,
            )
            .await;
            assert_eq!(result, Err("ineligible".into()));
            let write = save_note_content(excluded, "invalid".into(), root.clone(), None).await;
            assert_eq!(write, Err("ineligible".into()));
        }
        assert_eq!(fs::read_to_string(&foreign).unwrap(), VIEW_DOCUMENT);
        assert!(!dir.path().join("absent").exists());

        assert_eq!(
            is_saved_view_file(
                settings.to_string_lossy().into_owned(),
                vault.clone(),
                None,
                None
            )
            .await,
            Ok(false)
        );
        assert_eq!(
            get_note_content(settings.clone(), root.clone())
                .await
                .unwrap(),
            "key: old"
        );
        save_note_content(settings.clone(), "key: new".into(), root.clone(), None)
            .await
            .unwrap();
        assert_eq!(fs::read_to_string(&settings).unwrap(), "key: new");
        fs::remove_file(&views).unwrap();
    }
}

#[cfg(unix)]
#[tokio::test]
async fn unresolved_saved_view_directory_propagates_lookup_errors() {
    let dir = TempDir::new().unwrap();
    let settings = dir.path().join("settings.yml");
    let views = dir.path().join("views");
    fs::write(&settings, "keep").unwrap();
    std::os::unix::fs::symlink(&views, &views).unwrap();
    let classified = is_saved_view_file(
        settings.to_string_lossy().into_owned(),
        Some(dir.path().to_string_lossy().into_owned()),
        None,
        None,
    )
    .await;
    assert_eq!(classified, Err("unavailable".into()));
    let result =
        save_note_content(settings.clone(), "new".into(), Some(vault_root(&dir)), None).await;
    assert_eq!(result, Err("unavailable".into()));
    assert_eq!(fs::read_to_string(settings).unwrap(), "keep");
}

#[tokio::test]
async fn missing_saved_view_directory_keeps_view_creation_separate() {
    let dir = TempDir::new().unwrap();
    let file = dir.path().join("views/new.yml");
    let result = save_note_content(file.clone(), "new".into(), Some(vault_root(&dir)), None).await;
    assert_eq!(result, Err("stale".into()));
    assert!(!file.exists());
}

#[cfg(unix)]
#[tokio::test]
async fn named_view_classifier_matches_only_the_intended_owned_file() {
    use std::os::unix::fs::symlink;
    let dir = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let views = dir.path().join("views");
    fs::create_dir(&views).unwrap();
    let intended = views.join("board.yml");
    let other = views.join("other.yml");
    let alias = dir.path().join("renamed.md");
    let yaml_alias = dir.path().join("renamed.yml");
    let homonym = dir.path().join("board.yml");
    let foreign = outside.path().join("board.yml");
    for file in [&intended, &other, &homonym, &foreign] {
        fs::write(file, VIEW_DOCUMENT).unwrap();
    }
    symlink(&intended, &alias).unwrap();
    symlink(&intended, &yaml_alias).unwrap();
    let matches = |path: &Path| {
        is_saved_view_file(
            path.to_string_lossy().into_owned(),
            Some(dir.path().to_string_lossy().into_owned()),
            Some("board.yml".into()),
            None,
        )
    };
    assert_eq!(matches(&alias).await, Ok(true));
    assert_eq!(matches(&yaml_alias).await, Ok(true));
    let revision = crate::vault::guarded_write::file_revision(VIEW_DOCUMENT.as_bytes());
    assert_eq!(
        save_note_content(
            alias.clone(),
            "raw".into(),
            Some(vault_root(&dir)),
            Some(revision)
        )
        .await,
        Err("ineligible".into())
    );
    assert_eq!(matches(&other).await, Ok(false));
    assert_eq!(matches(&homonym).await, Ok(false));
    assert!(matches(&foreign).await.is_err());
    fs::remove_file(&intended).unwrap();
    assert!(matches(&alias).await.is_err());
}

#[tokio::test]
async fn unnamed_view_classifier_rejects_a_candidate_owner() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("ordinary.txt");
    fs::write(&path, "note").unwrap();
    let root = dir.path().to_string_lossy().to_string();
    assert!(is_saved_view_file(
        path.to_string_lossy().into_owned(),
        Some(root.clone()),
        None,
        Some(root)
    )
    .await
    .is_err());
}
