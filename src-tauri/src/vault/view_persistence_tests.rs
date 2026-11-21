use super::*;
use crate::commands::{delete_view_cmd, save_view_cmd};
use crate::vault::guarded_write::file_revision;
use serde_json::json;
use serde_yaml::Value;
use std::path::{Path, PathBuf};

const PORTABLE_KANBAN_VIEW: &str =
    include_str!("../../../tests/fixtures/saved-views/kanban-extras.yml");

fn view_file(root: &Path, content: &str) -> PathBuf {
    let views_dir = root.join("views");
    fs::create_dir_all(&views_dir).unwrap();
    let file = views_dir.join("project.yml");
    fs::write(&file, content).unwrap();
    file
}

fn command_path(path: &Path) -> String {
    path.to_str().unwrap().into()
}

fn patch_observed(view: &ViewFile, kind: &str, patch: serde_json::Value) -> Result<(), String> {
    let mutation = serde_json::from_value(json!({
        "kind": kind,
        "expectedRevision": view.revision,
        "patch": patch,
    }))
    .unwrap();
    save_view_cmd(
        view.source_vault_path.clone(),
        view.filename.clone(),
        mutation,
    )
    .map(|receipt| {
        let bytes = fs::read(
            Path::new(&view.source_vault_path)
                .join("views")
                .join(&view.filename),
        )
        .unwrap();
        assert_eq!(receipt.content.as_bytes(), bytes);
        assert_eq!(receipt.revision, file_revision(&bytes));
    })
}

fn read_yaml(path: &Path) -> Value {
    serde_yaml::from_slice(&fs::read(path).unwrap()).unwrap()
}

#[test]
fn editing_a_saved_view_preserves_unedited_yaml_nodes() {
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), PORTABLE_KANBAN_VIEW);
    let observed = scan_views(dir.path()).remove(0);
    assert_eq!(
        observed.revision,
        file_revision(PORTABLE_KANBAN_VIEW.as_bytes())
    );
    assert_eq!(fs::read_to_string(&file).unwrap(), PORTABLE_KANBAN_VIEW);
    let assert_numbers = || {
        let content = fs::read_to_string(&file).unwrap();
        for line in [
            "decimal: 1.234567890123456789",
            "exponent: 1.000000000000000009e-17",
            "control: 0.125",
        ] {
            assert!(content.lines().any(|s| s.trim() == line), "Missing {line}");
        }
    };
    let mut expected = read_yaml(&file);

    expected["presentation"]["type"] = "list".into();
    let layout = serde_json::to_value(&expected["presentation"]).unwrap();
    patch_observed(&observed, "edit", json!({ "presentation": layout })).unwrap();
    assert_numbers();
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(&observed, "edit", json!({"name": "Renamed"})).unwrap();
    assert_numbers();
    expected["name"] = "Renamed".into();
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(
        &observed,
        "edit",
        json!({
            "sort": null,
            "order": 1,
            "filters": {"children": [{"kind": "existing", "index": 0, "edit": {
                "kind": "group", "patch": {"mode": "all", "children": [
                    {"kind": "existing", "index": 0, "edit": {
                        "kind": "condition", "patch": {"value": "Done"}
                    }},
                    {"kind": "new", "node": {"field": "title", "op": "contains", "value": "Project"}}
                ]}
            }}]},
        }),
    )
    .unwrap();
    expected.as_mapping_mut().unwrap().remove("sort");
    expected["order"] = 1.into();
    let group = expected["filters"]["all"][0].as_mapping_mut().unwrap();
    let mut children = group.remove("any").unwrap();
    children[0]["value"] = "Done".into();
    children
        .as_sequence_mut()
        .unwrap()
        .push(serde_yaml::from_str("{field: title, op: contains, value: Project}").unwrap());
    group.insert("all".into(), children);
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    expected["presentation"]["groupBy"] = "Status".into();
    expected["presentation"]["columnOrder"] = serde_yaml::from_str("[Done, Todo]").unwrap();
    let layout = serde_json::to_value(&expected["presentation"]).unwrap();
    patch_observed(&observed, "edit", json!({ "presentation": layout })).unwrap();
    assert_eq!(read_yaml(&file), expected);
}

#[test]
fn tagged_opaque_text_stays_text_on_unrelated_edit() {
    let decimal = "1.234567890123456789";
    for field in [
        format!("future: !!str {decimal}"),
        format!("future: !!str &amount {decimal}\nalias: *amount"),
        format!("future: &amount !!str {decimal}\nalias: *amount"),
        format!("future: !<tag:yaml.org,2002:str> {decimal}"),
        format!("future: '{decimal}'"),
    ] {
        let dir = tempfile::tempdir().unwrap();
        let source = format!("name: Example\nfilters: {{all: []}}\n{field}\n");
        let file = view_file(dir.path(), &source);
        let mut expected = read_yaml(&file);
        assert_eq!(expected["future"].as_str(), Some(decimal));
        expected["name"] = "Changed".into();
        let observed = scan_views(dir.path()).remove(0);
        patch_observed(&observed, "edit", json!({"name": "Changed"})).unwrap();
        assert_eq!(read_yaml(&file), expected);
    }
}

