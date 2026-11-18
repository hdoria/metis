//! Physical-line projection used by src/utils/frontmatter.ts. These spellings
//! constrain eligibility; the YAML parser independently supplies the actual source value.
use crate::frontmatter::keys::FrontmatterKey;
use regex::Regex;
use std::sync::OnceLock;

// ECMAScript WhiteSpace + LineTerminator includes BOM and excludes NEXT LINE.
pub(super) fn space(ch: char) -> bool {
    ch == '\u{feff}' || (ch.is_whitespace() && ch != '\u{85}')
}

pub(super) fn line_key(line: &str) -> Option<FrontmatterKey<'_>> {
    if line.starts_with([' ', '\t', '#']) {
        return None;
    }
    // Corresponds to parseKeyValueLine's key portion. Document::parse rejects NEL
    // and nonstandard line breaks before projection.
    static KEY: OnceLock<Regex> = OnceLock::new();
    let pattern = KEY.get_or_init(|| Regex::new(r#"^["']?([^"':]+)["']?[\s\u{feff}]*:"#).unwrap());
    let key = pattern.captures(line)?.get(1)?.as_str();
    Some(FrontmatterKey::new(key.trim_matches(space)))
}

pub(super) struct Scalar<'a> {
    pub text: &'a str,
    pub plain: bool,
}

impl<'a> Scalar<'a> {
    pub fn parse(rhs: &'a str) -> Option<Self> {
        let value = rhs.trim_matches(space);
        let inline_list =
            value.starts_with('[') && value.ends_with(']') && !value.starts_with("[[");
        if inline_list || matches!(value, "|" | ">") {
            return None;
        }
        // parseScalar removes a quote at each edge independently. Only an
        // unchanged token can become a numeric scalar in the inspector.
        let start = value.strip_prefix(['"', '\'']).unwrap_or(value);
        let text = start.strip_suffix(['"', '\'']).unwrap_or(start);
        Some(Self {
            text,
            plain: text.len() == value.len(),
        })
    }
}
