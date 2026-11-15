use std::fs;
use std::path::{Path, PathBuf};

const STARTER_MANIFEST: &str =
    include_str!("../../../apps/mobile/assets/starter-vault/manifest.json");

/// Default location for the Getting Started vault.
pub fn default_vault_path() -> Result<PathBuf, String> {
    documents_dir()
        .map(|d| d.join("Métis"))
        .ok_or_else(|| "Could not determine Documents directory".to_string())
}

fn documents_dir() -> Option<PathBuf> {
    dirs::document_dir().or_else(|| dirs::home_dir().map(|home| home.join("Documents")))
}

const GETTING_STARTED_REQUIRED_CONFIG_FILES: [&str; 2] = ["type.md", "note.md"];
const GETTING_STARTED_TEMPLATE_MARKERS: [&str; 2] = ["welcome.md", "views/active-projects.yml"];

/// Check whether a vault path exists on disk.
pub fn vault_exists(path: &str) -> bool {
    let default_path = default_vault_path().ok();
    vault_exists_with_default_path(Path::new(path), default_path.as_deref())
}

fn vault_exists_with_default_path(path: &Path, default_path: Option<&Path>) -> bool {
    if !path.is_dir() {
        return false;
    }

    if !is_canonical_getting_started_path(path, default_path) {
        return true;
    }

    canonical_getting_started_vault_exists(path)
}

fn is_canonical_getting_started_path(path: &Path, default_path: Option<&Path>) -> bool {
    default_path.is_some_and(|candidate| candidate == path)
}

fn canonical_getting_started_vault_exists(path: &Path) -> bool {
    has_getting_started_config_files(path) && has_getting_started_template_marker(path)
}

fn has_getting_started_config_files(path: &Path) -> bool {
    GETTING_STARTED_REQUIRED_CONFIG_FILES
        .iter()
        .all(|file| path.join(file).is_file())
}

fn has_getting_started_template_marker(path: &Path) -> bool {
    GETTING_STARTED_TEMPLATE_MARKERS
        .iter()
        .any(|file| path.join(file).is_file())
}

/// Default AGENTS.md content: vault instructions for AI agents.
/// Describes Métis vault mechanics only, with no user-specific structure.
/// The vault scanner will pick this up as a regular entry.
pub(super) const AGENTS_MD: &str = r##"---
type: Note
_organized: true
---

# AGENTS.md for a Métis vault

