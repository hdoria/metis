use super::{inspect, publish};
use crate::commands::{git_commit, git_pull, git_push, save_view_cmd};
use crate::vault::guarded_write::{file_revision, with_worktree_mutation};
use crate::vault::{scan_views, ViewFile, ViewWriteReceipt};
use serde_json::{json, Value};
use std::{
    fs,
    path::Path,
    process::Command,
    thread,
    time::{Duration, Instant},
};

const CARD: &str = "card.md";
const VIEW: &str = "views/project.yml";
const ORIGINAL: [&str; 2] = [
    "---\nStatus: Open\n---\nBody",
    "name: Project\nfilters:\n  all: []\n",
];
const UPDATED: [&str; 2] = ["---\nStatus: \"Closed\"\n---\nBody", "name: Project\nfilters:\n  all: []\npresentation:\n  type: kanban\n  kanban:\n    property: Status\n"];

fn seed(root: &Path) {
    fs::create_dir_all(root.join("views")).unwrap();
    for (path, bytes) in [CARD, VIEW].into_iter().zip(ORIGINAL) {
        fs::write(root.join(path), bytes).unwrap();
    }
}

fn assert_bytes(root: &Path, expected: [&str; 2]) {
    for (path, content) in [CARD, VIEW].into_iter().zip(expected) {
        assert_eq!(fs::read(root.join(path)).unwrap(), content.as_bytes());
    }
}

fn files(root: &Path) -> [same_file::Handle; 2] {
    [CARD, VIEW].map(|path| same_file::Handle::from_path(root.join(path)).unwrap())
}

struct Observed {
    intent: Value,
    view: ViewFile,
}

impl Observed {
    fn read(root: &Path) -> Self {
        let card = inspect(
            json!({"vaultPath":root, "paths":[CARD], "property":"Status",
                                  "displayModeOverrides":{}}),
        )
        .unwrap()[0]
            .clone();
        let intent = json!({"vaultPath":root, "path":CARD, "property":"Status", "destination":"Closed",
            "expectedRevision":card["revision"], "expectedSource":card["source"],
            "expectedDisplayModeOverride":card["displayModeOverride"], "displayModeOverrides":{}});
        Self {
            intent,
            view: scan_views(root).remove(0),
        }
    }

    fn save_layout(&self) -> Result<ViewWriteReceipt, String> {
        let mutation = serde_json::from_value(json!({"kind":"presentation", "expectedRevision":self.view.revision,
                                                      "patch":{"type":"kanban","property":"Status"}})).unwrap();
        save_view_cmd(
            self.view.source_vault_path.clone(),
            self.view.filename.clone(),
            mutation,
        )
    }

    fn assert_refused(&self, root: &Path, reason: &str, expected: [&str; 2]) {
        let before = files(root);
        assert_eq!(publish(self.intent.clone()).unwrap_err(), reason);
        assert_eq!(self.save_layout().unwrap_err(), reason);
        assert_eq!(files(root), before);
        assert_bytes(root, expected);
    }

    fn publish(&self, root: &Path) {
        let card = publish(self.intent.clone()).unwrap();
        let view = self.save_layout().unwrap();
        assert_eq!(card["outcome"], "written");
        assert_eq!(card["content"], UPDATED[0]);
        assert_eq!(card["revision"], file_revision(UPDATED[0].as_bytes()));
        assert_eq!(view.content, UPDATED[1]);
        assert_eq!(view.revision, file_revision(UPDATED[1].as_bytes()));
        assert_bytes(root, UPDATED);
    }
}

#[test]
fn completed_external_edit_with_restored_mtime_survives_old_move() {
    let vault = tempfile::tempdir().unwrap();
    seed(vault.path());
    let observed = Observed::read(vault.path());
    let path = vault.path().join(CARD);
    let mtime = path.metadata().unwrap().modified().unwrap();
    let external = ORIGINAL[0].replace("Body", "Edit");
    fs::write(&path, &external).unwrap();
    fs::File::options()
        .write(true)
        .open(&path)
        .unwrap()
        .set_modified(mtime)
        .unwrap();
    assert_eq!(path.metadata().unwrap().modified().unwrap(), mtime);
    assert_bytes(vault.path(), [&external, ORIGINAL[1]]);
    assert_eq!(publish(observed.intent).unwrap_err(), "stale");
    assert_bytes(vault.path(), [&external, ORIGINAL[1]]);
}

fn wait_for(path: &Path) {
    let timeout = Instant::now() + Duration::from_secs(15);
    while !path.exists() {
        assert!(
            Instant::now() < timeout,
            "timed out waiting for {}",
            path.display()
        );
        thread::sleep(Duration::from_millis(10));
    }
}