#[test]
fn opaque_aliases_and_local_tags_retain_distinct_decimal_tokens() {
    let dir = tempfile::tempdir().unwrap();
    let source = "name: Example\nfilters: {all: []}\nvalues: [&v 1.234567890123456789, *v, 1.234567890123456788]\ntagged: !metis 1.234567890123456789\n";
    let file = view_file(dir.path(), source);
    let mut expected = read_yaml(&file);
    expected["name"] = "Changed".into();
    let observed = scan_views(dir.path()).remove(0);
    patch_observed(&observed, "edit", json!({"name": "Changed"})).unwrap();
    assert_eq!(read_yaml(&file), expected);
    let content = fs::read_to_string(file).unwrap();
    assert_eq!(content.matches("1.234567890123456789").count(), 3);
    assert_eq!(content.matches("1.234567890123456788").count(), 1);
}

#[test]
fn unsupported_tagged_numeric_edit_preserves_original_bytes() {
    let dir = tempfile::tempdir().unwrap();
    let source = "name: Tagged\nfilters: { all: [] }\nfuture: !!float '1.234567890123456789'\n";
    let file = view_file(dir.path(), source);
    let observed = scan_views(dir.path()).remove(0);
    assert_eq!(
        patch_observed(&observed, "edit", json!({"name": "New"})),
        Err("invalid_view".into())
    );
    assert_eq!(fs::read(file).unwrap(), source.as_bytes());
}

#[test]
fn desktop_reopens_exact_mobile_edited_view_bytes() {
    // Expo's YAML writer emits LF even when Git checks fixtures out with CRLF.
    let published = include_str!("../../../tests/fixtures/saved-views/kanban-mobile-edit.yml")
        .replace("\r\n", "\n");
    let vault = tempfile::tempdir().unwrap();
    let file = view_file(vault.path(), &published);
    let observed = scan_views(vault.path()).remove(0);
    let definition = serde_json::to_value(observed.definition).unwrap();
    assert_eq!(observed.revision, file_revision(published.as_bytes()));
    assert_eq!(definition["name"], "First edit");
    assert_eq!(definition["order"], 1);
    assert_eq!(
        definition["presentation"],
        json!({
            "type": "kanban", "futureLayout": "compact",
            "kanban": {"property": "Status", "columnOrder": ["Todo", "Doing", "Done", null],
                       "futureColumns": {"hideEmpty": true}}
        })
    );
    let mut expected: Value = serde_yaml::from_str(PORTABLE_KANBAN_VIEW).unwrap();
    expected["name"] = "First edit".into();
    expected["order"] = 1.into();
    assert_eq!(read_yaml(&file), expected);
    assert_eq!(fs::read(file).unwrap(), published.as_bytes());
}

#[test]
fn existing_view_edits_and_delete_cannot_use_a_stale_revision() {
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), PORTABLE_KANBAN_VIEW);
    let observed = scan_views(dir.path()).remove(0);
    let external = PORTABLE_KANBAN_VIEW.replace("flag: true", "flag: false");
    fs::write(&file, &external).unwrap();
    for (kind, patch) in [
        ("edit", json!({"name": "Old dialog", "order": 4})),
        ("edit", json!({"presentation": {"type": "list"}})),
    ] {
        assert_eq!(patch_observed(&observed, kind, patch), Err("stale".into()));
    }
    assert_eq!(
        delete_view_cmd(
            observed.source_vault_path.clone(),
            observed.filename.clone(),
            observed.revision.clone()
        ),
        Err("stale".into())
    );
    assert_eq!(fs::read_to_string(&file).unwrap(), external);

    fs::remove_file(&file).unwrap();
    assert_eq!(
        patch_observed(&observed, "edit", json!({"name": "Old dialog"})),
        Err("missing".into())
    );
    assert!(!file.exists());
}

#[test]
fn mirrored_view_bytes_keep_distinct_owning_vaults() {
    let original = tempfile::tempdir().unwrap();
    let other = tempfile::tempdir().unwrap();
    let original_file = view_file(original.path(), PORTABLE_KANBAN_VIEW);
    let other_file = view_file(other.path(), PORTABLE_KANBAN_VIEW);
    let observed = scan_views(original.path()).remove(0);
    let homonym = scan_views(other.path()).remove(0);
    assert_eq!(observed.revision, homonym.revision);
    assert_ne!(observed.source_vault_path, homonym.source_vault_path);

    patch_observed(&observed, "edit", json!({"name": "Renamed"})).unwrap();
    assert_eq!(read_yaml(&original_file)["name"].as_str(), Some("Renamed"));
    assert_eq!(
        fs::read_to_string(&other_file).unwrap(),
        PORTABLE_KANBAN_VIEW
    );
}

