use crate::commands::expand_tilde;
use crate::vault::filename_rules::validate_folder_name;
use crate::vault::{self, FolderNode, VaultEntry};
use std::path::{Path, PathBuf};

use super::boundary::{
    with_boundary, with_document_target, with_existing_paths, with_mutating_path,
    with_requested_root, with_validated_path, ValidatedPathMode,
};

const LOCALIZED_ERROR_PREFIX: &str = "metis:i18n-error:";
const FILE_ACTION_INSPECT_PATH_ERROR_KEY: &str = "fileActions.error.inspectPath";
const FILE_ACTION_PATH_MISSING_ERROR_KEY: &str = "fileActions.error.pathMissing";

fn with_note_path<T>(
    path: &Path,
    vault_path: Option<&Path>,
    mode: ValidatedPathMode,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let raw_path = path.to_string_lossy();
    let raw_vault_path = vault_path.map(|value| value.to_string_lossy());
    with_validated_path(
        &raw_path,
        raw_vault_path.as_deref(),
        mode,
        |validated_path| action(Path::new(validated_path)),
    )
}

fn with_external_file_path<T>(
    path: &Path,
    vault_path: Option<&Path>,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    with_note_path(path, vault_path, ValidatedPathMode::Existing, action)
}

fn with_expanded_vault_root<T>(
    path: &Path,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let raw_path = path.to_string_lossy();
    let expanded = expand_tilde(raw_path.as_ref()).into_owned();
    action(Path::new(&expanded))
}

fn with_requested_root_path<T>(
    vault_path: &Path,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    let raw_vault_path = vault_path.to_string_lossy();
    with_requested_root(raw_vault_path.as_ref(), action)
}

fn sync_image_asset_scope(
    app_handle: &tauri::AppHandle,
    requested_root: &str,
) -> Result<(), String> {
    #[cfg(desktop)]
    crate::sync_vault_asset_scope(app_handle, Path::new(requested_root))?;
    #[cfg(not(desktop))]
    let _ = requested_root;
    #[cfg(not(desktop))]
    let _ = app_handle;
    Ok(())
}

fn with_image_asset_scope(
    app_handle: &tauri::AppHandle,
    vault_path: &Path,
    action: impl FnOnce(&str) -> Result<String, String>,
) -> Result<String, String> {
    with_requested_root_path(vault_path, |requested_root| {
        let saved_path = action(requested_root)?;
        sync_image_asset_scope(app_handle, requested_root)?;
        Ok(saved_path)
    })
}

#[tauri::command]
pub fn sync_vault_asset_scope_for_window(
    app_handle: tauri::AppHandle,
    vault_path: PathBuf,
) -> Result<(), String> {
    with_requested_root_path(vault_path.as_path(), |requested_root| {
        sync_image_asset_scope(&app_handle, requested_root)
    })
}

#[tauri::command]
pub fn open_vault_file_external(
    app_handle: tauri::AppHandle,
    path: PathBuf,
    vault_path: Option<PathBuf>,
) -> Result<(), String> {
    with_external_file_path(path.as_path(), vault_path.as_deref(), |validated_path| {
        open_path_with_default_app(&app_handle, validated_path)
    })
}