fn hold_then_publish(scratch: &Path) {
    let root = scratch.join("vault");
    let observed = Observed::read(&root);
    with_worktree_mutation(&[&root], || {
        fs::write(scratch.join("ready"), "").unwrap();
        wait_for(&scratch.join("release"));
        Ok(())
    })
    .unwrap();
    observed.publish(&root);
    fs::write(scratch.join("published"), "").unwrap();
}

fn contend_then_retry(scratch: &Path) {
    wait_for(&scratch.join("ready"));
    let root = scratch.join("vault");
    let observed = Observed::read(&root);
    observed.assert_refused(&root, "busy", ORIGINAL);
    fs::write(scratch.join("release"), "").unwrap();
    wait_for(&scratch.join("published"));
    observed.assert_refused(&root, "stale", UPDATED);
    let committed = files(&root);
    let now = Observed::read(&root);
    assert_eq!(now.intent["expectedSource"]["value"], "Closed");
    assert_eq!(now.view.revision, file_revision(UPDATED[1].as_bytes()));
    assert_eq!(publish(now.intent.clone()).unwrap()["outcome"], "unchanged");
    assert_eq!(now.save_layout().unwrap().revision, now.view.revision);
    assert_eq!(files(&root), committed);
    assert_bytes(&root, UPDATED);
}

#[test]
fn processes_exclude_guarded_card_and_view_publication() {
    const ROLE: &str = "METIS_TEST_KANBAN_CHILD_ROLE";
    const LOCKS: &str = "METIS_TEST_KANBAN_LOCK_DIRECTORY";
    if let Ok(role) = std::env::var(ROLE) {
        let locks = std::path::PathBuf::from(std::env::var_os(LOCKS).unwrap());
        let scratch = locks.parent().unwrap();
        match role.as_str() {
            "holder" => hold_then_publish(scratch),
            "contender" => contend_then_retry(scratch),
            _ => panic!("unknown child role"),
        }
        return;
    }
    let scratch = tempfile::Builder::new()
        .prefix("metis-kanban-")
        .tempdir()
        .unwrap();
    let locks = scratch.path().join("locks");
    fs::create_dir(&locks).unwrap();
    let vault = scratch.path().join("vault");
    seed(&vault);
    assert!(crate::git::git_command()
        .current_dir(&vault)
        .arg("init")
        .output()
        .unwrap()
        .status
        .success());
    let spawn = |role| {
        Command::new(std::env::current_exe().unwrap())
            .args(["--exact", thread::current().name().unwrap()])
            .env(ROLE, role)
            .env(LOCKS, &locks)
            .spawn()
            .unwrap()
    };
    let mut holder = spawn("holder");
    let contender = spawn("contender").wait().unwrap();
    if !contender.success() {
        let _ = holder.kill();
    }
    let writer = holder.wait().unwrap();
    assert!(contender.success() && writer.success());
    assert_bytes(&scratch.path().join("vault"), UPDATED);
}

#[tokio::test]
async fn guarded_pull_imports_both_paths_without_echo_changes() {
    let (_bare, clone_a, clone_b) = crate::git::setup_remote_pair();
    let a = clone_a.path();
    let b = clone_b.path();
    let owner_a = a.to_str().unwrap();
    let owner_b = b.to_str().unwrap();
    seed(a);
    fs::write(a.join(".gitattributes"), "*.md -text\n*.yml -text\n").unwrap();
    git_commit(owner_a.into(), "seed card and view".into())
        .await
        .unwrap();
    assert_eq!(git_push(owner_a.into()).await.unwrap().status, "ok");
    assert_eq!(git_pull(owner_b.into()).await.unwrap().status, "updated");
    let offline = Observed::read(b);
    Observed::read(a).publish(a);
    git_commit(owner_a.into(), "move card and set presentation".into())
        .await
        .unwrap();
    assert_eq!(git_push(owner_a.into()).await.unwrap().status, "ok");
    assert_bytes(b, ORIGINAL);
    let mut pulled = git_pull(owner_b.into()).await.unwrap();
    assert_eq!(pulled.status, "updated");
    assert!(pulled.conflict_files.is_empty());
    pulled.updated_files.sort();
    assert_eq!(pulled.updated_files, [CARD, VIEW]);
    assert_bytes(b, UPDATED);
    offline.assert_refused(b, "stale", UPDATED);
    let refreshed = Observed::read(b);
    assert_eq!(refreshed.intent["expectedSource"]["value"], "Closed");
    assert_eq!(
        refreshed.view.definition.presentation.unwrap()["kanban"]["property"],
        "Status"
    );
    assert!(crate::git::get_modified_files(owner_b).unwrap().is_empty());
}
