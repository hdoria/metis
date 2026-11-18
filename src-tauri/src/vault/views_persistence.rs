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
    Presentation {
        expected_revision: String,
        patch: ViewPresentationPatch,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum LayoutType {
    List,
    Kanban,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewPresentationPatch {
    #[serde(rename = "type")]
    layout_type: Option<LayoutType>,
    property: Option<String>,
    column_order: Option<Vec<Option<String>>>,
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
        ViewMutation::Presentation {
            expected_revision,
            patch,
        } => patch_view(scope.root(), target, &expected_revision, |root| {
            edit_presentation(root, patch.clone())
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

fn child_mapping<'a>(map: &'a mut Mapping, name: &str) -> Result<&'a mut Mapping, String> {
    map.entry(Value::String(name.into()))
        .or_insert_with(|| Value::Mapping(Mapping::new()))
        .as_mapping_mut()
        .ok_or_else(|| "unsupported_layout".into())
}

fn edit_presentation(root: &mut Mapping, patch: ViewPresentationPatch) -> Result<(), String> {
    let ViewPresentationPatch {
        layout_type,
        property,
        column_order,
    } = patch;
    let changes_kanban = property.is_some() || column_order.is_some();
    if layout_type.is_none() && !changes_kanban {
        return Ok(());
    }
    let presentation = child_mapping(root, "presentation")?;
    if let Some(layout_type) = layout_type {
        presentation.insert(
            "type".into(),
            serde_yaml::to_value(layout_type).map_err(|_| "invalid_view")?,
        );
    }
    if changes_kanban {
        let kanban = child_mapping(presentation, "kanban")?;
        edit_kanban(kanban, property, column_order)?;
    }
    Ok(())
}

fn edit_kanban(
    kanban: &mut Mapping,
    property: Option<String>,
    column_order: Option<Vec<Option<String>>>,
) -> Result<(), String> {
    if let Some(property) = property {
        kanban.insert("property".into(), Value::String(property));
    }
    if let Some(column_order) = column_order {
        kanban.insert(
            "columnOrder".into(),
            serde_yaml::to_value(column_order).map_err(|_| "invalid_view")?,
        );
    }
    Ok(())
}
