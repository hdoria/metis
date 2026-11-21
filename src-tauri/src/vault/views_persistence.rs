use serde::{Deserialize, Serialize};
use serde_yaml::{Mapping, Value};
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::Path;

use super::filter_edits::edit_filters;
use super::ViewDefinition;
use crate::vault::guarded_write::{
    check_git_state, file_revision, io_code, replace_existing_checked,
};
use crate::vault::write_scope::WriteScope;

#[derive(Debug, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ViewMutation {
    Create {
        definition: ViewDefinition,
    },
    Edit {
        expected_revision: String,
        patch: Mapping,
    },
}

#[derive(Debug, PartialEq, Serialize)]
pub struct ViewWriteReceipt {
    pub content: String,
    pub revision: String,
}

impl ViewWriteReceipt {
    fn new(content: String) -> Self {
        Self {
            revision: file_revision(content.as_bytes()),
            content,
        }
    }
}

/// Save beneath the validated Views directory while the caller holds its worktree lock.
pub(crate) fn save_view(
    scope: &WriteScope,
    target: &Path,
    mutation: ViewMutation,
) -> Result<ViewWriteReceipt, String> {
    match mutation {
        ViewMutation::Create { definition } => create_view(scope, target, &definition),
        ViewMutation::Edit {
            expected_revision,
            patch,
        } => patch_view(scope.root(), target, &expected_revision, |root| {
            edit_definition(root, patch.clone())
        }),
    }
}

fn create_view(
    scope: &WriteScope,
    target: &Path,
    definition: &ViewDefinition,
) -> Result<ViewWriteReceipt, String> {
    check_git_state(scope.root())?;
    let parent = target.parent().ok_or("ineligible")?;
    fs::create_dir_all(parent).map_err(io_code)?;
    scope.validate(parent)?;
    let yaml = serde_yaml::to_string(definition).map_err(|_| "invalid_view")?;
    let mut staged = tempfile::NamedTempFile::new_in(parent).map_err(io_code)?;
    staged.write_all(yaml.as_bytes()).map_err(io_code)?;
    staged.as_file().sync_all().map_err(io_code)?;
    check_git_state(scope.root())?;
    if scope.resolve(target)? != target {
        return Err("ineligible".into());
    }
    staged.persist_noclobber(target).map_err(|error| {
        if error.error.kind() == ErrorKind::AlreadyExists {
            "exists".into()
        } else {
            io_code(error.error)
        }
    })?;
    Ok(ViewWriteReceipt::new(yaml))
}

fn patch_view(
    root: &Path,
    target: &Path,
    revision: &str,
    edit: impl Fn(&mut Mapping) -> Result<(), String>,
) -> Result<ViewWriteReceipt, String> {
    let mut receipt = None;
    replace_existing_checked(root, target, revision, |content| {
        let source = std::str::from_utf8(content).map_err(|_| "invalid_view")?;
        let mut expected: Mapping = serde_yaml::from_str(source).map_err(|_| "invalid_view")?;
        let (original, tokens) = super::scalar_tokens::ScalarTokens::parse(source)?;
        let mut updated = original.clone();
        edit(&mut updated)?;
        let published = if updated == original {
            source.to_owned()
        } else {
            edit(&mut expected)?;
            let published = tokens.render(&updated)?;
            let actual: Mapping = serde_yaml::from_str(&published).map_err(|_| "invalid_view")?;
            if actual != expected {
                return Err("invalid_view".into());
            }
            let _: ViewDefinition = serde_yaml::from_str(&published).map_err(|_| "invalid_view")?;
            published
        };
        let replacement = published.as_bytes().to_vec();
        receipt = Some(ViewWriteReceipt::new(published));
        Ok(replacement)
    })?;
    receipt.ok_or_else(|| "invalid_view".into())
}

fn edit_definition(root: &mut Mapping, patch: Mapping) -> Result<(), String> {
    for (key, value) in patch {
        match key.as_str() {
            Some("name") => {
                root.insert(key, value);
            }
            Some("icon" | "color" | "sort" | "order" | "listPropertiesDisplay") => {
                write_optional_key(root, key, Some(value));
            }
            Some("filters") => {
                let current = root.get_mut("filters").ok_or("invalid_view")?;
                edit_filters(current, value)?;
            }
            Some("presentation") => edit_presentation(root, value)?,
            _ => return Err("invalid_view".into()),
        }
    }
    Ok(())
}

pub(super) fn write_optional_key(map: &mut Mapping, key: Value, value: Option<Value>) {
    match value {
        Some(value) if !value.is_null() => {
            map.insert(key, value);
        }
        _ => {
            map.remove(&key);
        }
    }
}

/// Replace the layout with the patch. The client sends the whole layout, unknown keys
/// included, so keys it leaves out are removed. Unchanged values keep their original YAML.
fn edit_presentation(root: &mut Mapping, patch: Value) -> Result<(), String> {
    let existing = match root.get("presentation") {
        None | Some(Value::Null) => Mapping::new(),
        Some(Value::Mapping(existing)) => existing.clone(),
        Some(_) => return Err("unsupported_layout".into()),
    };
    let fields = match patch {
        Value::Null => {
            root.remove("presentation");
            return Ok(());
        }
        Value::Mapping(fields) => fields,
        _ => return Err("invalid_view".into()),
    };
    let mut next = Mapping::new();
    for (key, value) in fields {
        if value.is_null() {
            continue;
        }
        let kept = existing.get(&key).filter(|original| **original == value).cloned();
        next.insert(key, kept.unwrap_or(value));
    }
    root.insert("presentation".into(), Value::Mapping(next));
    Ok(())
}
