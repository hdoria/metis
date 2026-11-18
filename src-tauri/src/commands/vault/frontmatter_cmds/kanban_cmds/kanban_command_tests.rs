use super::*;
use serde_json::{json, Value};
use tauri::ipc::InvokeBody;

fn inspect(request: Value) -> Result<Value, String> {
    let args = decode_kanban_request(&InvokeBody::Json(request))?;
    Ok(serde_json::to_value(inspect_cards(args)?).unwrap())
}

fn publish(request: Value) -> Result<Value, String> {
    let args = decode_kanban_request(&InvokeBody::Json(request))?;
    Ok(serde_json::to_value(move_card(args)?).unwrap())
}

fn batch(root: &str, mode: &str) -> Value {
    json!({"vaultPath":root,"paths":["a.md","missing.md","ro.md"],"property":"status","displayModeOverrides":{"Status":mode}})
}

#[test]
fn kanban_wire_batch_and_move_match_owner_and_observed_policy() {
    let vault = tempfile::tempdir().unwrap();
    let owner = format!("{}/.", vault.path().display());
    let note = vault.path().join("a.md");
    let readonly = vault.path().join("ro.md");
    let original = "---\nStatus: Open\n---\n# Body";
    std::fs::write(&note, original).unwrap();
    std::fs::write(&readonly, original).unwrap();
    let mut perms = readonly.metadata().unwrap().permissions();
    perms.set_readonly(true);
    std::fs::set_permissions(&readonly, perms).unwrap();
    let result = inspect(batch(&owner, "status")).unwrap();
    assert_eq!(result[0]["vaultPath"], owner);
    assert_eq!(result[0]["path"], "a.md");
    assert_eq!(result[0]["eligible"], true);
    assert_eq!(result[1]["reason"], "missing");
    assert_eq!(result[1]["revision"], Value::Null);
    assert_eq!(result[2]["reason"], "read_only");
    assert_eq!(result[2]["source"], json!({"kind":"text","value":"Open"}));
    let other = tempfile::tempdir().unwrap();
    std::fs::write(other.path().join("a.md"), original).unwrap();
    assert_eq!(
        inspect(batch(other.path().to_str().unwrap(), "number")).unwrap()[0]["eligible"],
        false
    );
    let mut intent = json!({"vaultPath":owner,"path":"a.md","property":"status","expectedRevision":result[0]["revision"],"expectedSource":result[0]["source"],"expectedDisplayModeOverride":"status","displayModeOverrides":{"Status":"text"},"destination":"Closed"});
    assert_eq!(publish(intent.clone()), Err("stale".into()));
    intent["displayModeOverrides"]["Status"] = json!("status");
    let mut noop = intent.clone();
    noop["destination"] = json!("Open");
    let handle = same_file::Handle::from_path(&note).unwrap();
    assert_eq!(publish(noop).unwrap()["outcome"], "unchanged");
    assert_eq!(same_file::Handle::from_path(&note).unwrap(), handle);
    let mut wrong = intent.clone();
    wrong["expectedSource"] = json!({"kind":"null"});
    assert_eq!(publish(wrong), Err("stale".into()));
    std::fs::write(&note, format!("{original}!")).unwrap();
    assert_eq!(publish(intent.clone()), Err("stale".into()));
    assert_eq!(
        std::fs::read_to_string(&note).unwrap(),
        format!("{original}!")
    );
    std::fs::write(&note, original).unwrap();
    let exact = "---\nStatus: \"Closed\"\n---\n# Body";
    let committed = publish(intent).unwrap();
    assert_eq!(committed["outcome"], "written");
    assert_eq!(committed["content"], exact);
    assert_eq!(
        committed["revision"],
        crate::vault::guarded_write::file_revision(exact.as_bytes())
    );
    assert_eq!(std::fs::read_to_string(note).unwrap(), exact);
    assert!(inspect(batch(&owner, "typo")).is_err());
}

#[test]
fn kanban_wire_requires_explicit_owner_policy_and_nullable_intent() {
    assert_eq!(inspect(batch("  ", "text")), Err("ineligible".into()));
    let vault = tempfile::tempdir().unwrap();
    let root = vault.path().to_str().unwrap();
    let mut request = batch(root, "text");
    request
        .as_object_mut()
        .unwrap()
        .remove("displayModeOverrides");
    assert_eq!(inspect(request), Err("ineligible".into()));
    let invalid = json!({"vaultPath":root,"path":"a.md","property":"status","expectedRevision":"a","expectedSource":{"kind":"missing"},"displayModeOverrides":{}});
    for field in ["destination", "expectedDisplayModeOverride"] {
        let mut args = invalid.clone();
        args[field] = Value::Null;
        assert_eq!(publish(args), Err("ineligible".into()));
    }
}

