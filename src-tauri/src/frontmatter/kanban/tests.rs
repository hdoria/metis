use super::*;
use serde_json::{json, Value};

fn inspect(note: &str, key: &str, overrides: Value) -> Value {
    let modes = serde_json::from_value(overrides).unwrap();
    serde_json::to_value(inspect_content(note, key, &modes)).unwrap()
}

fn moved(note: &str, key: &str, destination: Value) -> Result<String, String> {
    let observed = inspect(note, key, json!({}));
    let intent = serde_json::from_value(json!({
        "property": key, "expectedSource": observed["source"], "expectedDisplayModeOverride": null,
        "displayModeOverrides": {}, "destination": destination
    }))
    .unwrap();
    edit_content(note, &intent)
}

#[test]
fn splices_only_target_bytes_even_after_unicode_and_crlf() {
    let note = "\u{feff}---\r\n# ação 🚀\r\nproject:\r\n  Status: keep\r\n'Status': 'a # b'  # preserve\r\n---\r\n---\nbody";
    let dest = "  são \"q\" \\ ";
    let expected = "\u{feff}---\r\n# ação 🚀\r\nproject:\r\n  Status: keep\r\n'Status': \"  são \\\"q\\\" \\\\ \"  # preserve\r\n---\r\n---\nbody";
    assert_eq!(moved(note, "status", json!(dest)).unwrap(), expected);
    let removed = "\u{feff}---\r\n# ação 🚀\r\nproject:\r\n  Status: keep\r\n  # preserve\r\n---\r\n---\nbody";
    assert_eq!(moved(expected, "status", Value::Null).unwrap(), removed);
}

#[test]
fn inserts_missing_property_without_changing_original_markdown() {
    for (input, expected) in [
        (
            "\u{feff}# olá\r\n---\r\n",
            "\u{feff}---\r\n\"stage\": \"Ready\"\r\n---\r\n# olá\r\n---\r\n",
        ),
        (
            "---\n# keep\n---\nend",
            "---\n# keep\n\"stage\": \"Ready\"\n---\nend",
        ),
        ("---\nstage:\n---", "---\nstage: \"Ready\"\n---"),
        (
            "---\nstage: # keep\n---",
            "---\nstage: \"Ready\" # keep\n---",
        ),
    ] {
        assert_eq!(moved(input, "stage", json!("Ready")).unwrap(), expected);
    }
}

#[test]
fn exact_source_and_shared_empty_column() {
    for (field, source) in [
        ("", json!({"kind":"missing"})),
        ("stage: ~\n", json!({"kind":"null"})),
        ("stage: '   '\n", json!({"kind":"blank","value":"   "})),
        (
            "stage: ' draft '\n",
            json!({"kind":"text","value":" draft "}),
        ),
    ] {
        let note = format!("---\n{field}---\n");
        let observed = inspect(&note, "stage", json!({}));
        assert_eq!(observed["source"], source);
        assert_eq!(observed["eligible"], true);
        let dest = source
            .get("value")
            .filter(|_| source["kind"] == "text")
            .cloned()
            .unwrap_or(Value::Null);
        assert_eq!(moved(&note, "stage", dest).unwrap(), note);
    }
}

#[test]
fn unsafe_yaml_and_key_collisions_are_read_only_even_with_policy() {
    for yaml in [
        "stage: [only]",
        "stage: 1",
        "stage: true",
        "stage: 2025-01-02",
        "stage: 2025-01-02T03:04:05Z",
        "stage: 'see [[X]] now'",
        "stage: &lane x",
        "lane: &x a\nstage: *x",
        "stage: !!str 3",
        "stage: |\n  line",
        "stage: one\n  two",
        "stage: 'one\n  two'",
        "stage: {a: b}",
        "stage: [",
        "stage: a\nstage: b",
        "Stage: b\nstage: a",
        "{stage: a}",
        "parent: &x {a: b}\n<<: *x",
        "  stage: a",
        "[x]",
    ] {
        let note = format!("---\n{yaml}\n---\n");
        assert_eq!(
            inspect(&note, "stage", json!({"stage":"text"}))["eligible"],
            false,
            "{yaml}"
        );
        assert!(moved(&note, "stage", json!("moved")).is_err(), "{yaml}");
    }
    for key in [
        "title",
        "Is A",
        "_width",
        "Workspace",
        "related-to",
        "has_foo",
        "isA",
        "body",
        "path",
        "fileSize",
        "null",
        "true",
        "YES",
        "1st",
        "a.b",
    ] {
        assert_eq!(inspect("# x", key, json!({}))["eligible"], false, "{key}");
    }
}

