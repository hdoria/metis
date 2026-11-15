# Notes

Generated from `site/concepts/notes.md` for the docs route `/concepts/notes`.

# Notes

Each note is one `.md` file. Structured facts go in YAML frontmatter at the top, thinking goes in Markdown below. Here is a matter note from the Sumi Advocacia vault:

```md
---
type: Project
status: Active
belongs_to:
  - "[[area-litigation]]"
related_to:
  - "[[person-caio-mendes]]"
url: https://pje.trt2.jus.br/
---

# Padaria Aurora labor claim

Former delivery driver, claim filed 2026-02. Caio owns the deadline calendar
for this one. Defense argument hangs on the timesheet exports.
```

## The filename is the identity

On disk that note is `project-aurora-labor-defense.md`, and the filename is what everything else holds on to. Git tracks it. Wikilinks resolve against it. Editing the heading leaves it alone. Keep filenames lowercase and boring. When you do rename one from Métis, it rewrites the matching wikilinks in the other Markdown files of the vault, and a rename done in Finder gets no such help.

The breadcrumb bar shows the filename with two actions. **Rename filename** takes any new name. **Rename the file to match the title** copies the current heading into the filename when the heading has become the better name.

A brand-new untitled note is the exception: it renames itself from its first H1 once that heading holds real text. Settings → **Titles & Filenames** → **Auto-rename untitled notes from first H1** turns that off.

## The title is what you read

The filename can stay `project-aurora-labor-defense.md` while every list says *Padaria Aurora labor claim*. Métis picks the display title from the first source that answers:

1. An H1 on the first non-empty line after the frontmatter.
2. A `title:` field in frontmatter. Older vaults use it and Métis still reads it; new notes do not need it.
3. The filename, hyphens turned into spaces and each word capitalized, so *Project Aurora Labor Defense*.

You see that title in tabs and window titles, the note list, search, the relationship pickers and the `[[` autocomplete.

## Links

Type `[[` in the body or in a frontmatter value and autocomplete opens. A link resolves by filename stem, by title, or by anything in the target's `aliases` list. `[[project-lins-estate|the Lins inventory]]` shows your own words in the sentence.

Where the link sits changes what it means. In the body it is a reference inside your prose. In frontmatter it is a relationship that navigation and filters use, covered in [Relationships](/concepts/relationships).

## Sheet notes

Add `_display: sheet` to the frontmatter and the note opens as a grid, with its cells kept in the body. `type` still applies, so *Sumi caseload plan* can stay a plain `Note` that happens to render as a spreadsheet. More in [Spreadsheets](/concepts/spreadsheets).