use crate::commands::expand_tilde;
use crate::vault::filename_rules::validate_view_filename_stem;
use crate::vault::guarded_write::with_worktree_mutation;
use crate::vault::write_scope::{canonical_candidate, WriteScope};
use crate::vault_list;
use std::path::{Component, Path, PathBuf};

pub(crate) const ACTIVE_VAULT_PATH_ERROR: &str = "Path must stay inside the active vault";
const ACTIVE_VAULT_MISMATCH_ERROR: &str = "Vault path must match the active vault";
const ACTIVE_VAULT_UNAVAILABLE_ERROR: &str = "Active vault is not available";
const NO_ACTIVE_VAULT_ERROR: &str = "No active vault selected";
pub(crate) const INVALID_VIEW_FILENAME_ERROR: &str = "Invalid view filename";

#[derive(Clone, Debug)]
struct VaultRootPaths {
    requested: PathBuf,
    canonical: PathBuf,
}

#[derive(Clone, Debug)]
pub(crate) struct VaultBoundary {
    requested_root: PathBuf,
    canonical_root: PathBuf,
}

impl VaultBoundary {
    pub(crate) fn from_request(requested_vault_path: Option<&str>) -> Result<Self, String> {
        let list = registry_for_request(requested_vault_path.as_slice())?;
        Self::from_registry(requested_vault_path, &list)
    }

    fn from_registry(
        requested: Option<&str>,
        list: &vault_list::VaultList,
    ) -> Result<Self, String> {
        let requested = requested
            .filter(|s| !s.trim().is_empty())
            .or(list.active_vault.as_deref())
            .ok_or(NO_ACTIVE_VAULT_ERROR)?;
        let root = build_vault_root_paths(requested)?;
        if !registered_vault_roots(list)
            .iter()
            .any(|r| r.canonical == root.canonical)
        {
            return Err(ACTIVE_VAULT_MISMATCH_ERROR.into());
        }
        Ok(Self {
            requested_root: root.requested,
            canonical_root: root.canonical,
        })
    }

    pub(super) fn saved_view_path(
        &self,
        raw: &str,
        filename: Option<&str>,
    ) -> Result<bool, String> {
        let scope = WriteScope::new(&self.canonical_root)?;
        let requested = self.requested_path(raw);
        let path = scope.resolve(&requested)?;
        let classified = crate::vault::is_saved_view_path(&scope, &requested, &path)?;
        let Some(name) = filename else {
            return Ok(classified);
        };
        validate_view_filename(name)?;
        if !classified {
            return Ok(false);
        }
        let intended = scope.resolve(&self.requested_root.join("views").join(name))?;
        std::fs::metadata(&intended).map_err(crate::vault::guarded_write::io_code)?;
        Ok(path == intended)
    }

    pub(crate) fn requested_root(&self) -> &Path {
        &self.requested_root
    }

    fn requested_root_str(&self) -> String {
        path_to_string(&self.requested_root)
    }

    fn validate_existing_path(&self, raw_path: &str) -> Result<String, String> {
        self.validate_path(raw_path, false)
    }

    pub(crate) fn validate_existing_paths(
        &self,
        raw_paths: &[String],
    ) -> Result<Vec<String>, String> {
        let scope = WriteScope::new(self.requested_root())?;
        raw_paths
            .iter()
            .map(|path| {
                let validated = self.validate_existing_path(path)?;
                scope.validate(Path::new(&validated))?;
                Ok(validated)
            })
            .collect()
    }

    fn validate_writable_path(&self, raw_path: &str) -> Result<String, String> {
        self.validate_path(raw_path, true)
    }

    pub(crate) fn child_path(&self, relative_path: &str) -> Result<PathBuf, String> {
        validate_relative_child_path(relative_path)?;
        let requested = self.requested_root.join(relative_path);
        let canonical = canonical_candidate(&requested)?;
        self.ensure_within_root(&canonical)?;
        WriteScope::new(&self.canonical_root)?.validate(&canonical)?;
        Ok(requested)
    }