#[test]
fn original_key_controls_policy_and_candidates() {
    let note = "---\nStatus: Open\nowner: 'Sílvia'\nflags: [one]\n---";
    let observed = inspect(note, "status", json!({"status":"number","Status":"status"}));
    assert_eq!(observed["sourceKey"], "Status");
    assert_eq!(observed["displayModeOverride"], "status");
    assert_eq!(observed["eligible"], true);
    assert_eq!(observed["candidateTextKeys"], json!(["Status", "owner"]));
    assert_eq!(
        inspect(note, "status", json!({"Status":"date"}))["source"]["kind"],
        "incompatible"
    );
}

#[test]
fn renderer_scalar_parity_fixtures() {
    for (key, value, policy, eligible) in [
        ("stage", "3/8/26", json!({}), false),
        ("stage", "2/30/26", json!({}), true),
        (
            "stage",
            "HTTPS://example.org",
            json!({"stage":"text"}),
            false,
        ),
        ("stage", "example.org/a", json!({}), false),
        ("stage", "#0f9", json!({"stage":"text"}), false),
        ("stage", "Yes", json!({"stage":"text"}), false),
        ("accentTint", "red", json!({}), false),
        ("labelsForTeam", "draft", json!({}), false),
        ("startDate", "", json!({}), false),
        ("candidate", "", json!({}), true),
        ("stage", "ok", json!({"stage":"number"}), false),
        ("stage", "3/8/26", json!({"stage":"text"}), true),
    ] {
        let note = format!("---\n{key}: '{value}'\n---");
        assert_eq!(
            inspect(&note, key, policy)["eligible"],
            eligible,
            "{key}: {value}"
        );
    }
}

#[test]
fn ambiguous_document_start_does_not_gain_a_second_header() {
    for opening in ["---    # YAML document", "---\t# YAML document", "---\r"] {
        let note = format!("{opening}\nstage: Old\n---\nbody");
        // An actual CRLF delimiter is a supported, unambiguous opening.
        if opening.ends_with('\r') {
            assert_eq!(inspect(&note, "stage", json!({}))["eligible"], true);
        } else {
            assert!(moved(&note, "stage", json!("new")).is_err(), "{opening:?}");
        }
    }
}

#[test]
fn rejects_unsafe_destinations_and_preserves_hashes_inside_scalars() {
    let note = "---\nstage: 'it''s # valid' # inline\n---\n";
    for dest in [
        " ",
        "one\ntwo",
        "see [[link]]",
        "https://example.com",
        "#123456",
    ] {
        assert!(moved(note, "stage", json!(dest)).is_err(), "{dest}");
    }
    assert_eq!(
        moved(note, "stage", json!("a#b")).unwrap(),
        "---\nstage: \"a#b\" # inline\n---\n"
    );
    assert_eq!(
        moved("---\nstage: a#b  # hi\n---\n", "stage", json!("x")).unwrap(),
        "---\nstage: \"x\"  # hi\n---\n"
    );
}

#[test]
fn non_text_spans_never_overwrite_nested_keys_or_type_templates() {
    let note = "---\nnested:\n  stage: inner\ntemplate: |\n  stage: inside template\n---\n";
    assert_eq!(moved(note,"stage",json!("real")).unwrap(),
        "---\nnested:\n  stage: inner\ntemplate: |\n  stage: inside template\n\"stage\": \"real\"\n---\n");
}
