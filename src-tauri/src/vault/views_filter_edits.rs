use serde::Deserialize;
use serde_yaml::{Mapping, Value};
use std::collections::HashSet;

use super::persistence::write_optional_key;
use super::FilterNode;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FilterGroupEdit {
    mode: Option<FilterMode>,
    children: Option<Vec<FilterChildEdit>>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum FilterMode {
    All,
    Any,
}

impl FilterMode {
    fn key(self) -> &'static str {
        match self {
            Self::All => "all",
            Self::Any => "any",
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
enum FilterChildEdit {
    Existing {
        index: usize,
        edit: Option<FilterNodeEdit>,
    },
    New {
        node: FilterNode,
    },
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
enum FilterNodeEdit {
    Group { patch: FilterGroupEdit },
    Condition { patch: Mapping },
}

pub(super) fn edit_filters(current: &mut Value, update: Value) -> Result<(), String> {
    let patch = serde_yaml::from_value(update).map_err(|_| "invalid_filter_edit")?;
    edit_group(current, patch)
}

fn group_key(map: &Mapping) -> Option<&'static str> {
    ["all", "any"]
        .into_iter()
        .find(|key| map.get(key).is_some_and(Value::is_sequence))
}

fn edit_group(current: &mut Value, patch: FilterGroupEdit) -> Result<(), String> {
    let map = current.as_mapping_mut().ok_or("invalid_filter_edit")?;
    let key = group_key(map).ok_or("invalid_filter_edit")?;
    let next_key = patch.mode.map_or(key, FilterMode::key);
    let raw = map.remove(key).ok_or("invalid_filter_edit")?;
    let next = match patch.children {
        Some(children) => {
            let raw_children = raw.as_sequence().ok_or("invalid_filter_edit")?;
            Value::Sequence(edit_children(raw_children, children)?)
        }
        None => raw,
    };
    map.insert(next_key.into(), next);
    Ok(())
}

fn edit_children(raw: &[Value], children: Vec<FilterChildEdit>) -> Result<Vec<Value>, String> {
    let mut claimed = HashSet::with_capacity(children.len());
    children
        .into_iter()
        .map(|child| match child {
            FilterChildEdit::Existing { index, edit } => {
                if !claimed.insert(index) {
                    return Err("ambiguous_filters".into());
                }
                let mut node = raw.get(index).ok_or("invalid_filter_edit")?.clone();
                match edit {
                    Some(FilterNodeEdit::Group { patch }) => edit_group(&mut node, patch)?,
                    Some(FilterNodeEdit::Condition { patch }) => edit_condition(&mut node, patch)?,
                    None => (),
                }
                Ok(node)
            }
            FilterChildEdit::New { node } => {
                serde_yaml::to_value(node).map_err(|_| "invalid_filter_edit".into())
            }
        })
        .collect()
}

fn edit_condition(node: &mut Value, patch: Mapping) -> Result<(), String> {
    let map = node.as_mapping_mut().ok_or("invalid_filter_edit")?;
    if group_key(map).is_some() {
        return Err("invalid_filter_edit".into());
    }
    for (key, value) in patch {
        if !matches!(key.as_str(), Some("field" | "op" | "regex" | "value")) {
            return Err("invalid_filter_edit".into());
        }
        write_optional_key(map, key, Some(value));
    }
    Ok(())
}
