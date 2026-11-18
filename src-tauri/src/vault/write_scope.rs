use std::ffi::OsString;
use std::path::{Path, PathBuf};

pub(crate) struct WriteScope {
    root: PathBuf,
    nested: Vec<PathBuf>,
}

#[cfg(not(test))]
fn configured_roots(_root: &Path) -> Result<Vec<PathBuf>, String> {
    let list = crate::vault_list::load_vault_list().map_err(|_| "unavailable")?;
    Ok(crate::vault_list::configured_vault_root_paths(&list)
        .iter()
        .filter_map(|p| {
            Path::new(crate::commands::expand_tilde(p).as_ref())
                .canonicalize()
                .ok()
        })
        .collect())
}

#[cfg(test)]
fn configured_roots(root: &Path) -> Result<Vec<PathBuf>, String> {
    // Native tests use only their explicitly supplied disposable vaults.
    Ok(vec![root.canonicalize().map_err(|_| "unavailable")?])
}

impl WriteScope {
    pub(crate) fn new(root: &Path) -> Result<Self, String> {
        let root = root.canonicalize().map_err(|_| "unavailable")?;
        let registered = configured_roots(&root)?;
        Ok(Self::with_nested(root, registered))
    }

    pub(crate) fn registered(root: &Path) -> Result<Self, String> {
        Self::from_registered(root, configured_roots(root)?)
    }

    pub(crate) fn from_registered(root: &Path, registered: Vec<PathBuf>) -> Result<Self, String> {
        let root = root.canonicalize().map_err(|_| "unavailable")?;
        if !registered.contains(&root) {
            return Err("ineligible".into());
        }
        Ok(Self::with_nested(root, registered))
    }

    fn with_nested(root: PathBuf, registered: Vec<PathBuf>) -> Self {
        let nested = registered
            .into_iter()
            .filter(|p| p != &root && p.starts_with(&root))
            .collect();
        Self { root, nested }
    }

    pub(crate) fn root(&self) -> &Path {
        &self.root
    }

    fn contains_directory(&self, dir: &Path) -> bool {
        if dir.file_name().is_some_and(|name| name == ".git")
            || self.nested.iter().any(|other| dir == other)
        {
            return false;
        }
        matches!(dir.join(".git").symlink_metadata(), Err(e) if e.kind() == std::io::ErrorKind::NotFound)
    }

    pub(crate) fn validate(&self, path: &Path) -> Result<(), String> {
        self.resolve(path).map(|_| ())
    }

    pub(crate) fn resolve(&self, path: &Path) -> Result<PathBuf, String> {
        let resolved = canonical_candidate(path)?;
        if !resolved.starts_with(&self.root) {
            return Err("ineligible".into());
        }
        for dir in resolved.ancestors().take_while(|dir| *dir != self.root) {
            if dir.is_dir() && !self.contains_directory(dir) {
                return Err("ineligible".into());
            }
        }
        Ok(resolved)
    }

    fn visit(&self, entry: &walkdir::DirEntry) -> bool {
        if entry.depth() == 0 || !entry.file_type().is_dir() {
            return true;
        }
        entry.file_name() != ".git"
            && entry
                .path()
                .canonicalize()
                .is_ok_and(|path| self.contains_directory(&path))
    }

    pub(crate) fn files<'a>(
        &'a self,
        start: &'a Path,
    ) -> impl Iterator<Item = walkdir::DirEntry> + 'a {
        walkdir::WalkDir::new(start)
            .follow_links(false)
            .into_iter()
            .filter_entry(|entry| self.visit(entry))
            .filter_map(Result::ok)
            .filter(|entry| entry.file_type().is_file())
    }

    pub(crate) fn validate_tree(&self, target: &Path) -> Result<(), String> {
        self.validate(target)?;
        for entry in walkdir::WalkDir::new(target).follow_links(false) {
            let entry = entry.map_err(|_| "unavailable")?;
            if entry.file_type().is_dir() {
                self.validate(entry.path())?;
            }
        }
        Ok(())
    }
}

pub(crate) fn canonical_candidate(path: &Path) -> Result<PathBuf, String> {
    let (ancestor, tail) = find_existing_ancestor(path)?;
    Ok(tail
        .into_iter()
        .fold(ancestor, |current, segment| current.join(segment)))
}

fn find_existing_ancestor(path: &Path) -> Result<(PathBuf, Vec<OsString>), String> {
    let mut current = path;
    let mut tail = Vec::new();

    loop {
        match current.symlink_metadata() {
            Ok(_) => {
                let canonical = current
                    .canonicalize()
                    .map_err(|_| "ineligible".to_string())?;
                tail.reverse();
                return Ok((canonical, tail));
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => (),
            Err(_) => return Err("unavailable".into()),
        }

        let file_name = current
            .file_name()
            .ok_or_else(|| "ineligible".to_string())?;
        tail.push(file_name.to_os_string());
        current = current.parent().ok_or_else(|| "ineligible".to_string())?;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn outer_gitless_vault_cannot_mutate_nested_registered_root() {
        let dir = tempfile::tempdir().unwrap();
        let nested = dir.path().join("child");
        std::fs::create_dir(&nested).unwrap();
        let scope = WriteScope {
            root: dir.path().canonicalize().unwrap(),
            nested: vec![nested.canonicalize().unwrap()],
        };
        assert_eq!(
            scope.validate(&nested.join("note.md")),
            Err("ineligible".into())
        );
        assert!(scope.validate_tree(dir.path()).is_err());
    }
}
