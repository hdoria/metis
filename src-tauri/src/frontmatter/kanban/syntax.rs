//! The semantic parser validates the mapping. Scanner tokens identify real root keys;
//! all edits use byte ranges in the original UTF-8, never serializer output.
use super::{inspector, INELIGIBLE};
use crate::frontmatter::keys::{canonical_known_frontmatter_key, FrontmatterKey};
use serde_yaml::{Mapping, Value};
use std::collections::{HashMap, HashSet};
use std::ops::Range;
use yaml_rust2::scanner::{Marker, Scanner, TScalarStyle, Token, TokenType};

pub(super) struct Document<'a> {
    pub mapping: Mapping,
    entries: HashMap<String, Entry>,
    content: &'a str,
    block: Block,
}

struct Block {
    yaml: Range<usize>,
    fenced: bool,
    eol: &'static str,
}

fn delimiter(line: &str) -> bool {
    line.trim_end_matches([' ', '\t', '\r', '\n']) == "---"
}

impl Block {
    fn locate(content: &str) -> Result<Self, String> {
        let markdown = content.strip_prefix('\u{feff}').unwrap_or(content);
        let start = content.len() - markdown.len();
        let mut lines = markdown.split_inclusive('\n');
        let first = lines.next().unwrap_or("");
        let eol = if first.ends_with("\r\n") {
            "\r\n"
        } else {
            "\n"
        };
        if !delimiter(first) {
            return Self::absent(first, start, eol);
        }
        let header = start + first.len();
        let mut offset = header;
        for line in lines {
            if delimiter(line) {
                return Ok(Self {
                    yaml: header..offset,
                    fenced: true,
                    eol,
                });
            }
            offset += line.len();
        }
        Err(INELIGIBLE.into())
    }
    fn absent(first: &str, start: usize, eol: &'static str) -> Result<Self, String> {
        let ambiguous = first.trim_start().strip_prefix("---").is_some_and(|tail| {
            tail.trim_start().starts_with('#') || tail.trim().is_empty() || tail.starts_with('\r')
        });
        if ambiguous {
            return Err(INELIGIBLE.into());
        }
        Ok(Self {
            yaml: start..start,
            fenced: false,
            eol,
        })
    }
}

struct Entry {
    line: Range<usize>,
    after_colon: usize,
    following: usize,
}

#[derive(Debug)]
struct RootKey {
    name: String,
    line: usize,
    colon: usize,
}

fn scan_key(tokens: &mut Scanner<impl Iterator<Item = char>>, start: Marker) -> Option<RootKey> {
    let Token(mark, TokenType::Scalar(_, name)) = tokens.next()? else {
        return None;
    };
    let Token(colon, TokenType::Value) = tokens.next()? else {
        return None;
    };
    (mark == start && colon.line() == mark.line()).then(|| RootKey {
        name,
        line: mark.line() - 1,
        colon: colon.col(),
    })
}

fn root_keys(yaml: &str) -> Result<Vec<RootKey>, String> {
    let mut scanner = Scanner::new(yaml.chars());
    let mut keys = Vec::new();
    while let Some(Token(mark, token)) = scanner.next() {
        match token {
            TokenType::Key if mark.col() == 0 => {
                keys.push(scan_key(&mut scanner, mark).ok_or(INELIGIBLE)?)
            }
            TokenType::Alias(_)
            | TokenType::Anchor(_)
            | TokenType::Tag(_, _)
            | TokenType::VersionDirective(_, _)
            | TokenType::TagDirective(_, _)
            | TokenType::DocumentStart
            | TokenType::DocumentEnd => return Err(INELIGIBLE.into()),
            TokenType::Scalar(TScalarStyle::Plain, s) if s == "<<" => return Err(INELIGIBLE.into()),
            _ => (),
        }
    }
    if scanner.get_error().is_some() || keys.iter().any(|k| k.name == "<<") {
        return Err(INELIGIBLE.into());
    }
    Ok(keys)
}