#[cfg(unix)]
#[test]
fn kanban_batch_rejects_symlink_non_markdown_and_outside_targets() {
    let vault = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let note = outside.path().join("note.md");
    std::fs::write(&note, "private").unwrap();
    std::os::unix::fs::symlink(&note, vault.path().join("linked.md")).unwrap();
    std::fs::write(vault.path().join("a.txt"), "plain").unwrap();
    let mut args = batch(vault.path().to_str().unwrap(), "text");
    args["paths"] = json!(["linked.md", "a.txt", note]);
    for row in inspect(args).unwrap().as_array().unwrap() {
        assert_eq!(row["revision"], Value::Null);
        assert_eq!(row["reason"], "ineligible");
    }
    assert_eq!(std::fs::read_to_string(note).unwrap(), "private");
}

#[tokio::test]
async fn kanban_guard_preserves_compatible_lane_during_git_conflict_and_refuses_publication() {
    let vault = tempfile::tempdir().unwrap();
    let root = vault.path().to_str().unwrap();
    assert!(std::process::Command::new("git")
        .arg("init")
        .current_dir(root)
        .output()
        .unwrap()
        .status
        .success());
    let path = vault.path().join("a.md");
    let old = "---\nStatus: Open\n---\n# Old";
    std::fs::write(&path, old).unwrap();
    std::fs::write(vault.path().join(".git/MERGE_HEAD"), "").unwrap();
    let cards = dispatch(&InvokeBody::Json(batch(root, "status")), inspect_cards)
        .await
        .unwrap();
    let rows = serde_json::to_value(cards).unwrap();
    assert_eq!(rows[0]["eligible"], false);
    assert_eq!(rows[0]["reason"], "git_conflict");
    assert_eq!(rows[0]["source"], json!({"kind":"text","value":"Open"}));
    let intent = json!({"vaultPath":root,"path":"a.md","property":"status","expectedRevision":rows[0]["revision"],
        "expectedSource":rows[0]["source"],"expectedDisplayModeOverride":"status","displayModeOverrides":{"Status":"status"},"destination":"Closed"});
    assert_eq!(
        dispatch(&InvokeBody::Json(intent), move_card)
            .await
            .err()
            .as_deref(),
        Some("git_conflict")
    );
    assert_eq!(std::fs::read_to_string(path).unwrap(), old);
}

#[test]
fn kanban_rejections_preserve_bytes_and_file_identity() {
    let vault = tempfile::tempdir().unwrap();
    let root = vault.path().to_str().unwrap();
    let path = vault.path().join("a.md");
    for original in [
        "---\nStatus: [One]\n---",
        "---\nStatus: &stage todo\n---",
        "---\nStatus: Old\nstatus: New\n---",
    ] {
        std::fs::write(&path, original).unwrap();
        let initial = same_file::Handle::from_path(&path).unwrap();
        let cards = inspect(batch(root, "text")).unwrap();
        let intent = json!({"vaultPath":root,"path":"a.md","property":"status","expectedRevision":cards[0]["revision"],
            "expectedSource":cards[0]["source"],"expectedDisplayModeOverride":cards[0]["displayModeOverride"],
            "displayModeOverrides":{"Status":"text"},"destination":"Closed"});
        assert_eq!(publish(intent), Err("ineligible".into()));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
        assert_eq!(same_file::Handle::from_path(&path).unwrap(), initial);
    }
}

fn inspector_fixtures() -> Value {
    serde_json::from_str(include_str!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../tests/fixtures/kanban/inspector-parity.json"
    )))
    .unwrap()
}

struct TestCard {
    vault: tempfile::TempDir,
    original: String,
    identity: same_file::Handle,
    observed: Value,
    key: String,
    modes: Value,
}

impl TestCard {
    fn from_yaml(yaml: &str, key: &str, modes: Value) -> Self {
        let vault = tempfile::tempdir().unwrap();
        let original = format!("---\n{yaml}\n---\n# untouched");
        let path = vault.path().join("card.md");
        std::fs::write(&path, &original).unwrap();
        let identity = same_file::Handle::from_path(path).unwrap();
        let observed = inspect(json!({
            "vaultPath":vault.path(), "paths":["card.md"], "property":key, "displayModeOverrides":modes
        })).unwrap()[0].clone();
        Self {
            vault,
            original,
            identity,
            observed,
            key: key.into(),
            modes,
        }
    }

    fn move_to(&self, destination: Value) -> Result<Value, String> {
        publish(json!({
            "vaultPath":self.vault.path(), "path":"card.md", "property":self.key,
            "expectedRevision":self.observed["revision"], "expectedSource":self.observed["source"],
            "expectedDisplayModeOverride":self.observed["displayModeOverride"],
            "displayModeOverrides":self.modes, "destination":destination
        }))
    }

    fn assert_untouched(&self) {
        let path = self.vault.path().join("card.md");
        assert_eq!(std::fs::read(&path).unwrap(), self.original.as_bytes());
        assert_eq!(same_file::Handle::from_path(path).unwrap(), self.identity);
    }
}