This folder is a [Métis](https://github.com/hdoria/metis) vault: plain Markdown notes, with structure in frontmatter and connections in wikilinks.

Put rules specific to this vault here. For how Métis itself behaves, read the bundled Métis agent docs; the app session context gives you their path.

## Ground rules

- One note is one Markdown file.
- The title of a note is its first H1. Métis shows that H1 in the note list, in search, in wikilinks and everywhere else a title appears. Do not add `title:` frontmatter.
- The `type:` frontmatter key holds the note type.
- Connect notes with wikilinks, in the body and in frontmatter values.
- Types and relationships carry the meaning. Folders are optional and never the main source of meaning.
- Métis reads every folder recursively. A new note lands in the vault root unless the user asks for another place.
- Saved views are the files in `views/*.yml`.
- `attachments/` holds assets. Link to them from notes, and never treat them as notes or types.
- A frontmatter key that starts with `_` is normally state Métis manages. Change it only when the user asks.

A note looks like this:

```yaml
---
type: Note
belongs_to: "[[project-aurora-labor-defense]]"
status: Active
url: https://example.com
---

# Hearing prep for Padaria Aurora

The body is ordinary Markdown.
```

## Types

A type is a note whose frontmatter says `type: Type`. It controls how its notes look in the app and which properties and relationships Métis suggests when someone creates one of them.

```yaml
---
type: Type
_icon: rocket
_color: "#3b82f6"
_order: 0
_list_properties_display:
  - belongs_to
_sort: "property:deadline:asc"
---

# Matter
```

A property left empty in the type note becomes a blank field on every new note of that type. A property with a value becomes the default for those notes.

Type metadata you will meet: `icon`/`_icon`, `color`/`_color`, `order`/`_order`, `sidebar label`, `_list_properties_display`, `_sort`, `template`, `view` and `visible`. Keep whichever key style a file already uses. Do not rename underscored keys across the vault.

## Relationships and wikilinks

A frontmatter property is a relationship as soon as its value holds a `[[wikilink]]`. `related_to`, `belongs_to` and `has` are the common names, and any custom name works the same way.

Some older notes spell labels like `Belongs to:`. When you edit one of those, keep the spelling it has.

For one target, quote the wikilink: `owner: "[[person-helena-sumi]]"`. For several, use a YAML list.

Link forms:
- `[[file-name]]` or `[[Note Title]]` for a plain link
- `[[file-name|label]]` to show different text
- All of them work in the body and in frontmatter values

## Saved views

A view is a YAML file in `views/`. Métis loads every `.yml` file there and uses the file name as the view id, so give it a stable kebab-case name like `open-matters.yml`.

```yaml
name: Open matters
icon: null
color: null
sort: "modified:desc"
filters:
  all:
    - field: type
      op: equals
      value: Matter
    - field: belongs_to
      op: contains
      value: "[[project-lins-estate]]"
```

Rules for writing or editing a view:
- `name` is required. `icon`, `color` and `sort` are optional.
- `sort` has the form `option:direction`. The built-in options are `modified`, `created`, `title` and `status`. To sort by a custom property, use `property:<Property Name>`, as in `property:deadline:asc`.
- The root of `filters` is exactly one group, either `all:` or `any:`. Groups can contain other groups.
- A condition has `field`, `op` and, for most operators, `value`.
- `field` can be a built-in (`type`, `status`, `title`, `favorite`, `body`) or any frontmatter key this vault actually uses, such as `related_to`, `belongs_to` or `url`.
- The operators are `equals`, `not_equals`, `contains`, `not_contains`, `any_of`, `none_of`, `is_empty`, `is_not_empty`, `before` and `after`.
- `any_of` and `none_of` take a YAML list as `value`.
- For pattern matching, add `regex: true` to an `equals`, `not_equals`, `contains` or `not_contains` condition.
- A relationship filter can put a wikilink in `value`, for example `"[[person-caio-mendes]]"`.
- Views are YAML only. Never create a JSON view or a `.view.json` file.

## File names

Kebab-case, one note per file: `weekly-deadline-review.md`.

## Your job here

- Create and edit notes that follow the frontmatter and H1 rules above.
- Create and edit type notes when the user wants new categories or defaults.
- Add and change relationships without breaking wikilinks that already exist.
- Create and edit saved views in `views/`.
- Change this `AGENTS.md` only when the user asks for new vault rules.
- When the user asks how Métis works, or you need app behavior these rules do not cover, search the bundled Métis docs.
- When the user asks how to organize a knowledge base, start from the bundled template conventions and fit the types, relationships, Inbox, archive and saved views to the notes already in the vault.

## Hands off

- Never decide a note's type or meaning from its folder.
- Never treat a file in `attachments/` as a note, a type or a view.
- Never overwrite a custom `AGENTS.md` without saying so.
- Leave app configuration for this installation alone unless the user asks you to change it.
"##;

/// Create the starter vault entirely from bundled content, without network access.
pub fn create_getting_started_vault(target_path: &str) -> Result<String, String> {
    if target_path.trim().is_empty() {
        return Err("Target path is required".to_string());
    }
    let starter = tempfile::tempdir()
        .map_err(|e| format!("Could not prepare the bundled starter vault: {e}"))?;
    write_bundled_starter_files(starter.path())?;
    crate::git::init_repo(starter.path())?;
    let source = path_to_utf8(starter.path(), "Starter vault")?;
    let vault_path = create_getting_started_vault_from_repo(Path::new(target_path), source)?;
    Ok(vault_path.to_string_lossy().to_string())
}

#[derive(serde::Deserialize)]
struct StarterManifest {
    files: Vec<StarterFile>,
}

#[derive(serde::Deserialize)]
struct StarterFile {
    path: String,
    text: Option<String>,
}

fn write_bundled_starter_files(target: &Path) -> Result<(), String> {
    let manifest: StarterManifest = serde_json::from_str(STARTER_MANIFEST)
        .map_err(|e| format!("Invalid bundled starter vault: {e}"))?;
    for file in manifest.files {
        let Some(text) = file.text else { continue };
        let relative_path = Path::new(&file.path);
        if relative_path.as_os_str().is_empty()
            || relative_path
                .components()
                .any(|part| !matches!(part, std::path::Component::Normal(_)))
        {
            return Err("Invalid path in bundled starter vault".to_string());
        }
        let destination = target.join(relative_path);
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Could not create starter vault folder: {e}"))?;
        }
        fs::write(destination, text)
            .map_err(|e| format!("Could not write starter vault note: {e}"))?;
    }
    Ok(())
}