    fn validate_path(&self, raw_path: &str, allow_missing_leaf: bool) -> Result<String, String> {
        let requested = self.requested_path(raw_path);
        let canonical = if allow_missing_leaf {
            canonical_candidate(&requested)?
        } else {
            requested
                .canonicalize()
                .map_err(|_| "File does not exist".to_string())?
        };
        self.ensure_within_root(&canonical)?;
        Ok(path_to_string(&requested))
    }

    pub(super) fn requested_path(&self, raw_path: &str) -> PathBuf {
        let expanded = PathBuf::from(expand_tilde(raw_path).into_owned());
        if expanded.is_absolute() {
            expanded
        } else {
            self.requested_root.join(expanded)
        }
    }

    fn ensure_within_root(&self, candidate: &Path) -> Result<(), String> {
        candidate
            .strip_prefix(&self.canonical_root)
            .map(|_| ())
            .map_err(|_| ACTIVE_VAULT_PATH_ERROR.to_string())
    }
}

#[cfg(not(test))]
fn registry_for_request(_requested: &[&str]) -> Result<vault_list::VaultList, String> {
    vault_list::load_vault_list()
}

#[cfg(test)]
fn registry_for_request(requested: &[&str]) -> Result<vault_list::VaultList, String> {
    // Tests supply disposable roots instead of reading the user's registry.
    Ok(vault_list::VaultList {
        hidden_defaults: requested.iter().map(|path| path.to_string()).collect(),
        ..Default::default()
    })
}

pub(super) struct NamedViewCandidate<'a> {
    pub owner: &'a str,
    pub candidate_owner: &'a str,
    pub path: &'a str,
    pub filename: &'a str,
}

impl NamedViewCandidate<'_> {
    pub(super) fn classify(&self) -> Result<bool, String> {
        self.matches(&registry_for_request(&[self.owner, self.candidate_owner])?)
    }

    fn matches(&self, registry: &vault_list::VaultList) -> Result<bool, String> {
        validate_view_filename(self.filename)?;
        if self.owner.trim().is_empty() || self.candidate_owner.trim().is_empty() {
            return Err("ineligible".into());
        }
        let selected = VaultBoundary::from_registry(Some(self.owner), registry)?;
        let tab = VaultBoundary::from_registry(Some(self.candidate_owner), registry)?;
        let requested = tab.requested_path(self.path);
        let scope = WriteScope::new(&tab.canonical_root)?;
        scope.validate(requested.parent().ok_or("ineligible")?)?;
        let physical = scope.resolve(&requested)?;
        if !std::fs::metadata(physical)
            .map_err(crate::vault::guarded_write::io_code)?
            .is_file()
        {
            return Err("ineligible".into());
        }
        if selected.canonical_root != tab.canonical_root {
            return Ok(false);
        }
        selected.saved_view_path(&requested.to_string_lossy(), Some(self.filename))
    }
}

fn registered_vault_roots(list: &vault_list::VaultList) -> Vec<VaultRootPaths> {
    vault_list::configured_vault_root_paths(list)
        .into_iter()
        .filter(|path| !path.trim().is_empty())
        .filter_map(|path| build_vault_root_paths(&path).ok())
        .collect()
}

fn find_registered_root_for_absolute_path(
    raw_path: &str,
) -> Result<Option<VaultRootPaths>, String> {
    let requested = PathBuf::from(expand_tilde(raw_path).into_owned());
    if !requested.is_absolute() {
        return Ok(None);
    }

    let canonical = canonical_candidate(&requested)?;
    #[cfg(not(test))]
    let roots = registered_vault_roots(&vault_list::load_vault_list()?);
    #[cfg(test)]
    let roots: Vec<VaultRootPaths> = Vec::new();
    let root = roots
        .into_iter()
        .filter(|root| canonical.starts_with(&root.canonical))
        .max_by_key(|root| root.canonical.components().count());
    Ok(root)
}

