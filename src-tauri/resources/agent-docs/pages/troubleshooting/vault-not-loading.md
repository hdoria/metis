# Vault won't open

Generated from `site/troubleshooting/vault-not-loading.md` for the docs route `/troubleshooting/vault-not-loading`.

# Vault won't open

Start from the symptom you actually have. The failures below look alike from the outside and have nothing in common underneath.

## "Vault not found" on launch

The status bar says `Vault not found: {path}`, or the welcome screen says "Choose a vault to start. If you had a vault here before, the folder may have moved or been deleted."

Métis remembers vaults by path. Rename `~/Documents/sumi` to `~/Documents/sumi-advocacia` and the old entry points at nothing.

Check the path exists and is a folder. The scanner is blunt about both cases: `Vault path does not exist: {path}` and `Vault path is not a directory: {path}`. If the folder moved, open it again from the vault menu and remove the stale entry with **Remove vault**, which only drops it from Métis's list and never deletes files.

Métis also needs read access to the folder. If the path exists in Finder but Métis reports it as unavailable, grant the app access to that location and try again.

## The vault opens but notes are missing

Two filters are doing this, and both are working as designed.

Files and folders whose names start with `.` are never scanned. A note saved as `.aurora-notes.md` does not exist as far as Métis is concerned.

Files ignored by Git are hidden by default. **Hide files and folders ignored by Git** is on out of the box, described as "Keeps generated and local-only vault files out of notes, search, quick open, and folders." If a whole folder went missing from the note list, check your `.gitignore` first. Run **Toggle Gitignored Files Visibility** from the command palette to see them again.

## The vault opens but dates and history are wrong

Note dates come from Git. Métis reads the author date of the oldest commit touching a file as the created date and the newest as the modified date. Files with no commit yet fall back to filesystem metadata, which is why a freshly captured note can look older or newer than you expect until it is committed.

If the repository itself is mid-operation, Git answers nothing useful and the dates go blank. Check it from a terminal:

```bash
cd ~/Documents/sumi
git status
```

Finish or abort an interrupted merge or rebase, then reload.

## Recovery, in order

1. **Reload Vault** from the command palette. This rescans the filesystem and rebuilds the derived index.
2. **Repair Vault**, when config files look wrong. It restores a missing `AGENTS.md`, recreates `type.md` and `note.md` if they are gone, migrates any old `is_a` frontmatter to `type`, and makes sure the vault has a `.gitignore`. It answers "Vault repaired".
3. Delete the cache entry. The derived index lives in `~/.metis/cache`, one JSON file per vault named after a hash of its path. Removing the whole folder is safe: it is rebuilt from your files on the next open, and no note content lives there.
4. Open a small throwaway folder as a vault. If that one loads, look for the cause inside the original vault.