fn create_getting_started_vault_from_repo(
    target_path: &Path,
    repo_url: &str,
) -> Result<PathBuf, String> {
    let target_path_str = target_path.to_string_lossy();
    if target_path_str.trim().is_empty() {
        return Err("Target path is required".to_string());
    }

    crate::git::clone_repo(repo_url, &target_path_str)?;
    let vault_path = canonical_vault_path(target_path)?;
    crate::git::disconnect_all_remotes(path_to_utf8(&vault_path, "Vault path")?)?;
    refresh_cloned_vault_config_files(&vault_path)?;
    Ok(vault_path)
}

fn canonical_vault_path(target_path: &Path) -> Result<PathBuf, String> {
    target_path.canonicalize().map_err(|e| {
        format!(
            "Failed to resolve vault path '{}': {}",
            target_path.display(),
            e
        )
    })
}

fn path_to_utf8<'a>(path: &'a Path, context: &str) -> Result<&'a str, String> {
    path.to_str()
        .ok_or_else(|| format!("{context} '{}' is not valid UTF-8", path.display()))
}

fn refresh_cloned_vault_config_files(vault_path: &Path) -> Result<(), String> {
    let agents_path = vault_path.join("AGENTS.md");
    let refresh_agents = if !agents_path.exists() {
        true
    } else {
        let content = fs::read_to_string(&agents_path)
            .map_err(|e| format!("Failed to read {}: {e}", agents_path.display()))?;
        content.trim().is_empty()
    };

    if refresh_agents {
        fs::write(&agents_path, AGENTS_MD)
            .map_err(|e| format!("Failed to write {}: {e}", agents_path.display()))?;
    }

    crate::vault::repair_config_files(path_to_utf8(vault_path, "Vault path")?)?;

    if !vault_has_pending_changes(vault_path)? {
        return Ok(());
    }

    crate::git::ensure_author_config(vault_path)?;
    crate::git::git_commit(
        path_to_utf8(vault_path, "Vault path")?,
        "Initialize Metis config files",
    )?;
    Ok(())
}