fn build_vault_root_paths(raw_vault_path: &str) -> Result<VaultRootPaths, String> {
    let requested = PathBuf::from(expand_tilde(raw_vault_path).into_owned());
    let canonical = requested
        .canonicalize()
        .map_err(|_| ACTIVE_VAULT_UNAVAILABLE_ERROR.to_string())?;
    if !canonical.is_dir() {
        return Err(ACTIVE_VAULT_UNAVAILABLE_ERROR.to_string());
    }

    Ok(VaultRootPaths {
        requested,
        canonical,
    })
}

fn validate_relative_child_path(relative_path: &str) -> Result<(), String> {
    if relative_path.trim().is_empty() {
        return Err(ACTIVE_VAULT_PATH_ERROR.to_string());
    }

    let path = Path::new(relative_path);
    if path.is_absolute() {
        return Err(ACTIVE_VAULT_PATH_ERROR.to_string());
    }

    if path.components().any(|component| {
        matches!(
            component,
            Component::CurDir | Component::ParentDir | Component::RootDir | Component::Prefix(_)
        )
    }) {
        return Err(ACTIVE_VAULT_PATH_ERROR.to_string());
    }

    Ok(())
}

pub(crate) fn validate_view_filename(filename: &str) -> Result<(), String> {
    if !filename.ends_with(".yml") {
        return Err("Filename must end with .yml".to_string());
    }

    let path = Path::new(filename);
    let mut components = path.components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(value)), None) => {
            let stem = value.to_string_lossy();
            let stem = stem.strip_suffix(".yml").unwrap_or(&stem);
            validate_view_filename_stem(stem)
        }
        _ => Err(INVALID_VIEW_FILENAME_ERROR.to_string()),
    }
}

fn path_to_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

pub(crate) fn with_boundary<T>(
    requested_vault_path: Option<&str>,
    action: impl FnOnce(&VaultBoundary) -> Result<T, String>,
) -> Result<T, String> {
    let boundary = VaultBoundary::from_request(requested_vault_path)?;
    action(&boundary)
}

#[derive(Clone, Copy)]
pub(crate) enum ValidatedPathMode {
    Existing,
    Writable,
}

pub(crate) fn with_validated_path<T>(
    path: &str,
    vault_path: Option<&str>,
    mode: ValidatedPathMode,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    let boundary = boundary_for_path(path, vault_path)?;
    action(&validate_for_mode(&boundary, path, mode)?)
}

pub(super) fn boundary_for_path(
    path: &str,
    vault_path: Option<&str>,
) -> Result<VaultBoundary, String> {
    if vault_path.is_none() {
        if let Some(root) = find_registered_root_for_absolute_path(path)? {
            return Ok(VaultBoundary {
                requested_root: root.requested,
                canonical_root: root.canonical,
            });
        }
    }
    VaultBoundary::from_request(vault_path)
}

pub(crate) fn with_registered_vault_mutation<T>(
    root: &Path,
    action: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let name = root.to_str().ok_or("ineligible")?;
    let boundary = VaultBoundary::from_request(Some(name))?;
    with_worktree_mutation(&[boundary.requested_root()], action)
}

pub(crate) fn with_document_target<T>(
    path: &str,
    vault: Option<&str>,
    action: impl FnOnce(&WriteScope, &Path, &Path) -> Result<T, String>,
) -> Result<T, String> {
    let boundary = boundary_for_path(path, vault).map_err(|error| {
        if error == ACTIVE_VAULT_MISMATCH_ERROR || error == ACTIVE_VAULT_PATH_ERROR {
            "ineligible"
        } else {
            "unavailable"
        }
    })?;
    with_worktree_mutation(&[&boundary.canonical_root], || {
        let target = boundary.requested_path(path);
        let scope = WriteScope::new(&boundary.canonical_root)?;
        let canonical = scope.resolve(&target)?;
        action(&scope, &target, &canonical)
    })
}

pub(crate) fn with_mutating_path<T>(
    path: &str,
    vault_path: Option<&str>,
    mode: ValidatedPathMode,
    action: impl FnOnce(&Path, &str) -> Result<T, String>,
) -> Result<T, String> {
    let boundary = boundary_for_path(path, vault_path)?;
    with_worktree_mutation(&[&boundary.canonical_root], || {
        let validated = validate_for_mode(&boundary, path, mode)?;
        WriteScope::new(&boundary.canonical_root)?.validate(Path::new(&validated))?;
        action(&boundary.canonical_root, &validated)
    })
}