fn validate_key_projection(yaml: &str, keys: &[RootKey]) -> Result<(), String> {
    let mut native = keys.iter().peekable();
    for (index, line) in yaml.lines().enumerate() {
        let visible = inspector::line_key(line);
        if let Some(root) = native.next_if(|root| root.line == index) {
            if visible.map(FrontmatterKey::as_str) != Some(root.name.as_str()) {
                return Err(INELIGIBLE.into());
            }
        } else if visible.is_some_and(visible_lane) {
            // A renderer-only field cannot be associated with a physical entry.
            return Err(INELIGIBLE.into());
        }
    }
    Ok(())
}

fn visible_lane(key: FrontmatterKey) -> bool {
    let identity = key.inspector_identity();
    FrontmatterKey::new(&identity).kanban_allowed()
}

fn source_entries(
    yaml: &str,
    offset: usize,
    keys: Vec<RootKey>,
) -> Result<HashMap<String, Entry>, String> {
    let mut ranges = Vec::new();
    let mut pos = 0;
    for line in yaml.split_inclusive('\n') {
        ranges.push(pos..pos + line.len());
        pos += line.len();
    }
    let mut end = offset + yaml.len();
    let mut entries = HashMap::new();
    let mut identities = HashSet::new();
    let mut inspector_identities = HashSet::new();
    for key in keys.into_iter().rev() {
        let row = ranges.get(key.line).ok_or(INELIGIBLE)?;
        let (colon, ':') = yaml[row.clone()]
            .char_indices()
            .nth(key.colon)
            .ok_or(INELIGIBLE)?
        else {
            return Err(INELIGIBLE.into());
        };
        let identity = FrontmatterKey::new(&key.name);
        let normalized = canonical_known_frontmatter_key(identity)
            .map(str::to_owned)
            .unwrap_or_else(|| identity.normalized());
        if !identities.insert(normalized)
            || !inspector_identities.insert(identity.inspector_identity())
        {
            return Err(INELIGIBLE.into());
        }
        let line = offset + row.start..offset + row.end;
        let after_colon = line.start + colon + 1;
        let following = end;
        end = line.start;
        entries.insert(
            key.name,
            Entry {
                line,
                after_colon,
                following,
            },
        );
    }
    Ok(entries)
}

fn parse_mapping(yaml: &str, entries: &HashMap<String, Entry>) -> Result<Mapping, String> {
    let mapping = match serde_yaml::from_str(yaml).map_err(|_| INELIGIBLE)? {
        Value::Mapping(mapping) => mapping,
        Value::Null if yaml.lines().all(trivia) => return Ok(Mapping::new()),
        _ => return Err(INELIGIBLE.into()),
    };
    if mapping.len() != entries.len() || !entries.keys().all(|k| mapping.contains_key(k)) {
        return Err(INELIGIBLE.into());
    }
    // Empty flow mappings and explicitly typed roots do not offer a block insertion point.
    if entries.is_empty() {
        return Err(INELIGIBLE.into());
    }
    Ok(mapping)
}

fn trivia(line: &str) -> bool {
    let line = line.trim_start_matches([' ', '\t', '\r']);
    line.is_empty() || line.starts_with('#')
}

impl<'a> Document<'a> {
    pub fn parse(content: &'a str) -> Result<Self, String> {
        let block = Block::locate(content)?;
        let yaml = &content[block.yaml.clone()];
        if yaml.contains(['\u{85}', '\u{2028}', '\u{2029}']) {
            return Err(INELIGIBLE.into());
        }
        if yaml
            .as_bytes()
            .windows(2)
            .any(|w| w[0] == b'\r' && w[1] != b'\n')
        {
            return Err(INELIGIBLE.into());
        }
        let keys = root_keys(yaml)?;
        validate_key_projection(yaml, &keys)?;
        let entries = source_entries(yaml, block.yaml.start, keys)?;
        let mapping = parse_mapping(yaml, &entries)?;
        Ok(Self {
            mapping,
            entries,
            content,
            block,
        })
    }