fn vault_has_pending_changes(vault_path: &Path) -> Result<bool, String> {
    let output = crate::hidden_command("git")
        .args(["status", "--porcelain"])
        .current_dir(vault_path)
        .output()
        .map_err(|e| format!("Failed to inspect cloned vault status: {e}"))?;

    if output.status.success() {
        return Ok(!String::from_utf8_lossy(&output.stdout).trim().is_empty());
    }

    Err(format!(
        "git status failed: {}",
        String::from_utf8_lossy(&output.stderr).trim()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::Path;
    use std::process::Command as StdCommand;

    fn init_source_repo(path: &Path, agents_content: Option<&str>) {
        fs::create_dir_all(path.join("views")).unwrap();
        fs::write(
            path.join("welcome.md"),
            "# Welcome to Metis\n\nThis is the starter vault.\n",
        )
        .unwrap();
        fs::write(
            path.join("views").join("active-projects.yml"),
            "title: Active Projects\nfilters: []\n",
        )
        .unwrap();
        if let Some(content) = agents_content {
            fs::write(path.join("AGENTS.md"), content).unwrap();
        }

        StdCommand::new("git")
            .args(["init"])
            .current_dir(path)
            .output()
            .unwrap();
        StdCommand::new("git")
            .args(["config", "user.email", "metis@app.local"])
            .current_dir(path)
            .output()
            .unwrap();
        StdCommand::new("git")
            .args(["config", "user.name", "Metis App"])
            .current_dir(path)
            .output()
            .unwrap();
        StdCommand::new("git")
            .args(["add", "."])
            .current_dir(path)
            .output()
            .unwrap();
        StdCommand::new("git")
            .args(["commit", "-m", "Initial starter vault"])
            .current_dir(path)
            .output()
            .unwrap();
    }

    fn write_metis_config_files(path: &Path) {
        fs::create_dir_all(path).unwrap();
        fs::write(path.join("AGENTS.md"), AGENTS_MD).unwrap();
        fs::write(path.join("type.md"), "# Type\n").unwrap();
        fs::write(path.join("note.md"), "# Note\n").unwrap();
    }

    fn assert_getting_started_vault_replaces_template(agents_content: &str) {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let dest = dir.path().join("Getting Started");
        init_source_repo(&source, Some(agents_content));

        create_getting_started_vault_from_repo(dest.as_path(), source.to_str().unwrap()).unwrap();

        let content = fs::read_to_string(dest.join("AGENTS.md")).unwrap();
        assert_eq!(content, AGENTS_MD);
        assert!(dest.join("type.md").exists());
        assert!(dest.join("note.md").exists());
    }

    #[test]
    fn test_default_vault_path_is_isolated_from_other_apps() {
        let path = default_vault_path().unwrap();
        let path_str = path.to_string_lossy();
        assert!(path_str.ends_with("Métis"));
    }

    #[test]
    fn test_default_starter_is_bundled_and_has_no_remote() {
        let dir = tempfile::TempDir::new().unwrap();
        let dest = dir.path().join("Métis");
        create_getting_started_vault(dest.to_str().unwrap()).unwrap();
        assert!(dest.join("get-familiar-with-metis.md").is_file());
        assert!(dest.join("views/active-projects.yml").is_file());
        assert!(dest.join("type.md").is_file());
        assert!(dest.join("note.md").is_file());
        assert!(dest.join("AGENTS.md").is_file());
        assert!(dest.join(".git").is_dir());
        let output = StdCommand::new("git")
            .args(["remote"])
            .current_dir(&dest)
            .output()
            .unwrap();
        assert!(output.status.success());
        assert!(output.stdout.is_empty());
        assert!(!vault_has_pending_changes(&dest).unwrap());
    }

    #[test]
    fn test_bundled_starter_rejects_nonempty_destination_without_changing_it() {
        let dir = tempfile::TempDir::new().unwrap();
        let dest = dir.path().join("Existing");
        fs::create_dir(&dest).unwrap();
        fs::write(dest.join("keep.md"), "# Keep this note").unwrap();
        assert!(create_getting_started_vault(dest.to_str().unwrap()).is_err());
        assert_eq!(
            fs::read_to_string(dest.join("keep.md")).unwrap(),
            "# Keep this note"
        );
        assert_eq!(fs::read_dir(dest).unwrap().count(), 1);
    }

    #[test]
    fn test_canonical_getting_started_path_rejects_plain_metis_folder() {
        let dir = tempfile::TempDir::new().unwrap();
        let default_path = dir.path().join("Getting Started");

        write_metis_config_files(&default_path);

        assert!(!vault_exists_with_default_path(
            default_path.as_path(),
            Some(default_path.as_path())
        ));
    }

    #[test]
    fn test_non_canonical_vault_path_stays_permissive() {
        let dir = tempfile::TempDir::new().unwrap();
        let default_path = dir.path().join("Getting Started");
        let other_vault_path = dir.path().join("Existing Vault");

        fs::create_dir_all(&other_vault_path).unwrap();

        assert!(vault_exists_with_default_path(
            other_vault_path.as_path(),
            Some(default_path.as_path())
        ));
    }

    #[test]
    fn test_create_getting_started_vault_clones_repo() {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let dest = dir.path().join("Getting Started");
        init_source_repo(&source, None);

        let result =
            create_getting_started_vault_from_repo(dest.as_path(), source.to_str().unwrap())
                .unwrap();

        assert_eq!(result, dest.canonicalize().unwrap());
        assert!(dest.join("welcome.md").exists());
        assert!(dest.join("views").join("active-projects.yml").exists());
        assert!(dest.join(".git").exists());
        assert_eq!(
            fs::read_to_string(dest.join("AGENTS.md")).unwrap(),
            AGENTS_MD
        );
        assert!(dest.join("type.md").exists());
        assert!(dest.join("note.md").exists());
    }

    #[test]
    fn test_canonical_getting_started_path_accepts_cloned_starter_vault() {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let default_path = dir.path().join("Getting Started");
        init_source_repo(&source, None);

        create_getting_started_vault_from_repo(default_path.as_path(), source.to_str().unwrap())
            .unwrap();

        assert!(vault_exists_with_default_path(
            default_path.as_path(),
            Some(default_path.as_path())
        ));
    }

    #[test]
    fn test_create_getting_started_vault_rejects_nonempty_destination() {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let dest = dir.path().join("Getting Started");
        init_source_repo(&source, None);
        fs::create_dir_all(&dest).unwrap();
        fs::write(dest.join("existing.md"), "# Existing\n").unwrap();

        let err = create_getting_started_vault_from_repo(dest.as_path(), source.to_str().unwrap())
            .unwrap_err();

        assert!(err.contains("already exists and is not empty"));
    }

    #[test]
    fn test_create_getting_started_vault_cleans_partial_clone_on_failure() {
        let dir = tempfile::TempDir::new().unwrap();
        let missing_repo = dir.path().join("missing");
        let dest = dir.path().join("Getting Started");

        let err =
            create_getting_started_vault_from_repo(dest.as_path(), missing_repo.to_str().unwrap())
                .unwrap_err();

        assert!(err.contains("git clone failed"));
        assert!(!dest.exists());
    }

    #[test]
    fn test_create_getting_started_vault_leaves_clean_worktree() {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let dest = dir.path().join("Getting Started");
        init_source_repo(&source, None);

        create_getting_started_vault_from_repo(dest.as_path(), source.to_str().unwrap()).unwrap();

        let output = StdCommand::new("git")
            .args(["status", "--porcelain"])
            .current_dir(&dest)
            .output()
            .unwrap();
        assert!(String::from_utf8_lossy(&output.stdout).trim().is_empty());
    }

    #[test]
    fn test_create_getting_started_vault_removes_the_starter_remote() {
        let dir = tempfile::TempDir::new().unwrap();
        let source = dir.path().join("starter");
        let dest = dir.path().join("Getting Started");
        init_source_repo(&source, None);

        create_getting_started_vault_from_repo(dest.as_path(), source.to_str().unwrap()).unwrap();

        assert!(!crate::git::has_remote(dest.to_str().unwrap()).unwrap());
    }

    #[test]
    fn test_create_getting_started_vault_replaces_blank_agents_file() {
        assert_getting_started_vault_replaces_template("  \n");
    }

    #[test]
    fn test_agents_template_matches_current_metis_vault_conventions() {
        assert!(AGENTS_MD.starts_with("---\ntype: Note\n_organized: true\n---\n"));
        assert!(AGENTS_MD.contains("# AGENTS.md for a Métis vault"));
        assert!(AGENTS_MD.contains("The title of a note is its first H1."));
        assert!(AGENTS_MD.contains("The `type:` frontmatter key holds the note type."));
        assert!(AGENTS_MD.contains("Métis reads every folder recursively."));
        assert!(AGENTS_MD.contains("search the bundled Métis docs"));
        assert!(AGENTS_MD.contains("attachments/"));
        assert!(AGENTS_MD.contains("views/*.yml"));
        assert!(AGENTS_MD.contains("option:direction"));
        assert!(AGENTS_MD.contains("property:<Property Name>"));
        assert!(AGENTS_MD.contains("any frontmatter key this vault actually uses, such as `related_to`, `belongs_to` or `url`."));
        assert!(AGENTS_MD.contains("Belongs to:"));
        assert!(AGENTS_MD.contains("Never create a JSON view or a `.view.json` file."));
        assert!(!AGENTS_MD.contains("Is A"));
        assert!(!AGENTS_MD.contains("is_a"));
        assert!(!AGENTS_MD.contains("type definitions currently live"));
    }
}
