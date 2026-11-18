mod inspector;
mod policy;
mod syntax;
#[cfg(test)]
mod tests;

use super::keys::{frontmatter_keys_match, FrontmatterKey};
use policy::ScalarText;
use serde::{Deserialize, Serialize};
use serde_yaml::Value;
use std::collections::HashMap;
use syntax::Document;

const INELIGIBLE: &str = "ineligible";

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DisplayMode {
    Text,
    Number,
    Date,
    Boolean,
    Status,
    Url,
    Tags,
    Color,
}

pub type Overrides = HashMap<String, DisplayMode>;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(
    tag = "kind",
    content = "value",
    rename_all = "lowercase",
    deny_unknown_fields
)]
pub enum Source {
    Missing,
    Null,
    Blank(String),
    Text(String),
    Incompatible,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inspection {
    candidate_text_keys: Vec<String>,
    source: Source,
    source_key: Option<String>,
    display_mode_override: Option<DisplayMode>,
    eligible: bool,
    reason: Option<String>,
}

impl Inspection {
    pub(crate) fn unknown(reason: String) -> Self {
        Self {
            candidate_text_keys: Vec::new(),
            source: Source::Incompatible,
            source_key: None,
            display_mode_override: None,
            eligible: false,
            reason: Some(reason),
        }
    }

    pub(crate) fn disallow(&mut self, reason: String) {
        self.eligible = false;
        self.reason = Some(reason);
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MoveIntent {
    property: String,
    expected_source: Source,
    #[serde(deserialize_with = "Option::deserialize")]
    expected_display_mode_override: Option<DisplayMode>,
    display_mode_overrides: Overrides,
    #[serde(deserialize_with = "Option::deserialize")]
    destination: Option<String>,
}

struct Field<'a> {
    key: &'a str,
    present: bool,
    mode: Option<DisplayMode>,
    source: Source,
}

fn field<'a>(doc: &'a Document, property: &'a str, modes: &Overrides) -> Field<'a> {
    let name = FrontmatterKey::new(property);
    let renderer_key = name.inspector_identity();
    let physical = doc.mapping.keys().filter_map(Value::as_str).find(|k| {
        let key = FrontmatterKey::new(k);
        frontmatter_keys_match(key, name) || key.inspector_identity() == renderer_key
    });
    let key = physical.unwrap_or(property);
    let mode = modes.get(key).copied();
    let source = if name.kanban_allowed() && FrontmatterKey::new(key).kanban_allowed() {
        classify(doc, FrontmatterKey::new(key), mode)
    } else {
        Source::Incompatible
    };
    Field {
        key,
        present: physical.is_some(),
        mode,
        source,
    }
}

impl inspector::Scalar<'_> {
    fn compatible(self, name: FrontmatterKey, mode: Option<DisplayMode>) -> bool {
        let projected = ScalarText(self.text);
        projected.physical(self.plain) && name.compatible(Some(projected), mode)
    }
}

fn classify(doc: &Document, name: FrontmatterKey, mode: Option<DisplayMode>) -> Source {
    let key = name.as_str();
    let Some(value) = doc.mapping.get(key) else {
        return unassigned(Source::Missing, name, mode);
    };
    let Some(span) = doc.span(key) else {
        return Source::Incompatible;
    };
    if !inspector::Scalar::parse(span.raw_line_value).is_some_and(|v| v.compatible(name, mode)) {
        return Source::Incompatible;
    }
    match value {
        Value::Null => unassigned(Source::Null, name, mode),
        Value::String(s) => classify_yaml_text(ScalarText(s), span.plain, name, mode),
        _ => Source::Incompatible,
    }
}

fn unassigned(source: Source, name: FrontmatterKey, mode: Option<DisplayMode>) -> Source {
    if name.compatible(None, mode) {
        source
    } else {
        Source::Incompatible
    }
}

fn classify_yaml_text(
    text: ScalarText,
    plain: bool,
    name: FrontmatterKey,
    mode: Option<DisplayMode>,
) -> Source {
    let projected = text.for_yaml_style(plain);
    if !projected.physical(plain) || !name.compatible(Some(projected), mode) {
        return Source::Incompatible;
    }
    if text.blank() {
        Source::Blank(text.0.into())
    } else {
        Source::Text(text.0.into())
    }
}

pub(crate) fn inspect_content(content: &str, key: &str, modes: &Overrides) -> Inspection {
    let doc = match Document::parse(content) {
        Ok(doc) => doc,
        Err(reason) => return Inspection::unknown(reason),
    };
    let observed = field(&doc, key, modes);
    let eligible = observed.source != Source::Incompatible;
    let candidate_text_keys = doc
        .mapping
        .keys()
        .filter_map(Value::as_str)
        .filter(|k| FrontmatterKey::new(k).kanban_allowed())
        .filter(|k| {
            matches!(
                classify(&doc, FrontmatterKey::new(k), modes.get(*k).copied()),
                Source::Text(_) | Source::Blank(_)
            )
        })
        .map(str::to_owned)
        .collect();
    Inspection {
        candidate_text_keys,
        source: observed.source,
        source_key: observed.present.then(|| observed.key.into()),
        display_mode_override: observed.mode,
        eligible,
        reason: (!eligible).then(|| INELIGIBLE.into()),
    }
}

fn same_column(source: &Source, destination: Option<&str>) -> bool {
    match (source, destination) {
        (Source::Missing | Source::Blank(_) | Source::Null, None) => true,
        (Source::Text(current), Some(new)) => current == new,
        _ => false,
    }
}

pub(crate) fn edit_content(content: &str, intent: &MoveIntent) -> Result<String, String> {
    let doc = Document::parse(content)?;
    let observed = field(&doc, &intent.property, &intent.display_mode_overrides);
    if observed.mode != intent.expected_display_mode_override {
        return Err("stale".into());
    }
    if observed.source == Source::Incompatible {
        return Err(INELIGIBLE.into());
    }
    if observed.source != intent.expected_source {
        return Err("stale".into());
    }
    let destination = intent.destination.as_deref();
    if destination.map(ScalarText).is_some_and(ScalarText::blank) {
        return Err(INELIGIBLE.into());
    }
    if same_column(&observed.source, destination) {
        return Ok(content.into());
    }
    let key = observed.key.to_owned();
    let result = doc.rewrite(&key, destination)?;
    let patched = Document::parse(&result)?;
    if !same_column(
        &field(&patched, &intent.property, &intent.display_mode_overrides).source,
        destination,
    ) {
        return Err(INELIGIBLE.into());
    }
    doc.verify(&patched, &key, destination)?;
    Ok(result)
}
