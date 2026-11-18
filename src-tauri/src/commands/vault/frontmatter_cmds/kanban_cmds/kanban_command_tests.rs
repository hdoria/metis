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