fn validate_for_mode(
    boundary: &VaultBoundary,
    path: &str,
    mode: ValidatedPathMode,
) -> Result<String, String> {
    match mode {
        ValidatedPathMode::Existing => boundary.validate_existing_path(path),
        ValidatedPathMode::Writable => boundary.validate_writable_path(path),
    }
}

pub(crate) fn with_existing_paths<T>(
    paths: &[String],
    vault_path: Option<&str>,
    action: impl FnOnce(Vec<String>) -> Result<T, String>,
) -> Result<T, String> {
    with_boundary(vault_path, |boundary| {
        with_worktree_mutation(&[&boundary.canonical_root], || {
            action(boundary.validate_existing_paths(paths)?)
        })
    })
}

pub(crate) fn with_requested_root<T>(
    vault_path: &str,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    with_boundary(Some(vault_path), |boundary| {
        let requested_root = boundary.requested_root_str();
        action(&requested_root)
    })
}

pub(crate) fn with_existing_path_in_requested_vault<T>(
    vault_path: &str,
    path: &str,
    additional_roots: &[&Path],
    action: impl FnOnce(&str, &str) -> Result<T, String>,
) -> Result<T, String> {
    let requested_validation = with_boundary(Some(vault_path), |boundary| {
        Ok((
            boundary.requested_root_str(),
            boundary.validate_existing_path(path)?,
        ))
    });

    let validated = match requested_validation {
        Ok(validated) => validated,
        Err(error) if error == ACTIVE_VAULT_PATH_ERROR || error == ACTIVE_VAULT_MISMATCH_ERROR => {
            let Some(root) = find_registered_root_for_absolute_path(path)? else {
                return Err(error);
            };
            let boundary = VaultBoundary {
                requested_root: root.requested,
                canonical_root: root.canonical,
            };
            (
                boundary.requested_root_str(),
                boundary.validate_existing_path(path)?,
            )
        }
        Err(error) => return Err(error),
    };
    let mut roots = vec![Path::new(&validated.0)];
    roots.extend_from_slice(additional_roots);
    with_worktree_mutation(&roots, || {
        let boundary = VaultBoundary::from_request(Some(&validated.0))?;
        WriteScope::new(boundary.requested_root())?.validate(&boundary.requested_path(path))?;
        action(&validated.0, &boundary.validate_existing_path(path)?)
    })
}

