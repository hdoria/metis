use super::super::boundary::{with_document_target, VaultBoundary};
use crate::commands::blocking::run_blocking;
use crate::frontmatter::kanban::{
    edit_content, inspect_content, Inspection, MoveIntent, Overrides,
};
use crate::vault::guarded_write::{
    check_git_state, file_revision, io_code, replace_existing_checked,
};
use crate::vault::write_scope::WriteScope;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{fs, path::Path};
use tauri::ipc::{InvokeBody, Request};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct InspectRequest {
    #[serde(deserialize_with = "explicit_owner")]
    vault_path: String,
    paths: Vec<String>,
    property: String,
    display_mode_overrides: Overrides,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MoveRequest {
    #[serde(deserialize_with = "explicit_owner")]
    vault_path: String,
    path: String,
    expected_revision: String,
    #[serde(flatten)]
    intent: MoveIntent,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardSnapshot {
    path: String,
    vault_path: String,
    revision: Option<String>,
    #[serde(flatten)]
    inspection: Inspection,
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
enum Outcome {
    Written,
    Unchanged,
}

#[derive(Serialize)]
pub struct MoveResult {
    outcome: Outcome,
    revision: String,
    content: String,
}

fn explicit_owner<'de, D: serde::Deserializer<'de>>(decoder: D) -> Result<String, D::Error> {
    let root = String::deserialize(decoder)?;
    if root.trim().is_empty() {
        return Err(serde::de::Error::custom("missing owner"));
    }
    Ok(root)
}

fn decode_kanban_request<T: DeserializeOwned>(body: &InvokeBody) -> Result<T, String> {
    let InvokeBody::Json(json) = body else {
        return Err("ineligible".into());
    };
    T::deserialize(json).map_err(|_| "ineligible".into())
}

async fn dispatch<T: DeserializeOwned + Send + 'static, R: Send + 'static>(
    body: &InvokeBody,
    operation: fn(T) -> Result<R, String>,
) -> Result<R, String> {
    let args = decode_kanban_request(body)?;
    run_blocking(move || operation(args))
        .await
        .map_err(|_| "unavailable")?
}

#[tauri::command]
pub async fn inspect_kanban_cards(request: Request<'_>) -> Result<Vec<CardSnapshot>, String> {
    dispatch(request.body(), inspect_cards).await
}

#[tauri::command]
pub async fn move_kanban_card(request: Request<'_>) -> Result<MoveResult, String> {
    dispatch(request.body(), move_card).await
}

struct InspectionBatch {
    boundary: VaultBoundary,
    scope: WriteScope,
    git_error: Option<String>,
}

impl InspectionBatch {
    fn open(root: &str) -> Result<Self, String> {
        let boundary = VaultBoundary::from_request(Some(root)).map_err(|_| "unavailable")?;
        let scope = WriteScope::new(boundary.requested_root())?;
        let git_error = check_git_state(scope.root()).err();
        Ok(Self {
            boundary,
            scope,
            git_error,
        })
    }

    fn read(&self, request: &InspectRequest, path: &str) -> Result<(String, Inspection), String> {
        let requested = self.boundary.requested_path(path);
        let target = self.scope.resolve(&requested)?;
        let metadata = regular_markdown(&requested, &target)?;
        let bytes = fs::read(&target).map_err(io_code)?;
        let revision = file_revision(&bytes);
        let mut inspected = match std::str::from_utf8(&bytes) {
            Ok(note) => inspect_content(note, &request.property, &request.display_mode_overrides),
            Err(_) => Inspection::unknown("ineligible".into()),
        };
        if let Some(reason) = self
            .git_error
            .clone()
            .or_else(|| write_error(&target, &metadata))
        {
            inspected.disallow(reason);
        }
        Ok((revision, inspected))
    }
}

fn regular_markdown(requested: &Path, canonical: &Path) -> Result<fs::Metadata, String> {
    let metadata = requested.symlink_metadata().map_err(io_code)?;
    let markdown = [requested, canonical]
        .into_iter()
        .all(crate::frontmatter::is_markdown_path);
    if !metadata.is_file() || !markdown {
        return Err("ineligible".into());
    }
    Ok(metadata)
}

fn write_error(path: &Path, metadata: &fs::Metadata) -> Option<String> {
    if metadata.permissions().readonly() {
        return Some("read_only".into());
    }
    fs::OpenOptions::new()
        .write(true)
        .open(path)
        .err()
        .map(io_code)
}

fn inspect_cards(request: InspectRequest) -> Result<Vec<CardSnapshot>, String> {
    let batch = InspectionBatch::open(&request.vault_path);
    Ok(request
        .paths
        .iter()
        .map(|path| {
            let observed = batch
                .as_ref()
                .map_err(Clone::clone)
                .and_then(|b| b.read(&request, path));
            let (revision, inspection) = match observed {
                Ok((hash, inspected)) => (Some(hash), inspected),
                Err(reason) => (None, Inspection::unknown(reason)),
            };
            CardSnapshot {
                path: path.clone(),
                vault_path: request.vault_path.clone(),
                revision,
                inspection,
            }
        })
        .collect())
}

fn move_card(request: MoveRequest) -> Result<MoveResult, String> {
    with_document_target(
        &request.path,
        Some(&request.vault_path),
        |scope, requested, canonical| {
            regular_markdown(requested, canonical)?;
            let mut receipt = None;
            replace_existing_checked(
                scope.root(),
                requested,
                &request.expected_revision,
                |original| {
                    let text = std::str::from_utf8(original).map_err(|_| "ineligible")?;
                    let content = edit_content(text, &request.intent)?;
                    let bytes = content.as_bytes().to_vec();
                    let outcome = if original == bytes {
                        Outcome::Unchanged
                    } else {
                        Outcome::Written
                    };
                    receipt = Some(MoveResult {
                        outcome,
                        revision: file_revision(&bytes),
                        content,
                    });
                    Ok(bytes)
                },
            )?;
            receipt.ok_or_else(|| "io".into())
        },
    )
}

#[cfg(test)]
mod kanban_command_tests;