#[derive(Debug, Eq, PartialEq)]
enum FileManagerRevealAction {
    OpenPath(PathBuf),
    RevealItemInDir(PathBuf),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum RevealPlatform {
    Windows,
    Other,
}

fn current_reveal_platform() -> RevealPlatform {
    if cfg!(windows) {
        RevealPlatform::Windows
    } else {
        RevealPlatform::Other
    }
}

fn open_path_with_default_app(app_handle: &tauri::AppHandle, path: &Path) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    app_handle
        .opener()
        .open_path(path.to_string_lossy().into_owned(), None::<String>)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn reveal_path_in_file_manager(
    app_handle: tauri::AppHandle,
    path: PathBuf,
) -> Result<(), String> {
    let action = file_manager_reveal_action(path.as_path(), current_reveal_platform())?;
    perform_file_manager_reveal(&app_handle, action)
}

fn file_manager_reveal_action(
    path: &Path,
    platform: RevealPlatform,
) -> Result<FileManagerRevealAction, String> {
    if !path.try_exists().map_err(|error| {
        localized_reveal_error(
            FILE_ACTION_INSPECT_PATH_ERROR_KEY,
            serde_json::json!({ "error": error.to_string() }),
        )
    })? {
        return Err(localized_reveal_error(
            FILE_ACTION_PATH_MISSING_ERROR_KEY,
            serde_json::json!({ "path": path.display().to_string() }),
        ));
    }

    if platform == RevealPlatform::Windows && path.is_dir() {
        return Ok(FileManagerRevealAction::OpenPath(path.to_path_buf()));
    }

    Ok(FileManagerRevealAction::RevealItemInDir(path.to_path_buf()))
}

fn localized_reveal_error(key: &str, values: serde_json::Value) -> String {
    let payload = serde_json::json!({
        "key": key,
        "values": values,
    });
    format!("{LOCALIZED_ERROR_PREFIX}{payload}")
}

fn perform_file_manager_reveal(
    app_handle: &tauri::AppHandle,
    action: FileManagerRevealAction,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    match action {
        FileManagerRevealAction::OpenPath(path) => app_handle
            .opener()
            .open_path(path.to_string_lossy().into_owned(), None::<String>),
        FileManagerRevealAction::RevealItemInDir(path) => {
            app_handle.opener().reveal_item_in_dir(path)
        }
    }
    .map_err(|error| error.to_string())
}

fn with_writable_note_path<T>(
    path: PathBuf,
    vault_path: Option<PathBuf>,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    with_mutating_path(
        path.to_string_lossy().as_ref(),
        vault_path
            .as_ref()
            .map(|value| value.to_string_lossy())
            .as_deref(),
        ValidatedPathMode::Writable,
        |_, path| action(path),
    )
}

pub(crate) fn get_note_content_blocking(
    path: PathBuf,
    vault_path: Option<PathBuf>,
) -> Result<String, String> {
    with_note_path(
        path.as_path(),
        vault_path.as_deref(),
        ValidatedPathMode::Existing,
        vault::get_note_content,
    )
}

#[tauri::command]
pub async fn get_note_content(
    path: PathBuf,
    vault_path: Option<PathBuf>,
) -> Result<String, String> {
    super::off_main_thread(move || get_note_content_blocking(path, vault_path)).await
}

pub(crate) fn validate_note_content_blocking(
    path: PathBuf,
    content: String,
    vault_path: Option<PathBuf>,
) -> Result<bool, String> {
    with_note_path(
        path.as_path(),
        vault_path.as_deref(),
        ValidatedPathMode::Existing,
        |validated_path| vault::note_content_matches(validated_path, &content),
    )
}

#[tauri::command]
pub async fn validate_note_content(
    path: PathBuf,
    content: String,
    vault_path: Option<PathBuf>,
) -> Result<bool, String> {
    super::off_main_thread(move || validate_note_content_blocking(path, content, vault_path)).await
}

// The path header is small; note/image bytes never pass through JSON serialization.
fn decode_note_bytes_request(
    body: &tauri::ipc::InvokeBody,
    headers: &tauri::http::HeaderMap,
) -> Result<(PathBuf, String), String> {
    use base64::Engine;

    let encoded_path = headers
        .get("x-metis-note-path")
        .ok_or("ineligible")?
        .to_str()
        .map_err(|_| "ineligible")?;
    let path_bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded_path)
        .map_err(|_| "ineligible")?;
    let path = String::from_utf8(path_bytes).map_err(|_| "ineligible")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = body else {
        return Err("ineligible".to_string());
    };
    let content = String::from_utf8(bytes.clone()).map_err(|_| "ineligible")?;
    Ok((PathBuf::from(path), content))
}

#[tauri::command]
pub async fn save_note_content_bytes(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    save_note_bytes_body(request.body(), request.headers()).await
}