#[test]
fn kanban_matches_inspector_parity_fixtures_and_rejects_unsafe_publication() {
    for row in inspector_fixtures()["scalars"].as_array().unwrap() {
        let key = row["key"].as_str().unwrap();
        let modes = row["override"]
            .as_str()
            .map_or_else(|| json!({}), |mode| json!({key:mode}));
        let file = TestCard::from_yaml(row["yaml"].as_str().unwrap(), key, modes);
        let eligible = row["source"]["kind"] != "incompatible";
        assert_eq!(file.observed["source"], row["source"], "{}", row["name"]);
        assert_eq!(file.observed["eligible"], eligible);
        assert_eq!(
            file.observed["candidateTextKeys"]
                .as_array()
                .unwrap()
                .contains(&row["key"]),
            eligible
        );
        if row["source"]["kind"] == "text" {
            let unchanged = file.move_to(row["source"]["value"].clone()).unwrap();
            assert_eq!(unchanged["outcome"], "unchanged");
            file.assert_untouched();
        }
        let moved = file.move_to(json!("reviewed"));
        if eligible {
            assert_eq!(moved.unwrap()["outcome"], "written");
        } else {
            assert_eq!(moved, Err("ineligible".into()));
            file.assert_untouched();
        }
    }
}

#[test]
fn kanban_rejects_existing_and_would_be_inspector_key_collisions() {
    for row in inspector_fixtures()["collisions"].as_array().unwrap() {
        let key = row["key"].as_str().unwrap();
        let file = TestCard::from_yaml(row["yaml"].as_str().unwrap(), key, json!({}));
        assert_eq!(file.observed["eligible"], false, "{}", row["name"]);
        assert_eq!(file.move_to(json!("Closed")), Err("ineligible".into()));
        file.assert_untouched();
    }
}

#[test]
fn kanban_ecmascript_blank_moves_keep_original_bytes_and_identity() {
    let file = TestCard::from_yaml("stage: '\u{feff}'", "stage", json!({}));
    let receipt = file.move_to(Value::Null).unwrap();
    assert_eq!(receipt["outcome"], "unchanged");
    assert_eq!(receipt["content"], file.original);
    file.assert_untouched();
    assert_eq!(file.move_to(json!("\u{feff}")), Err("ineligible".into()));
    file.assert_untouched();
}

#[test]
fn kanban_semantically_validates_comment_only_yaml_before_unassigned_noop() {
    for control in ['\x00', '\x01'] {
        let file = TestCard::from_yaml(&format!("# bad{control}comment"), "stage", json!({}));
        assert_eq!(file.observed["reason"], "ineligible");
        assert_eq!(file.move_to(Value::Null), Err("ineligible".into()));
        file.assert_untouched();
    }
    for yaml in ["", "# good comment\n\n# another"] {
        let file = TestCard::from_yaml(yaml, "stage", json!({}));
        assert_eq!(file.observed["source"], json!({"kind":"missing"}));
        assert_eq!(file.move_to(Value::Null).unwrap()["outcome"], "unchanged");
        file.assert_untouched();
    }
}

#[tokio::test]
async fn reload_entry_projects_a_bom_kanban_receipt_with_escaped_scalars() {
    let vault = tempfile::tempdir().unwrap();
    let owner = format!("{}/.", vault.path().display());
    let path = vault.path().join("a.md");
    let original = "\u{feff}---\r\nStage: Open  # preserve\r\nPriority: high\r\n---\r\n# Card\r\n";
    std::fs::write(&path, original).unwrap();
    let request =
        json!({"vaultPath":owner,"paths":[path],"property":"Stage","displayModeOverrides":{}});
    let card = inspect(request.clone()).unwrap()[0].clone();
    let receipt = publish(
        json!({"vaultPath":owner,"path":path,"property":"Stage","expectedRevision":card["revision"],
        "expectedSource":card["source"],"expectedDisplayModeOverride":card["displayModeOverride"],
        "displayModeOverrides":{},"destination":"Ready \"A\""}),
    )
    .unwrap();
    let exact = original.replace("Open", "\"Ready \\\"A\\\"\"");
    assert_eq!(receipt["content"], exact);
    assert_eq!(
        receipt["revision"],
        crate::vault::guarded_write::file_revision(exact.as_bytes())
    );
    let entry = crate::commands::reload_vault_entry(path.clone(), Some(owner.into()))
        .await
        .unwrap();
    assert_eq!(std::fs::read_to_string(&path).unwrap(), exact);
    assert_eq!(entry.properties.get("Stage"), Some(&json!("Ready \"A\"")));
    assert_eq!(entry.properties.get("Priority"), Some(&json!("high")));
    assert_eq!(entry.title, "Card");
    std::fs::remove_file(&path).unwrap();
    let missing = inspect(request).unwrap()[0].clone();
    assert_eq!(missing["reason"], "missing");
    assert_eq!(missing["revision"], Value::Null);
}

#[cfg(desktop)]
#[path = "kanban_durability_tests.rs"]
mod durability;
