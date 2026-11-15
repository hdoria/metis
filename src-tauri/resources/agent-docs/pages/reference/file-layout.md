# Files on disk

Generated from `site/reference/file-layout.md` for the docs route `/reference/file-layout`.

# Files on disk

A vault is a folder. Notes are Markdown files in it, at any depth, and the scanner walks the whole tree. Nothing in the app depends on where a note sits, so you can organize by folder, by type or not at all.

Sumi Advocacia's vault, mostly flat on purpose:

```txt
~/Documents/sumi/
  project-aurora-labor-defense.md
  project-vale-norte-contract.md
  project-lins-estate.md
  person-helena-sumi.md
  person-caio-mendes.md
  weekly-deadline-review.md
  sumi-caseload-plan.md
  project.md
  person.md
  matters/
    aurora-hearing-notes.md
  attachments/
    aurora-complaint.pdf
    office-floor-plan.png
  views/
    open-matters.yml
```

## Folders

New notes land in the vault root, unless you create one from inside a folder in the tree, in which case they land there. A new untitled note takes its filename from its first H1, slugged. After that the filename only changes when you rename it ([Notes](/concepts/notes)).

Two folder names mean something:

| Folder | What it holds |
| --- | --- |
| `views/` | Saved views, one `.yml` file each. See [View filters](view-filters.md). |
| `attachments/` | Where pasted and uploaded images go. Created on demand. |

A folder named `type/` is kept out of the folder tree, which is why older vaults that stored type definitions there still look tidy. New type notes go in the root.

Hidden folders are skipped: anything starting with a dot, which covers `.git`, and dotfiles are ignored too.

## Notes that are not plain notes

Two files in the Sumi tree above are Markdown and still behave differently from a note. `person.md` holds `type: Type`, which makes it the definition of the Person type. `sumi-caseload-plan.md` carries `_display: sheet`, so its CSV body opens as a grid ([Spreadsheet file format](spreadsheet-format.md)). A whiteboard would be a note too, its board stored as a fenced `tldraw` block, which is why boards sit with the notes and stay out of `attachments/`.

The PDF and the PNG are just files. The scanner indexes every visible file and the folder tree shows them where they are. **All Notes** lists them only if you turn on **Show PDFs**, **Show Images** or **Show Unsupported Files** under **All Notes visibility**; all three start off.

## Git and the cache

Creating a new vault initializes a Git repository in it. Opening a folder that has none works, and the app offers to set one up, but the history, dates and sync features need the repo.

The cache lives outside the vault, at `~/.metis/cache`, one JSON file per vault. Nothing in it is source of truth: delete it and the next scan rebuilds it. Set `METIS_CACHE_DIR` to put it somewhere else.

Deleting a note deletes the file. There is no trash folder in the vault, so what gets a note back is **Restore Deleted Note**, which recovers it from Git. To take a note out of the way without deleting it, use **Archive Note**: it sets `_archived: true` and leaves the file where it is.