async fn save_note_bytes_body(
    body: &tauri::ipc::InvokeBody,
    headers: &tauri::http::HeaderMap,
) -> Result<(), String> {
    let (path, content) = decode_note_bytes_request(body, headers)?;
    let expected_revision = byte_revision(headers)?;
    let vault = headers
        .get("x-metis-vault-path")
        .map(|header| {
            use base64::Engine;
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(header.as_bytes())
                .map_err(|_| "ineligible")?;
            String::from_utf8(bytes)
                .map(PathBuf::from)
                .map_err(|_| "ineligible")
        })
        .transpose()?;
    save_note_content(path, content, vault, expected_revision).await
}

fn byte_revision(headers: &tauri::http::HeaderMap) -> Result<Option<String>, String> {
    headers
        .get("x-metis-expected-revision")
        .map(|value| {
            value
                .to_str()
                .map(str::to_owned)
                .map_err(|_| "stale".to_string())
        })
        .transpose()
}

fn guarded_document(
    scope: &vault::write_scope::WriteScope,
    requested: &Path,
    canonical: &Path,
) -> Result<bool, String> {
    let ext = canonical.extension().and_then(|s| s.to_str()).unwrap_or("");
    if ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown") {
        return Ok(true);
    }
    vault::is_saved_view_path(scope, requested, canonical)
}

/// Resolve directory aliases and use the registered owner to classify YAML.
#[tauri::command]
pub async fn is_saved_view_file(
    path: String,
    vault_path: Option<String>,
    filename: Option<String>,
    candidate_vault_path: Option<String>,
) -> Result<bool, String> {
    super::off_main_thread(move || {
        if let Some(candidate) = candidate_vault_path {
            return super::boundary::NamedViewCandidate {
                owner: vault_path.as_deref().ok_or("ineligible")?,
                candidate_owner: &candidate,
                path: &path,
                filename: filename.as_deref().ok_or("ineligible")?,
            }
            .classify();
        }
        super::boundary::boundary_for_path(&path, vault_path.as_deref())?
            .saved_view_path(&path, filename.as_deref())
    })
    .await
}

#[tauri::command]
pub async fn save_note_content(
    path: PathBuf,
    content: String,
    vault_path: Option<PathBuf>,
    expected_revision: Option<String>,
) -> Result<(), String> {
    super::off_main_thread(move || {
        let vault = vault_path.as_deref().map(Path::to_string_lossy);
        with_document_target(
            &path.to_string_lossy(),
            vault.as_deref(),
            |scope, target, canonical| {
                if guarded_document(scope, target, canonical)? {
                    let expected = expected_revision.as_deref().ok_or("stale")?;
                    return vault::guarded_write::replace_existing_checked(
                        scope.root(),
                        target,
                        expected,
                        |_| Ok(content.into_bytes()),
                    );
                }
                if expected_revision.is_some() {
                    return Err("ineligible".into());
                }
                vault::save_note_content(&canonical.to_string_lossy(), &content)
            },
        )
    })
    .await
}

pub(crate) fn create_note_content_blocking(
    path: PathBuf,
    content: String,
    vault_path: Option<PathBuf>,
) -> Result<(), String> {
    with_writable_note_path(path, vault_path, |validated_path| {
        vault::create_note_content(validated_path, &content)
    })
}

#[tauri::command]
pub async fn create_note_content(
    path: PathBuf,
    content: String,
    vault_path: Option<PathBuf>,
) -> Result<(), String> {
    super::off_main_thread(move || create_note_content_blocking(path, content, vault_path)).await
}

#[tauri::command]
pub fn delete_note(path: PathBuf) -> Result<String, String> {
    with_mutating_path(
        path.to_string_lossy().as_ref(),
        None,
        ValidatedPathMode::Existing,
        |_, path| vault::delete_note(path),
    )
}

#[tauri::command]
pub fn batch_delete_notes(paths: Vec<PathBuf>) -> Result<Vec<String>, String> {
    let raw_paths = paths
        .iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect::<Vec<_>>();
    with_existing_paths(&raw_paths, None, |validated_paths| {
        vault::batch_delete_notes(&validated_paths)
    })
}