pub(crate) fn with_view_file<T>(
    vault_path: &str,
    filename: &str,
    action: impl FnOnce(&WriteScope, &Path) -> Result<T, String>,
) -> Result<T, String> {
    with_boundary(Some(vault_path), |boundary| {
        with_worktree_mutation(&[&boundary.canonical_root], || {
            validate_view_filename(filename)?;
            let scope = WriteScope::new(&boundary.canonical_root)?;
            let views = scope.resolve(&boundary.requested_root().join("views"))?;
            let target = views.join(filename);
            if scope.resolve(&target)? != target {
                return Err("ineligible".into());
            }
            match target.symlink_metadata() {
                Ok(metadata) if !metadata.is_file() => return Err("ineligible".into()),
                Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                    return Err("unavailable".into());
                }
                _ => (),
            }
            action(&scope, &target)
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault_list::{VaultEntry, VaultList};

    #[test]
    fn registered_vault_roots_skip_unavailable_vaults() {
        let available = tempfile::TempDir::new().unwrap();
        let missing = available.path().join("missing-vault");
        let list = VaultList {
            vaults: vec![
                VaultEntry {
                    label: "Missing".to_string(),
                    path: missing.to_string_lossy().to_string(),
                    ..Default::default()
                },
                VaultEntry {
                    label: "Available".to_string(),
                    path: available.path().to_string_lossy().to_string(),
                    ..Default::default()
                },
            ],
            active_vault: None,
            default_workspace_path: None,
            hidden_defaults: vec![],
        };

        let roots = registered_vault_roots(&list);

        assert!(roots
            .iter()
            .any(|root| root.canonical == available.path().canonicalize().unwrap()));
        assert!(roots.iter().all(|root| root.canonical != missing));
    }

    #[test]
    fn registered_vault_roots_include_hidden_default_vaults() {
        let hidden = tempfile::TempDir::new().unwrap();
        let list = VaultList {
            vaults: Vec::new(),
            active_vault: None,
            default_workspace_path: None,
            hidden_defaults: vec![hidden.path().to_string_lossy().to_string()],
        };

        let roots = registered_vault_roots(&list);

        assert!(roots
            .iter()
            .any(|root| root.canonical == hidden.path().canonicalize().unwrap()));
    }
    #[test]
    fn explicit_root_requires_registration_even_with_no_active_selection() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_str().unwrap();
        let list = VaultList::default();
        assert_eq!(
            VaultBoundary::from_registry(Some(root), &list).unwrap_err(),
            ACTIVE_VAULT_MISMATCH_ERROR
        );
        let list = VaultList {
            hidden_defaults: vec![root.into()],
            ..list
        };
        assert!(VaultBoundary::from_registry(Some(root), &list).is_ok());
    }

    #[cfg(unix)]
    #[test]
    fn named_view_candidate_requires_both_registered_owners_and_a_scoped_tab() {
        let a = tempfile::tempdir().unwrap();
        let b = tempfile::tempdir().unwrap();
        let alias_dir = tempfile::tempdir().unwrap();
        let alias = alias_dir.path().join("b-alias");
        std::os::unix::fs::symlink(b.path(), &alias).unwrap();
        let a_root = a.path().to_str().unwrap();
        let b_root = b.path().to_str().unwrap();
        let alias_root = alias.to_str().unwrap();
        std::fs::create_dir(b.path().join("views")).unwrap();
        let board = b.path().join("views/board.yml");
        std::fs::write(&board, "name: Board").unwrap();
        std::fs::write(a.path().join("ordinary.txt"), "ordinary").unwrap();
        std::fs::write(b.path().join("board.yml"), "homonym").unwrap();
        std::os::unix::fs::symlink(&board, b.path().join("alias.txt")).unwrap();
        let registry = VaultList {
            hidden_defaults: vec![a_root.into(), b_root.into()],
            ..Default::default()
        };
        let matches = |candidate_owner, path| {
            NamedViewCandidate {
                owner: b_root,
                candidate_owner,
                path,
                filename: "board.yml",
            }
            .matches(&registry)
        };
        assert_eq!(matches(a_root, "ordinary.txt"), Ok(false));
        assert_eq!(matches(alias_root, "alias.txt"), Ok(true));
        assert_eq!(matches(alias_root, "board.yml"), Ok(false));
        assert!(matches(a_root, board.to_str().unwrap()).is_err());
        let foreign_leaf = b.path().join("cross-link.txt");
        std::os::unix::fs::symlink(a.path().join("ordinary.txt"), &foreign_leaf).unwrap();
        assert!(matches(a_root, foreign_leaf.to_str().unwrap()).is_err());
        let unregistered = VaultList {
            hidden_defaults: vec![b_root.into()],
            ..Default::default()
        };
        assert!(NamedViewCandidate {
            owner: b_root,
            candidate_owner: a_root,
            path: "ordinary.txt",
            filename: "board.yml",
        }
        .matches(&unregistered)
        .is_err());
    }

    #[cfg(unix)]
    #[test]
    fn unresolved_link_is_never_a_candidate_for_creation_or_view_update() {
        let dir = tempfile::tempdir().unwrap();
        let views = dir.path().join("views");
        std::fs::create_dir(&views).unwrap();
        std::os::unix::fs::symlink(dir.path().join("absent"), views.join("a.yml")).unwrap();
        let boundary = VaultBoundary::from_request(dir.path().to_str()).unwrap();
        assert!(boundary.child_path("views/a.yml").is_err());
        assert!(boundary.validate_writable_path("views/a.yml").is_err());
    }
}
