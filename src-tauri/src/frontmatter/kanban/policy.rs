//! Native counterpart of propertyTypes.ts and ScalarValueCell's text fallback.
//! Override keys use the physical field spelling. YAML and relationship checks precede policy.
use super::{inspector, DisplayMode};
use crate::frontmatter::keys::{canonical_known_frontmatter_key, FrontmatterKey};
use chrono::NaiveDate;
use inspector::space as inspector_space;
use regex::Regex;
use std::sync::OnceLock;

const DATE_WORDS: &[&str] = &["date", "deadline", "due", "start", "end", "scheduled"];
const TAG_WORDS: &[&str] = &["tags", "keywords", "categories", "labels"];
const COLOR_KEYS: &[&str] = &[
    "background",
    "border",
    "color",
    "fill",
    "foreground",
    "muted",
    "primary",
    "secondary",
    "stroke",
    "tint",
];

fn pattern(slot: &'static OnceLock<Regex>, expression: &str) -> &'static Regex {
    slot.get_or_init(|| Regex::new(expression).expect("valid built-in pattern"))
}

fn valid_date(year: &str, month: &str, day: &str) -> bool {
    let year = year.parse::<i32>().unwrap_or(0) + if year.len() == 2 { 2000 } else { 0 };
    year >= 100
        && NaiveDate::from_ymd_opt(year, month.parse().unwrap_or(0), day.parse().unwrap_or(0))
            .is_some()
}

fn bounded(text: &str, max: u32) -> bool {
    text.bytes().all(|b| b.is_ascii_digit()) && text.parse::<u32>().is_ok_and(|n| n <= max)
}

fn valid_alpha(value: &str) -> bool {
    if value.is_empty() || value.parse::<f64>().is_ok_and(|n| (0.0..=1.0).contains(&n)) {
        return true;
    }
    // cssFunctionalColor uses Number(value). The only non-decimal integers
    // within its alpha range are zero and one, including leading zeroes.
    static INTEGER_ALPHA: OnceLock<Regex> = OnceLock::new();
    pattern(&INTEGER_ALPHA, r"(?i)^0[box]0*[01]$").is_match(value)
}

fn functional_color(text: &str) -> bool {
    let Some((name, args)) = text.strip_suffix(')').and_then(|s| s.split_once('(')) else {
        return false;
    };
    let args: Vec<_> = args
        .split(',')
        .map(|component| component.trim_matches(inspector_space))
        .collect();
    if !(3..=4).contains(&args.len()) {
        return false;
    }
    if args.get(3).is_some_and(|alpha| !valid_alpha(alpha)) {
        return false;
    }
    match name {
        "rgb" | "rgba" => args[..3].iter().all(|c| bounded(c, 255)),
        "hsl" | "hsla" => {
            bounded(args[0], 360)
                && args[1..3]
                    .iter()
                    .all(|c| c.strip_suffix('%').is_some_and(|n| bounded(n, 100)))
        }
        _ => false,
    }
}

const NAMED_COLORS: &str = "aliceblue antiquewhite aqua aquamarine azure beige bisque black
blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse
chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan
darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta
darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink
deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen
fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow
grey honeydew hotpink indianred indigo ivory khaki lavender
lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon
lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue
lightyellow lime limegreen linen magenta maroon mediumaquamarine
mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
mistyrose moccasin navajowhite navy oldlace olive olivedrab orange
orangered orchid palegoldenrod palegreen paleturquoise palevioletred
papayawhip peachpuff peru pink plum powderblue purple rebeccapurple
red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell
sienna silver skyblue slateblue slategray slategrey snow springgreen
steelblue tan teal thistle tomato turquoise violet wheat white
whitesmoke yellow yellowgreen";

impl FrontmatterKey<'_> {
    pub(super) fn inspector_identity(self) -> String {
        let lower = self.as_str().to_lowercase();
        let normalized = lower
            .split(inspector_space)
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("_");
        canonical_known_frontmatter_key(FrontmatterKey::new(&normalized))
            .map(str::to_owned)
            .unwrap_or(normalized)
    }

    pub(super) fn kanban_allowed(self) -> bool {
        let key = self.as_str();
        if matches!(key, "status" | "Status") {
            return true;
        }
        let mut bytes = key.bytes();
        bytes.next().is_some_and(|b| b.is_ascii_alphabetic())
            && bytes.all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
            && !self.is_reserved()
            && !self.protected_name()
    }
    fn protected_name(self) -> bool {
        let key = self.as_str();
        let normalized = key.to_ascii_lowercase().replace('-', "_");
        if normalized.starts_with("has_") {
            return true;
        }
        matches!(
            normalized.replace('_', "").as_str(),
            "null"
                | "true"
                | "false"
                | "yes"
                | "no"
                | "on"
                | "off"
                | "has"
                | "belongsto"
                | "relatedto"
                | "relationships"
                | "referencedby"
                | "workspace"
                | "workspaceid"
                | "vaultpath"
                | "archivedat"
                | "isa"
                | "body"
                | "filename"
                | "favorite"
                | "path"
                | "snippet"
                | "createdat"
                | "modifiedat"
                | "filesize"
                | "properties"
                | "wordcount"
                | "outgoinglinks"
                | "hash1"
                | "filekind"
                | "organized"
                | "display"
                | "notewidth"
                | "sidebarlabel"
                | "favoriteindex"
                | "listpropertiesdisplay"
                | "pinnedproperties"
        )
    }
    fn semantic_date_key(self) -> bool {
        let key = self.as_str();
        static CAMEL: OnceLock<Regex> = OnceLock::new();
        let words = pattern(&CAMEL, r"([a-z0-9])([A-Z])")
            .replace_all(key, "$1 $2")
            .to_ascii_lowercase();
        words
            .split(|ch: char| !ch.is_ascii_alphanumeric())
            .any(|w| DATE_WORDS.contains(&w))
    }
    fn color_key(self) -> bool {
        let key = self.as_str().to_ascii_lowercase();
        let key = key.as_str();
        COLOR_KEYS.contains(&key)
            || key.ends_with("-color")
            || key.ends_with("_color")
            || key.starts_with("accent")
            || key.contains("colour")
    }
    pub(super) fn compatible(self, value: Option<ScalarText>, mode: Option<DisplayMode>) -> bool {
        match mode {
            Some(DisplayMode::Status) => true,
            Some(DisplayMode::Text) => value.map_or(true, ScalarText::text_fallback),
            Some(_) => false,
            None => self.auto_compatible(value),
        }
    }
    fn auto_compatible(self, value: Option<ScalarText>) -> bool {
        let key = self.as_str();
        let lower = key.to_ascii_lowercase();
        if value.is_some() && TAG_WORDS.iter().any(|tag| lower.contains(tag)) {
            return false;
        }
        let Some(text) = value.filter(|s| !s.blank()) else {
            return !self.semantic_date_key();
        };
        if lower.contains("status") {
            return true;
        }
        text.text_fallback() && !text.calendar_date() && !(self.color_key() && text.css_color())
    }
}