#[tauri::command]
pub fn create_vault_folder(
    vault_path: PathBuf,
    folder_name: PathBuf,
    parent_path: Option<PathBuf>,
) -> Result<String, String> {
    let raw_vault_path = vault_path.to_string_lossy();
    with_boundary(Some(raw_vault_path.as_ref()), |boundary| {
        vault::guarded_write::with_worktree_mutation(&[boundary.requested_root()], || {
            let folder_name = folder_name.to_string_lossy();
            let relative_path = match parent_path.as_deref() {
                Some(parent) if !parent.as_os_str().is_empty() => parent.join(folder_name.as_ref()),
                _ => PathBuf::from(folder_name.as_ref()),
            };
            let folder_path = boundary.child_path(&relative_path.to_string_lossy())?;
            validate_folder_name(folder_name.as_ref())?;
            ensure_missing_folder(&folder_path, folder_name.as_ref())?;
            std::fs::create_dir_all(&folder_path)
                .map_err(|e| format!("Failed to create folder: {}", e))?;
            Ok(folder_name.into_owned())
        })
    })
}

fn ensure_missing_folder(folder_path: &Path, folder_name: &str) -> Result<(), String> {
    if folder_path.exists() {
        return Err(format!("Folder '{}' already exists", folder_name));
    }
    Ok(())
}

fn scan_visible_vault_entries(vault_path: &Path) -> Result<Vec<VaultEntry>, String> {
    let entries = vault::scan_vault_cached(vault_path)?;
    Ok(filter_visible_vault_entries(
        vault_path,
        entries,
        crate::settings::hide_gitignored_files_enabled(),
    ))
}

pub(crate) fn filter_visible_vault_entries(
    vault_path: &Path,
    entries: Vec<VaultEntry>,
    hide_gitignored: bool,
) -> Vec<VaultEntry> {
    vault::filter_gitignored_entries(vault_path, entries, hide_gitignored)
        .into_iter()
        .filter(|entry| !is_app_settings_file(vault_path, entry))
        .collect()
}

fn is_app_settings_file(vault_path: &Path, entry: &VaultEntry) -> bool {
    let path = Path::new(&entry.path)
        .strip_prefix(vault_path)
        .unwrap_or_else(|_| Path::new(&entry.path));
    match path.parent() {
        Some(parent) if parent == Path::new("views") => {
            path.extension().and_then(|extension| extension.to_str()) == Some("yml")
        }
        Some(parent) if parent == Path::new("layouts") => {
            path.extension().and_then(|extension| extension.to_str()) == Some("yml")
                && path
                    .file_stem()
                    .and_then(|stem| stem.to_str())
                    .is_some_and(|stem| {
                        base64::Engine::decode(
                            &base64::engine::general_purpose::URL_SAFE_NO_PAD,
                            stem,
                        )
                        .is_ok()
                    })
        }
        _ => false,
    }
}

fn scan_visible_vault_folders(vault_path: &Path) -> Result<Vec<FolderNode>, String> {
    let folders = vault::scan_vault_folders(vault_path)?;
    Ok(vault::filter_gitignored_folders(
        vault_path,
        folders,
        crate::settings::hide_gitignored_files_enabled(),
    ))
}

/// Sync the `title` frontmatter field with the filename on note open.
/// Returns `true` if the file was modified (title was absent or desynced).
pub(crate) fn sync_note_title_blocking(
    path: PathBuf,
    vault_path: Option<PathBuf>,
) -> Result<bool, String> {
    use vault::SyncAction;

    let vault = vault_path.as_deref().map(Path::to_string_lossy);
    with_mutating_path(
        &path.to_string_lossy(),
        vault.as_deref(),
        ValidatedPathMode::Existing,
        |_, validated_path| {
            let action = vault::sync_title_on_open(Path::new(validated_path))?;
            Ok(matches!(action, SyncAction::Updated { .. }))
        },
    )
}

#[tauri::command]
pub async fn sync_note_title(path: PathBuf, vault_path: Option<PathBuf>) -> Result<bool, String> {
    super::off_main_thread(move || sync_note_title_blocking(path, vault_path)).await
}

#[tauri::command]
pub fn save_image(
    app_handle: tauri::AppHandle,
    vault_path: PathBuf,
    filename: String,
    data: String,
) -> Result<String, String> {
    with_image_asset_scope(&app_handle, vault_path.as_path(), |requested_root| {
        vault::guarded_write::with_worktree_mutation(&[Path::new(requested_root)], || {
            vault::save_image(requested_root, &filename, &data)
        })
    })
}

