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
    let mut expected = read_yaml(&file);

    patch_observed(&observed, "presentation", json!({"type": "list"})).unwrap();
    expected["presentation"]["type"] = "list".into();
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(&observed, "edit", json!({"name": "Renamed"})).unwrap();
    expected["name"] = "Renamed".into();
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(
        &observed,
        "edit",
        json!({
            "sort": null,
            "order": 1,
            "filters": {"all": [{"any": [{"field": "status", "op": "equals", "value": "Done"}]}]},
        }),
    )
    .unwrap();
    expected.as_mapping_mut().unwrap().remove("sort");
    expected["order"] = 1.into();
    expected["filters"]["all"][0]["any"][0]["value"] = "Done".into();
    assert_eq!(read_yaml(&file), expected);

    let observed = scan_views(dir.path()).remove(0);
    patch_observed(
        &observed,
        "presentation",
        json!({"columnOrder": [null, "Done", "Todo"]}),
    )
    .unwrap();
    expected["presentation"]["kanban"]["columnOrder"] =
        serde_yaml::from_str("[null, Done, Todo]").unwrap();
    assert_eq!(read_yaml(&file), expected);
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
        ("presentation", json!({"type": "list"})),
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
        if !presentation.is_empty() {
            assert_eq!(
                patch_observed(&observed, "presentation", json!({"property": "Status"})),
                Err("unsupported_layout".into())
            );
            assert_eq!(fs::read_to_string(&file).unwrap(), yaml);
        }
    }
}

#[test]
fn ambiguous_decorated_filter_edits_leave_original_bytes_intact() {
    for (original, updated) in [
        (["Done", "Done"], vec!["Done"]),
        (["Todo", "Doing"], vec!["Doing", "Done"]),
    ] {
        let dir = tempfile::tempdir().unwrap();
        let source = format!(
            "name: Duplicate field\nfilters:\n  all:\n    - {{field: status, op: equals, value: {}, extra: first}}\n    - {{field: status, op: equals, value: {}, extra: second}}\n",
            original[0], original[1]
        );
        let file = view_file(dir.path(), &source);
        let observed = scan_views(dir.path()).remove(0);
        let conditions: Vec<_> = updated
            .into_iter()
            .map(|value| json!({"field": "status", "op": "equals", "value": value}))
            .collect();
        assert_eq!(
            patch_observed(&observed, "edit", json!({"filters": {"all": conditions}})),
            Err("ambiguous_filters".into())
        );
        assert_eq!(fs::read_to_string(&file).unwrap(), source);
    }
}