#[derive(Clone, Copy)]
pub(super) struct ScalarText<'a>(pub &'a str);

impl ScalarText<'_> {
    pub(super) fn blank(self) -> bool {
        self.0.chars().all(inspector_space)
    }

    pub(super) fn for_yaml_style(self, plain: bool) -> Self {
        if plain {
            Self(self.0.trim_matches(inspector_space))
        } else {
            self
        }
    }

    fn plain_typed(self) -> bool {
        static NUMBER: OnceLock<Regex> = OnceLock::new();
        let number = pattern(&NUMBER, r"^-?[0-9]+(?:\.[0-9]+)?$");
        static TIMESTAMP: OnceLock<Regex> = OnceLock::new();
        let timestamp = pattern(
            &TIMESTAMP,
            r"^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}(?:$|[Tt \t]+[0-9]{1,2}:)",
        );
        timestamp.is_match(self.0) || number.is_match(self.0)
    }

    pub(super) fn physical(self, plain: bool) -> bool {
        let value = self.0;
        !value
            .chars()
            .any(|c| c.is_control() && c != '\t' || matches!(c, '\u{85}' | '\u{2028}' | '\u{2029}'))
            && !(plain && self.plain_typed())
            && !crate::vault::contains_wikilink(value)
            && !matches!(
                value.to_ascii_lowercase().as_str(),
                "true" | "false" | "yes" | "no"
            )
    }
    fn calendar_date(self) -> bool {
        let value = self.0;
        static DASH: OnceLock<Regex> = OnceLock::new();
        static SLASH: OnceLock<Regex> = OnceLock::new();
        let dash = pattern(
            &DASH,
            r"^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:T[0-9]{2}:[0-9]{2}(?::[0-9]{2})?)?$",
        );
        let slash = pattern(&SLASH, r"^([0-9]+)/([0-9]+)/([0-9]{2}|[0-9]{4})$");
        if let Some(c) = dash.captures(value) {
            return valid_date(&c[1], &c[2], &c[3]);
        }
        slash
            .captures(value)
            .is_some_and(|c| valid_date(&c[3], &c[1], &c[2]))
    }
    fn url(self) -> bool {
        let value = self.0;
        let text = value.trim_matches(inspector_space);
        if text.is_empty() || text.chars().any(inspector_space) {
            return false;
        }
        if tauri::Url::parse(text).is_ok_and(|u| matches!(u.scheme(), "http" | "https")) {
            return true;
        }
        text.contains('.')
            && tauri::Url::parse(&format!("https://{text}")).is_ok_and(|u| {
                u.host_str()
                    .and_then(|h| h.rsplit_once('.'))
                    .is_some_and(|(base, tld)| !base.is_empty() && tld.len() >= 2)
            })
    }
    fn hex(self) -> bool {
        let value = self.0.trim_matches(inspector_space);
        value.strip_prefix('#').is_some_and(|digits| {
            matches!(digits.len(), 3 | 6 | 8) && digits.bytes().all(|d| d.is_ascii_hexdigit())
        })
    }
    fn css_color(self) -> bool {
        let value = self.0;
        let lower = value.trim_matches(inspector_space).to_lowercase();
        self.hex()
            || NAMED_COLORS
                .split_ascii_whitespace()
                .any(|name| name == lower)
            || functional_color(&lower)
    }
    fn text_fallback(self) -> bool {
        !self.url() && !(self.0.starts_with('#') && self.hex())
    }
}