    pub fn span(&self, key: &str) -> Option<ScalarSpan<'a>> {
        let entry = self.entries.get(key)?;
        if !self.content[entry.line.end..entry.following]
            .lines()
            .all(trivia)
        {
            return None;
        }
        ScalarSpan::from_entry(self, entry)
    }

    pub fn rewrite(&self, key: &str, destination: Option<&str>) -> Result<String, String> {
        let mut content = self.content.to_owned();
        let quoted = destination.map(quote);
        if let Some(entry) = self.entries.get(key) {
            let span = self.span(key).ok_or(INELIGIBLE)?;
            span.splice(&mut content, entry, quoted);
        } else if let Some(quoted) = quoted {
            let eol = self.block.eol;
            let mut line = format!("{}: {quoted}{eol}", quote(key));
            if !self.block.fenced {
                line = format!("---{eol}{line}---{eol}");
            }
            content.insert_str(self.block.yaml.end, &line);
        }
        Ok(content)
    }

    pub fn verify(
        self,
        new: &Document,
        key: &str,
        destination: Option<&str>,
    ) -> Result<(), String> {
        let mut wanted = self.mapping;
        match destination {
            Some(text) => {
                wanted.insert(Value::String(key.into()), Value::String(text.into()));
            }
            None => {
                wanted.remove(key);
            }
        }
        if wanted != new.mapping {
            return Err(INELIGIBLE.into());
        }
        Ok(())
    }
}

fn quote(value: &str) -> String {
    serde_json::to_string(value).expect("a Rust string serializes to JSON")
}

pub(super) struct ScalarSpan<'a> {
    pub raw_line_value: &'a str,
    value: Range<usize>,
    keep_comment_from: Option<usize>,
    pub plain: bool,
}

impl<'a> ScalarSpan<'a> {
    fn from_entry(doc: &Document<'a>, entry: &Entry) -> Option<Self> {
        let tail = doc.content[entry.after_colon..entry.line.end].trim_end_matches(['\r', '\n']);
        let trimmed = tail.trim_start_matches([' ', '\t']);
        let start = tail.len() - trimmed.len();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            return Some(Self::empty(
                entry,
                trimmed.is_empty().then_some(start),
                tail,
            ));
        }
        let plain = !trimmed.starts_with(['"', '\'']);
        if trimmed.starts_with(['|', '>', '[', '{', '!', '&', '*']) {
            return None;
        }
        let len = if plain {
            plain_length(trimmed)
        } else {
            quoted_length(trimmed)?
        };
        let rest = &trimmed[len..];
        let has_comment = comment_suffix(rest)?;
        let begin = entry.after_colon + start;
        let end = begin + len;
        Some(Self {
            raw_line_value: tail,
            value: begin..end,
            keep_comment_from: has_comment.then_some(end),
            plain,
        })
    }

    fn empty(entry: &Entry, spaces: Option<usize>, raw_line_value: &'a str) -> Self {
        let point = entry.after_colon + spaces.unwrap_or(0);
        Self {
            raw_line_value,
            value: point..point,
            keep_comment_from: None,
            plain: true,
        }
    }

    fn splice(self, content: &mut String, entry: &Entry, quoted: Option<String>) {
        if let Some(mut new) = quoted {
            if self.value.start == entry.after_colon {
                new.insert(0, ' ');
            }
            content.replace_range(self.value, &new);
        } else {
            let end = self.keep_comment_from.unwrap_or(entry.line.end);
            content.replace_range(entry.line.start..end, "");
        }
    }
}

fn comment_suffix(rest: &str) -> Option<bool> {
    let suffix = rest.trim_start_matches([' ', '\t']);
    if suffix.is_empty() {
        return Some(false);
    }
    (suffix.starts_with('#') && suffix.len() < rest.len()).then_some(true)
}

fn plain_length(text: &str) -> usize {
    let comment = text
        .as_bytes()
        .windows(2)
        .position(|w| matches!(w[0], b' ' | b'\t') && w[1] == b'#');
    text[..comment.unwrap_or(text.len())]
        .trim_end_matches([' ', '\t'])
        .len()
}

fn quoted_length(text: &str) -> Option<usize> {
    let mut chars = text.char_indices();
    let (_, quote) = chars.next()?;
    let mut chars = chars.peekable();
    while let Some((offset, ch)) = chars.next() {
        if quote == '"' && ch == '\\' {
            chars.next()?;
            continue;
        }
        if ch != quote {
            continue;
        }
        if quote == '\'' && chars.next_if(|(_, next)| *next == '\'').is_some() {
            continue;
        }
        return Some(offset + 1);
    }
    None
}
