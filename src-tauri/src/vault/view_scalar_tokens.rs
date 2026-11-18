//! Preserve scalar spellings while editing mappings with serde_yaml's finite-precision numbers.
use serde_yaml::{Mapping, Value};
use std::collections::HashMap;
use yaml_rust2::scanner::{Scanner, TScalarStyle, Token, TokenType};

pub(super) struct ScalarTokens(HashMap<String, String>);

impl ScalarTokens {
    pub(super) fn parse(source: &str) -> Result<(Mapping, Self), String> {
        let mut tokens = HashMap::new();
        let prefix = uuid::Uuid::new_v4().simple().to_string();
        let protected = rewrite_plain(source, |scalar| {
            // Include integral and exponent forms. A surviving node carries its token
            // through mapping/sequence edits, even when two decimals round identically.
            if !needs_verbatim_number(scalar) {
                return None;
            }
            let marker = format!("metisScalar{prefix}x{}", tokens.len());
            tokens.insert(marker.clone(), scalar.to_owned());
            Some(marker)
        })?;
        let mapping = serde_yaml::from_str(&protected).map_err(|_| "invalid_view")?;
        Ok((mapping, Self(tokens)))
    }

    pub(super) fn render(&self, mapping: &Mapping) -> Result<String, String> {
        let yaml = serde_yaml::to_string(mapping).map_err(|_| "invalid_view")?;
        rewrite_plain(&yaml, |scalar| self.0.get(scalar).cloned())
    }
}

fn needs_verbatim_number(scalar: &str) -> bool {
    if !numeric_spelling(scalar) {
        return false;
    }
    let Ok(value) = serde_yaml::from_str::<Value>(scalar) else {
        return false;
    };
    !serde_yaml::to_string(&value).is_ok_and(|rendered| rendered.trim_end() == scalar)
}

fn numeric_spelling(scalar: &str) -> bool {
    let unsigned = scalar.trim_start_matches(['+', '-']);
    if matches!(unsigned.as_bytes(), [b'0', b'x' | b'o' | b'b', ..]) {
        return true;
    }
    if matches!(unsigned.to_ascii_lowercase().as_str(), ".inf" | ".nan") {
        return true;
    }
    scalar.parse::<f64>().is_ok()
}

fn rewrite_plain(
    source: &str,
    mut replace: impl FnMut(&str) -> Option<String>,
) -> Result<String, String> {
    let positions: Vec<_> = source.char_indices().map(|(index, _)| index).collect();
    let mut scanner = Scanner::new(source.chars());
    let mut result = String::new();
    let mut cursor = 0;
    let mut string_tag = false;
    for Token(mark, token) in scanner.by_ref() {
        let Some(scalar) = plain_scalar(token, &mut string_tag)? else {
            continue;
        };
        let Some(substitute) = replace(&scalar) else {
            continue;
        };
        let start = *positions.get(mark.index()).ok_or("invalid_view")?;
        let prefix = source.get(cursor..start).ok_or("invalid_view")?;
        if !source[start..].starts_with(&scalar) {
            return Err("invalid_view".into());
        }
        result.push_str(prefix);
        result.push_str(&substitute);
        cursor = start + scalar.len();
    }
    if scanner.get_error().is_some() {
        return Err("invalid_view".into());
    }
    result.push_str(&source[cursor..]);
    Ok(result)
}

fn plain_scalar(token: TokenType, string_tag: &mut bool) -> Result<Option<String>, String> {
    match token {
        // Explicit tags may coerce quoted or folded text to a number. Refuse forms
        // that cannot carry their original spelling through the mapping editor.
        TokenType::Tag(handle, suffix) if numeric_tag(&handle, &suffix) => {
            Err("invalid_view".into())
        }
        TokenType::Tag(handle, suffix) => {
            *string_tag = matches!(
                (handle.as_str(), suffix.as_str()),
                ("!!", "str") | (_, "tag:yaml.org,2002:str")
            );
            Ok(None)
        }
        // The anchor and tag can appear in either order on the same YAML node.
        TokenType::Anchor(_) => Ok(None),
        TokenType::TagDirective(_, _) => Err("invalid_view".into()),
        TokenType::Scalar(TScalarStyle::Plain, scalar) => {
            Ok((!std::mem::take(string_tag)).then_some(scalar))
        }
        _ => {
            *string_tag = false;
            Ok(None)
        }
    }
}

fn numeric_tag(handle: &str, suffix: &str) -> bool {
    matches!(
        (handle, suffix),
        ("!!", "float" | "int") | (_, "tag:yaml.org,2002:float" | "tag:yaml.org,2002:int")
    )
}