#[test]
fn creating_a_view_never_replaces_an_existing_filename() {
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), PORTABLE_KANBAN_VIEW);
    let result = save_view_cmd(
        command_path(dir.path()),
        "project.yml".into(),
        ViewMutation::Create {
            definition: serde_yaml::from_str(PORTABLE_KANBAN_VIEW).unwrap(),
        },
    );
    assert_eq!(result, Err("exists".into()));
    assert_eq!(fs::read_to_string(&file).unwrap(), PORTABLE_KANBAN_VIEW);
}

#[test]
fn reading_legacy_and_future_views_keeps_their_bytes_and_layout_shape() {
    for presentation in [
        "",
        "presentation: future-scalar\n",
        "presentation: {type: future, kanban: future-scalar}\n",
    ] {
        let dir = tempfile::tempdir().unwrap();
        let yaml =
            format!("# Keep this comment\nname: Future\nfilters: {{all: []}}\n{presentation}");
        let file = view_file(dir.path(), &yaml);
        let observed = scan_views(dir.path()).remove(0);
        let expected: Value = serde_yaml::from_str(&yaml).unwrap();
        let envelope = serde_json::to_value(&observed).unwrap();
        assert_eq!(
            envelope["definition"].get("presentation"),
            expected
                .get("presentation")
                .map(|p| serde_json::to_value(p).unwrap())
                .as_ref()
        );
        assert_eq!(fs::read_to_string(&file).unwrap(), yaml);
        if presentation.starts_with("presentation: future-scalar") {
            assert_eq!(
                patch_observed(&observed, "edit", json!({"presentation": {"groupBy": "Status"}})),
                Err("unsupported_layout".into())
            );
            assert_eq!(fs::read_to_string(&file).unwrap(), yaml);
        }
    }
}

#[test]
fn ambiguous_and_invalid_filter_origins_leave_original_bytes_intact() {
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), PORTABLE_KANBAN_VIEW);
    let observed = scan_views(dir.path()).remove(0);
    let keep = |index| json!({"kind": "existing", "index": index});
    for (filters, error) in [
        (json!({"children": [keep(0), keep(0)]}), "ambiguous_filters"),
        (json!({"children": [keep(7)]}), "invalid_filter_edit"),
        (json!({"all": []}), "invalid_filter_edit"),
    ] {
        assert_eq!(
            patch_observed(&observed, "edit", json!({"filters": filters})),
            Err(error.into())
        );
        assert_eq!(fs::read_to_string(&file).unwrap(), PORTABLE_KANBAN_VIEW);
    }
}

#[test]
fn serialized_dialog_edit_keeps_filter_row_metadata_and_unedited_integer() {
    // The wire fixture pins the LF bytes, including on autocrlf checkouts.
    let yaml = include_str!("../../../tests/fixtures/saved-views/filter-origin-edit.yml")
        .replace("\r\n", "\n");
    let wire = include_str!("../../../tests/fixtures/saved-views/filter-origin-edit.json");
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), &yaml);
    let observed = scan_views(dir.path()).remove(0);
    save_view_cmd(
        observed.source_vault_path,
        observed.filename,
        serde_json::from_str(wire).unwrap(),
    )
    .unwrap();

    let mut expected: Value = serde_yaml::from_str(&yaml).unwrap();
    expected["filters"]["all"][1]["value"] = "Done".into();
    expected["filters"]["all"][2]["value"] = "Todo".into();
    assert_eq!(read_yaml(&file), expected);
}

#[test]
fn presentation_edits_replace_the_layout_the_client_sends() {
    let dir = tempfile::tempdir().unwrap();
    let yaml = "name: Board\nfilters: {all: []}\npresentation: {type: list, future: kept, kanbanConfig: {groupBy: status}}\n";
    let file = view_file(dir.path(), yaml);
    let observed = scan_views(dir.path()).remove(0);
    patch_observed(
        &observed,
        "edit",
        json!({"presentation": {"type": "kanban", "groupBy": "status", "future": "kept"}}),
    )
    .unwrap();
    let written = read_yaml(&file);
    assert_eq!(written["presentation"]["type"], Value::from("kanban"));
    assert_eq!(written["presentation"]["future"], Value::from("kept"));
    assert!(written["presentation"].get("kanbanConfig").is_none());

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(&observed, "edit", json!({"presentation": {"type": "list", "groupBy": null}})).unwrap();
    let written = read_yaml(&file);
    assert!(written["presentation"].get("groupBy").is_none());
    assert!(written["presentation"].get("future").is_none());

    let observed = scan_views(dir.path()).remove(0);
    assert_eq!(
        patch_observed(&observed, "edit", json!({"presentation": "kanban"})),
        Err("invalid_view".into())
    );
}

#[test]
fn presentation_edits_treat_a_null_layout_as_absent() {
    let dir = tempfile::tempdir().unwrap();
    let file = view_file(dir.path(), "name: Board\nfilters: {all: []}\npresentation:\n");
    let observed = scan_views(dir.path()).remove(0);
    patch_observed(&observed, "edit", json!({"presentation": {"type": "kanban"}})).unwrap();
    assert_eq!(read_yaml(&file)["presentation"]["type"], Value::from("kanban"));
}