#[tauri::command]
pub fn copy_image_to_vault(
    app_handle: tauri::AppHandle,
    vault_path: PathBuf,
    source_path: PathBuf,
) -> Result<String, String> {
    with_image_asset_scope(&app_handle, vault_path.as_path(), |requested_root| {
        vault::guarded_write::with_worktree_mutation(&[Path::new(requested_root)], || {
            vault::copy_image_to_vault(requested_root, source_path.to_string_lossy().as_ref())
        })
    })
}

#[tauri::command]
pub async fn download_remote_image_to_vault(
    app_handle: tauri::AppHandle,
    vault_path: PathBuf,
    url: String,
) -> Result<String, String> {
    crate::commands::blocking::run_blocking_labeled("Remote image task failed", move || {
        with_image_asset_scope(&app_handle, vault_path.as_path(), |requested_root| {
            vault::download_remote_image(requested_root, &url)
        })
    })
    .await?
}

#[tauri::command]
pub async fn list_vault(path: PathBuf) -> Result<Vec<VaultEntry>, String> {
    crate::commands::blocking::run_blocking(move || {
        with_expanded_vault_root(path.as_path(), scan_visible_vault_entries)
    })
    .await?
}

#[tauri::command]
pub async fn read_vault_snapshot(path: PathBuf) -> Result<Option<Vec<VaultEntry>>, String> {
    let hide_gitignored = crate::settings::hide_gitignored_files_enabled();
    crate::commands::blocking::run_blocking(move || {
        with_expanded_vault_root(path.as_path(), |vault_path| {
            let snapshot = vault::read_vault_snapshot(vault_path)?;
            Ok(snapshot
                .map(|entries| filter_visible_vault_entries(vault_path, entries, hide_gitignored)))
        })
    })
    .await?
}

#[tauri::command]
pub async fn list_vault_folders(path: PathBuf) -> Result<Vec<FolderNode>, String> {
    crate::commands::blocking::run_blocking(move || {
        with_expanded_vault_root(path.as_path(), scan_visible_vault_folders)
    })
    .await?
}

#[cfg(test)]
#[path = "file_cmds_tests.rs"]
mod tests;

#[cfg(test)]
mod byte_save_tests {
    use super::*;
    use base64::Engine;
    use tauri::http::HeaderMap;
    use tauri::ipc::InvokeBody;

    fn path_headers(path: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        let encoded = base64::engine::general_purpose::STANDARD.encode(path);
        headers.insert("x-metis-note-path", encoded.parse().unwrap());
        headers
    }

    #[test]
    fn embedded_image_bytes_and_unicode_path_roundtrip() {
        let path = "/vault/日本語 🖼.md";
        let content = format!(
            "![photo](data:image/png;base64,{})\nTyped — 日本語",
            "A".repeat(8 * 1024 * 1024)
        );
        let body = InvokeBody::Raw(content.as_bytes().to_vec());
        let (decoded_path, decoded_content) =
            decode_note_bytes_request(&body, &path_headers(path)).unwrap();
        assert_eq!(decoded_path, PathBuf::from(path));
        assert_eq!(decoded_content, content);
    }

    #[test]
    fn malformed_byte_requests_fail_without_writing() {
        let body = InvokeBody::Raw(vec![255]);
        assert_eq!(
            decode_note_bytes_request(&body, &path_headers("/vault/note.md")).unwrap_err(),
            "ineligible"
        );
        assert_eq!(
            decode_note_bytes_request(&body, &HeaderMap::new()).unwrap_err(),
            "ineligible"
        );
        let json = InvokeBody::Json(serde_json::json!({"content": "draft"}));
        assert_eq!(
            decode_note_bytes_request(&json, &path_headers("/vault/note.md")).unwrap_err(),
            "ineligible"
        );
        let mut invalid_headers = HeaderMap::new();
        invalid_headers.insert("x-metis-note-path", "%%%".parse().unwrap());
        assert_eq!(
            decode_note_bytes_request(&body, &invalid_headers).unwrap_err(),
            "ineligible"
        );
    }
}
