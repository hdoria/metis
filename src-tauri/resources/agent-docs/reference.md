# Contributing

Generated from `site/reference/contribute.md` for the docs route `/reference/contribute`.

# Contributing

Everything happens on GitHub, at [hdoria/metis](https://github.com/hdoria/metis). Read [CONTRIBUTING.md](https://github.com/hdoria/metis/blob/main/CONTRIBUTING.md) before your first pull request.

## Bugs

Open an [issue](https://github.com/hdoria/metis/issues) and paste the diagnostics bundle (below) first, since it already carries the build, platform and recent errors. Then write the shortest sequence of clicks that breaks it on your machine. "Saving is broken" gives me nothing to run. A report shaped like "open this note, type this, press that, see this" gets fixed.

## Feature requests

Also [issues](https://github.com/hdoria/metis/issues). Search first and add to an existing thread when one fits, since two half-arguments in one place beat two separate threads.

## Code

Fork, branch, open a [pull request](https://github.com/hdoria/metis/pulls). Keep it to one logical change: a PR that fixes the Git status bar and renames twelve files at the same time is very hard to review.

Before you push, run `pnpm lint`, `pnpm build` and the tests that cover what you touched. Native changes need the Rust checks, mobile changes need the mobile checks. Say in the PR which ones you ran and what came back.

## The diagnostics bundle

Open **Contribute** from the command palette, then **Copy Diagnostics**. It copies plain text to the clipboard:

- the build number and release channel
- the runtime, the platform string and the user agent
- up to eight recent `console.error` and `console.warn` lines

File paths and token-like strings are redacted, and the lines are truncated before they ever reach the clipboard. Nothing is uploaded: the bundle goes to your clipboard and stays there until you paste it. Read it before pasting anyway, because vault and note names can show up in an error message.

When the clipboard is unavailable the dialog says so and keeps the GitHub links working.

---

# Editing these docs

Generated from `site/reference/docs-maintenance.md` for the docs route `/reference/docs-maintenance`.

# Editing these docs

The docs live in `site/`, inside the app repo, so a behavior change and its documentation travel in the same commit. One folder per section: `start/`, `concepts/`, `guides/`, `templates/`, `reference/`, `troubleshooting/`. The sidebar is `site/.vitepress/config.ts`, and a new page only shows up once you add it there.

## Commands

```sh
pnpm docs:dev    # local preview on 127.0.0.1
pnpm docs:build  # pnpm agent-docs, then vitepress build site
```

`pnpm agent-docs` runs `scripts/build-agent-docs.mjs`, which turns `site/` into the bundled copy at `src-tauri/resources/agent-docs/`. That copy is what the in-app AI agent reads, so a docs page you never build is a page the agent cannot see. `docs:build` runs it for you.

## What to update when

| You changed | Update |
| --- | --- |
| A frontmatter key or a vault file the app writes | [Frontmatter keys](frontmatter-fields.md), [Files on disk](file-layout.md) |
| A keybinding or a command | [Keyboard shortcuts](keyboard-shortcuts.md) |
| The view filter parser or evaluator | [View filters](view-filters.md) |
| The release pipeline or the updater | [Releases and updates](release-channels.md) |
| A build target or its prerequisites | [Platforms](supported-platforms.md) |
| A new failure mode a user can hit | a page under `troubleshooting/` |

## Writing rules

Reference pages state facts that someone can check against the code. If you cannot point at the line that implements a sentence, delete the sentence.

Use the exact UI label in **bold** when you name something a user clicks, copied from `src/lib/locales/en.json`. Keep links relative, such as `release-channels.md`, so VitePress and the bundled agent copy both resolve them.

One `# H1` per page. Write the actual command, path or key combination.

---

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

---

# Frontmatter keys

Generated from `site/reference/frontmatter-fields.md` for the docs route `/reference/frontmatter-fields`.

# Frontmatter keys

Frontmatter is ordinary YAML at the top of the note. No schema is enforced: a note with no frontmatter at all is a valid note. The keys below are the ones the app reads. Everything else becomes a custom property, which is where most of your fields will live.

Key matching is case-insensitive and spaces count as underscores, so `Sidebar Label` and `_sidebar_label` reach the same field.

```yaml
---
type: Project
status: Active
belongs_to: "[[person-helena-sumi]]"
has:
  - "[[person-caio-mendes]]"
court: 3ª Vara do Trabalho de São Paulo
deadline: 2026-03-18
_icon: scales
_color: blue
---
```

The body of that note starts with its title as a level-one heading, which is where the note's title comes from.

## Content keys

| Key | Meaning |
| --- | --- |
| `type` | The note's type. `is_a` is accepted as a synonym. The value `Type` marks the note as a type definition. |
| `status` | Lifecycle value, free text. On a type note it is the default status for new notes of that type. |
| `title` | Title override. |
| `aliases` | Other names for the note. |
| `belongs_to` | Parent relationship. |
| `related_to` | Lateral relationship. |
| `has` | Contained relationship. Any key starting with `has_` counts as one too. |

A relationship is any of those keys holding wikilinks, and that works on custom keys as well: `lead_lawyer: "[[person-rafael-okada]]"` counts as a relationship. That is how the sidebar, backlinks and view filters see connections.

Dates and URLs are plain custom properties. A property whose name is `date`, `deadline`, `due`, `start`, `end` or `scheduled` gets a date editor, and a value that looks like a URL gets a link editor, but neither name is reserved.

Creation and modification dates are not frontmatter. They come from Git history, falling back to the file timestamps.

## System keys

Keys starting with `_` belong to the app. They stay plain YAML, so raw mode can read and fix them, and they are hidden from the Properties panel.

| Key | Meaning |
| --- | --- |
| `_display` | `text` or `sheet`. Omit for a normal note. The legacy `_format` is still read. |
| `_width` | `normal` or `wide`. Any other value is ignored. |
| `_icon` | An emoji, a Phosphor icon name in kebab-case, or an `https` image URL. An unknown name shows no icon. A bare `icon` key is read and rewritten as `_icon`. |
| `_color` | Accent color. Read from `color` as well. |
| `_favorite` | Boolean. The star. |
| `_favorite_index` | Integer, the order of favorites. |
| `_organized` | Boolean. What the Inbox checks and what **Toggle Organized** writes. |
| `_archived` | Boolean. Archiving sets this, and nothing is moved or deleted. |
| `_order` | Integer. Order of a type in the sidebar. |
| `_sidebar_label` | Sidebar label for a type. |
| `_sort` | Default note-list sort for a type. |
| `_list_properties_display` | List of property names shown as chips in the note list for that type. |
| `_pinned_properties` | Reserved system key. Hidden from the Properties panel like the rest. |
| `_sheet` | Sheet presentation: `show_grid_lines`, `frozen_rows`, `frozen_columns`, plus `columns`, `rows` and `cells` sections. |

Everything nested below a system key is private to its feature too. The sheet editor keeps a cell's number format at a path like `_sheet.cells.C2.num_fmt`, and the Properties panel never lists it.

A few non-underscore keys are also reserved and stay out of the property list: `status`, `template`, `view`, `visible` and `aliases`.

## Custom properties

Anything else is yours. Sumi Advocacia puts `court`, `opposing_counsel` and `fee_arrangement` on matter notes, and `oab_number` on the people. Pin the ones you look at most through the note list and the type's `_list_properties_display`, and the rest stay in the Properties panel.

---

# Keyboard shortcuts

Generated from `site/reference/keyboard-shortcuts.md` for the docs route `/reference/keyboard-shortcuts`.

# Keyboard shortcuts

`Cmd` on macOS, `Ctrl` on Windows and Linux. The app shortcuts come from one manifest that feeds both the renderer and the native menu, so what the menu shows and what the key does cannot drift apart.

While a text field has focus, Undo, Redo, Go Back, Go Forward and Delete Note are left to the field. **Find in Note** only fires inside the editor. In the web build the browser keeps most single-modifier keys, so New Note, Quick Open and the three layouts move to `Cmd+Alt+N`, `Cmd+Alt+P` and `Cmd+Alt+1` through `3`.

## Files and notes

| Keys | Action |
| --- | --- |
| `Cmd+N` | **New Note** |
| `Cmd+P` or `Cmd+O` | **Quick Open** |
| `Cmd+S` | **Save**, flushing the pending autosave right away |
| `Cmd+D` | **Add to Favorites** or **Remove from Favorites** |
| `Cmd+E` | **Toggle Organized** on the current note |
| `Cmd+Backspace` or `Cmd+Delete` | **Delete Note** |
| `Cmd+Shift+O` | **Open in New Window** |
| `Cmd+,` | **Open Settings** |

## Finding and moving around

| Keys | Action |
| --- | --- |
| `Cmd+K` | **Command Palette**. With text selected in the rich editor it opens the link tool instead |
| `Cmd+F` | **Find in Note**, or list search when the note list has focus |
| `Cmd+Shift+F` | **Find in Vault** |
| `Cmd+Left` | **Go Back** |
| `Cmd+Right` | **Go Forward** |
| `Cmd+Alt+Up` / `Cmd+Alt+Down` | Previous or next note in the current list |

## Layout and view

| Keys | Action |
| --- | --- |
| `Cmd+1` | **Editor Only** |
| `Cmd+2` | **Editor + Note List** |
| `Cmd+3` | **All Panels** |
| `Cmd+Shift+I` | **Toggle Properties Panel** |
| `Cmd+Shift+T` | **Toggle Table of Contents** |
| `Cmd+Shift+L` | **Toggle AI Panel** |
| `Cmd+\` | **Toggle Raw Editor** |
| `Cmd+=` | **Zoom In** |
| `Cmd+-` | **Zoom Out** |
| `Cmd+0` | **Actual Size** |

## Editing

| Keys | Action |
| --- | --- |
| `Cmd+Z` | **Undo** |
| `Cmd+Shift+Z`, or `Ctrl+Y` off macOS | **Redo** |
| `Cmd+Shift+V` | **Paste without Formatting** |
| `Cmd+T` | Turn the current block into a todo, or back into a paragraph |
| `Cmd+Shift+M` | Toggle the Markdown highlight on the selection |
| `Cmd+Shift+Backquote` | Turn the current block into a code block |
| ` ``` ` plus a language, then `Enter` | Same, as you type |
| `Tab` / `Shift+Tab` | Nest or unnest the current list item |
| `Cmd+click` | Follow a link or a wikilink |

## Block selection

Press `Esc` in the rich editor to select the block you are in. These keys work while that selection is active, and `Enter` puts you back in the text.

| Keys | Action |
| --- | --- |
| `Esc` | Select the current block, then clear the selection |
| `Enter` | Return to editing the last selected block |
| `Up` / `Down` | Move the selection |
| `Shift+Up` / `Shift+Down` | Extend the selection |
| `Cmd+Shift+Up` / `Cmd+Shift+Down` | Move the selected blocks |
| `Cmd+Enter` | Collapse or expand a selected heading |
| `Backspace` | Delete the selected blocks |
| `Cmd+B`, `Cmd+I`, `Cmd+U`, `Cmd+E`, `Cmd+Shift+X` | Bold, italic, underline, inline code, strikethrough |
| `Cmd+C`, `Cmd+X`, `Cmd+V` | Copy, cut, paste blocks |

## Spreadsheets

In a sheet note, `Cmd+S` saves and `Esc` gives the keyboard back to the app. `Enter`, `Tab` and the arrow keys commit a cell and move on, with `Shift` reversing the direction. `Cmd` plus an arrow jumps to the edge of the data, and `F2` edits the active cell.

Whiteboards have no shortcuts of their own beyond `Esc` to leave a dialog or fullscreen. The rest belongs to tldraw.

## Multi-select in the note list

`Shift+click` selects a range of notes, then `Cmd+E` organizes them and `Cmd+Backspace` deletes them all. `Cmd+A` selects every visible note and `Esc` clears the selection. `Cmd+click` opens the neighborhood of a note, and `Cmd+Shift+click` opens it in a new window.

Many commands have no shortcut at all: **Archive Note**, **Export PDF**, **Restore Deleted Note**, **Toggle Backlinks**, **New Type** and every vault command. Run them from `Cmd+K`, which is also the fastest way to see the current command set.

---

# Releases and updates

Generated from `site/reference/release-channels.md` for the docs route `/reference/release-channels`.

# Releases and updates

Versions are plain SemVer, starting at `v0.1.0`. The tag has to match `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, so a build never claims a version its source does not carry.

## What the release pipeline produces

One target: Apple Silicon macOS 11 or later. The build is signed, notarized and stapled, and the disk image is verified after being mounted. It lands on a **draft** GitHub release together with a signed updater archive, its signature, `latest.json`, a manifest and `SHA256SUMS`.

Drafts are invisible to the update endpoint. Publishing the release is the act that ships an update, which is exactly the point: a build can be finished and verified without anyone's app moving.

Linux, Windows and Intel macOS builds are not produced by that pipeline, so they get no automatic updates. Their update check stops before any network request and the app says **Automatic updates are not configured for this build.** A Linux install from a system package reports that the package manager owns the upgrade.

## How an installed copy checks

The app asks `https://metisapp.com.br/updates/stable/latest.json` three seconds after launch, and again whenever you click the build label in the status bar or run **Check for Updates** from the command palette. That URL redirects to the newest published, non-prerelease GitHub release. Until a release is published it answers 404: automatic checks stay quiet about it, a manual check tells you it failed.

Every download is verified against the public key compiled into the app before it is installed. A file that does not match that key is not installed, whatever the server says. Only the main window checks, offers and installs; background checks never interrupt a manual check or a restart you already agreed to.

Turn the background check off in Settings with **Check for updates automatically**.

## The channel setting

Settings has a **Release channel** option, **Stable** or **Alpha**. Stable is the path described above. Alpha currently receives the same releases as Stable, because a separate alpha feed is not published yet. Leave it on **Stable**.

## Public downloads

There is no public download yet. The whiteboard uses tldraw under an evaluation license, and binary distribution waits on a continued license. Draft release assets are visible only to people with write access on [the repository](https://github.com/hdoria/metis).

Mobile over-the-air updates are off unless an Expo project of our own is configured, and the mobile build reports that plainly.

---

# Spreadsheet File Format

Generated from `site/reference/spreadsheet-format.md` for the docs route `/reference/spreadsheet-format`.

# Spreadsheet File Format

A sheet note is a Markdown file: frontmatter, then a CSV body. The grid is never wrapped in a fence or a Markdown table, and nothing binary goes in the file. Editing workflow: [Use Spreadsheets](/guides/use-spreadsheets). Formulas: [Spreadsheet Formulas](/reference/spreadsheet-functions).

## Example: Sumi caseload plan

```md
---
type: Project
_display: sheet
status: Active
tags:
  - billing
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 260
    C:
      width: 120
  cells:
    A4:
      bold: true
    E4:
      num_fmt: "0.00%"
      fill_color: "#fff4d6"
---
Matter,Hours 26q1,Fees 26q1,Target,On target
[[project-aurora-labor-defense]],142,86000,90000,=C2/D2
[[project-vale-norte-contract]],98,61000,70000,=C3/D3
Total,=SUM(B2:B3),=SUM(C2:C3),=SUM(D2:D3),=C4/D4
```

Each matter row starts with a wikilink, the middle columns are plain numbers, and the last column divides fees by target. The bold total label, the highlighted percentage and the wider columns live in `_sheet`; the CSV only knows values.

## Body

Each line is a row and each comma starts a new cell. Both `\n` and `\r\n` parse, and Métis keeps whichever terminator the file already had.

Quoting follows CSV. A cell gets double quotes when it contains a comma, a double quote, a line break, or whitespace at either end, and a quote inside a quoted cell is doubled. On save, empty rows at the end of the file and empty cells at the end of a row are dropped.

An input that starts with `=` is a formula. Anything else is stored as typed.

## What makes it a sheet

The note opens as a grid when `_display` is `sheet`, compared after trimming and ignoring case. Any other value, or no key, gives a text note. Older files may say `_format: sheet`, which still works; if both keys are present, `_display` decides. A binary file never opens as a sheet, whatever its frontmatter claims.

The rest of the frontmatter behaves as on any note. `type`, `status`, `date`, `tags`, `url`, `belongs_to` and your own properties keep their meaning ([Frontmatter Fields](/reference/frontmatter-fields)). `_sheet` is a system key: hidden from the Properties panel, visible in the raw editor.

## Vault references inside formulas

A formula can reach outside its own grid with a wikilink followed by a dot. The link resolves the way any Métis link does (filename, path, or title when only one note has it), and what follows the dot decides what gets read:

| Form | Reads |
| --- | --- |
| `[[project-lins-estate]].status` | A scalar frontmatter value. More dots walk into nested keys. |
| `[[partners-meeting-2026-03-02]].3` | Line 3 of the note body, counted from 1 after the frontmatter. |
| `[[sumi-fee-schedule]].C4` | A cell in another sheet note. `$` pins the column or row. |

A single segment that looks like an A1 address is always read as a cell. Property references see frontmatter only, so `title` and `path` work in [Vault Expressions](/reference/vault-expressions) and fail here.

Chains resolve four levels deep. Past that depth, and for a cycle, a missing or ambiguous note, a missing property or a value that is a list or map, the cell shows `#N/A`.

## The `_sheet` block

### Whole grid

| Key | Value |
| --- | --- |
| `frozen_rows` | Integer, 0 or more. Rows that stay at the top while scrolling. |
| `frozen_columns` | Integer, 0 or more. Columns that stay at the left. |
| `show_grid_lines` | Boolean. |

### Column and row sizes

`columns.<letter>.width` sets a column width (`columns.A.width: 220`). `rows."<number>".height` sets a row height, with the one-based row number quoted as a YAML string.

### Cells

Cell entries sit under `cells`, keyed by address (`C2`, `E14`, `AB7`):

| Key | Value |
| --- | --- |
| `bold`, `italic`, `underline`, `strike` | Boolean. |
| `font_size` | Number. |
| `font_color`, `fill_color` | String. |
| `horizontal_align`, `vertical_align` | String, set by hand. |
| `wrap_text` | Boolean. |
| `border_top`, `border_right`, `border_bottom`, `border_left` | String: a style, then optionally a space and a color, as in `"thin #d0d7de"`. |
| `num_fmt` | String. A spreadsheet number format code. |

A value of the wrong type is skipped. Write `bold: "yes"` and the next save drops it.

Métis writes the block in a fixed order: grid keys, columns by index, rows by number, cells by row then column. A sheet with no presentation state gets no `_sheet` key.

### Number formats

The cell's right-click menu writes four codes, and **Auto** deletes the code:

| Menu item | `num_fmt` |
| --- | --- |
| **Percentage** | `0.00%` |
| **Number** | `#,##0.00` |
| **Currency (EUR)** | `"€"#,##0.00` |
| **Currency (USD)** | `"$"#,##0.00` |

For any other code, `#,##0` or `yyyy-mm-dd` for example, edit `_sheet` by hand. The code only affects display. The CSV keeps the raw input.

### Styles that arrive as Markdown

A literal cell written with Markdown emphasis is unwrapped on import and the emphasis moves into `_sheet`:

| Cell text | Stored value | Style |
| --- | --- | --- |
| `~~Withdrawn~~` | `Withdrawn` | strike |
| `**Subtotal**` or `__Subtotal__` | `Subtotal` | bold |
| `*Projected*` or `_Projected_` | `Projected` | italic |
| `***Subtotal***` | `Subtotal` | bold and italic |

Formulas and empty wrappers stay as they are. After the next save, the body has the bare text and `_sheet` has the style.

## Writing sheet files from code

The safe minimum is to change cells in the CSV body and leave the frontmatter as it is. Use a real CSV reader and writer, quote any cell that gains a comma, a quote, a newline or edge whitespace, and write formulas back as formulas, vault references included. If you do touch frontmatter, keep the `---` lines and `_display: sheet`, and only edit `_sheet` keys listed above. A second table is a second sheet note, because one file holds one grid.

---

# Spreadsheet Formulas

Generated from `site/reference/spreadsheet-functions.md` for the docs route `/reference/spreadsheet-functions`.

# Spreadsheet Formulas

A cell input that starts with `=` is a formula. IronCalc evaluates it. Métis adds the vault reference forms below and the autocomplete catalog; everything else is IronCalc behavior, so check the IronCalc docs when a result surprises you.

The `[[note]].field` targets here also work in `{{...}}` expressions from HTML blocks. See [Vault Expressions](/reference/vault-expressions).

## Syntax in one paragraph

Formulas use the usual spreadsheet grammar: `+ - * / ^` for arithmetic, `&` to join text (`="26q" & 1`), comparisons such as `E4>0.9` inside `IF`, parentheses for precedence, and `C2:C7` for a range in the same sheet. A `$` pins what follows it when the formula is copied: `$C$4` stays fixed, `C$4` keeps its row, `$C4` keeps its column.

## Formulas from the caseload plan

`sumi-caseload-plan.md` has one row per matter: column A names it, B holds hours, C fees billed, D the quarterly target and E the share of target reached. Lívia uses these at the monthly billing close:

| Formula | What it gives her |
| --- | --- |
| `=SUM(C2:C4)` | Fees billed across the three matters. |
| `=C2/SUM($C$2:$C$4)` | One matter's share of the total; copy it down and the range stays put. |
| `=SUM(C2:C4)-SUM(B2:B4)*450` | Fees above a R$ 450 hourly floor. |
| `=IF(D2=0, 0, C2/D2)` | Share of target, without a divide-by-zero on a matter that has none yet. Format the cell `0.00%`. |
| `=IFERROR(C2/B2, 0)` | Effective hourly rate, 0 when no hours are logged. |
| `=IFS(E2>=1, "On target", E2>=0.8, "Close", TRUE, "Behind")` | A label for the partners meeting. |
| `=EOMONTH(TODAY(), 0)` | The close date for this month. |
| `=YEAR(F2) & "q" & ROUNDUP(MONTH(F2)/3, 0)` | The quarter label, `2026q1` style, from a date in F. |
| `=XLOOKUP("Padaria Aurora", A2:A20, C2:C20)` | Aurora's fees, by name. `MATCH`, `INDEX` and `VLOOKUP` work too. |
| `=B2*[[sumi-fee-schedule]].$B$2` | Hours times the rate kept in another sheet note. |
| `=IF([[project-lins-estate]].status="Closed", 0, C4)` | Zero out a matter whose note says it is closed. |

## Vault references

The last two rows above reach outside the grid. A wikilink, a dot, and then one of three things.

**A property name** reads one scalar from that note's frontmatter, and further dots walk nested keys:

```txt
=[[project-lins-estate]].status
=[[person-caio-mendes]].workload.hours_per_week
=[[clients/padaria-aurora.md]].retainer
```

Strings, numbers and booleans come through as literals. A list or map, a missing key, a missing note or a link that matches more than one note gives `#N/A`. A single segment that looks like an A1 address, `B2` for instance, is always read as a cell, so avoid property names in that shape.

**A number** reads one line of the note body, counted from 1 after the frontmatter, commas and all:

```txt
=[[partners-meeting-2026-03-02]].3
```

**An A1 address** reads one cell from another sheet note, and `$` pins column or row exactly as it does inside a sheet:

```txt
=[[sumi-fee-schedule]].C4
=ROUND([[sumi-fee-schedule]].$D$9/12, 2)
```

Cross-note references are single cells. Ranges only work inside one sheet note. The address form splits the target's grid on commas; the line form returns the line untouched.

References that point at other references resolve four levels deep. A deeper chain or a cycle shows `#N/A`.

## Autocomplete

Type two characters of a function name inside a formula and the suggestion list opens. It matches on prefix, in catalog order, and shows at most eight entries. Names with digits and dots work, so `BIN2DEC` and `ERFC.PRECISE` are reachable. Accepting a suggestion inserts the name and an opening parenthesis unless one is already there.

A token ends at `=`, `+`, `-`, `*`, `/`, `^`, `&`, `(`, `,`, `;` or `{`, which is how `=SUM(AVE` still suggests `AVERAGE`.

## The catalog

195 IronCalc functions are in the catalog. Group names below are the labels the suggestion list shows, and the count is how many that group contributes.

| Group | Functions |
| --- | --- |
| Math and trigonometry (28) | `ABS` `ACOS` `ACOSH` `ASIN` `ASINH` `ATAN` `ATAN2` `ATANH` `COS` `COSH` `PI` `POWER` `PRODUCT` `RAND` `RANDBETWEEN` `ROUND` `ROUNDDOWN` `ROUNDUP` `SIN` `SINH` `SQRT` `SQRTPI` `SUBTOTAL` `SUM` `SUMIF` `SUMIFS` `TAN` `TANH` |
| Statistical (14) | `AVERAGE` `AVERAGEA` `AVERAGEIF` `AVERAGEIFS` `COUNT` `COUNTA` `COUNTBLANK` `COUNTIF` `COUNTIFS` `GEOMEAN` `MAX` `MAXIFS` `MIN` `MINIFS` |
| Logical (11) | `AND` `FALSE` `IF` `IFERROR` `IFNA` `IFS` `NOT` `OR` `SWITCH` `TRUE` `XOR` |
| Text (22) | `CONCAT` `CONCATENATE` `EXACT` `FIND` `LEFT` `LEN` `LOWER` `MID` `REPT` `RIGHT` `SEARCH` `SUBSTITUTE` `T` `TEXT` `TEXTAFTER` `TEXTBEFORE` `TEXTJOIN` `TRIM` `UNICODE` `UPPER` `VALUE` `VALUETOTEXT` |
| Date and time (8) | `DATE` `DAY` `EDATE` `EOMONTH` `MONTH` `NOW` `TODAY` `YEAR` |
| Lookup and reference (13) | `CHOOSE` `COLUMN` `COLUMNS` `HLOOKUP` `INDEX` `INDIRECT` `LOOKUP` `MATCH` `OFFSET` `ROW` `ROWS` `VLOOKUP` `XLOOKUP` |
| Information (17) | `ERROR.TYPE` `FORMULATEXT` `ISBLANK` `ISERR` `ISERROR` `ISEVEN` `ISFORMULA` `ISLOGICAL` `ISNA` `ISNONTEXT` `ISNUMBER` `ISODD` `ISREF` `ISTEXT` `NA` `SHEET` `TYPE` |
| Financial (28) | `CUMIPMT` `CUMPRINC` `DB` `DDB` `DOLLARDE` `DOLLARFR` `EFFECT` `FV` `IPMT` `IRR` `ISPMT` `MIRR` `NOMINAL` `NPER` `NPV` `PDURATION` `PMT` `PPMT` `PV` `RATE` `RRI` `SLN` `SYD` `TBILLEQ` `TBILLPRICE` `TBILLYIELD` `XIRR` `XNPV` |
| Engineering (54) | `BESSELI` `BESSELJ` `BESSELK` `BESSELY` `BIN2DEC` `BIN2HEX` `BIN2OCT` `BITAND` `BITLSHIFT` `BITOR` `BITRSHIFT` `BITXOR` `COMPLEX` `CONVERT` `DEC2BIN` `DEC2HEX` `DEC2OCT` `DELTA` `ERF` `ERF.PRECISE` `ERFC` `ERFC.PRECISE` `GESTEP` `HEX2BIN` `HEX2DEC` `HEX2OCT` `IMABS` `IMAGINARY` `IMARGUMENT` `IMCONJUGATE` `IMCOS` `IMCOSH` `IMCOT` `IMCSC` `IMCSCH` `IMDIV` `IMEXP` `IMLN` `IMLOG10` `IMLOG2` `IMPOWER` `IMPRODUCT` `IMREAL` `IMSEC` `IMSECH` `IMSIN` `IMSINH` `IMSQRT` `IMSUB` `IMSUM` `IMTAN` `OCT2BIN` `OCT2DEC` `OCT2HEX` |

A name missing from that table is missing from autocomplete, which does not prove IronCalc rejects it. Type it out in full and look at the cell.

Forty of the names carry a hand-written signature and one-line description in the suggestion list: the arithmetic and aggregation workhorses, the `IF` family, the lookups, the date parts and the common text functions. The rest fall back to a generic label naming their group.

## IronCalc documentation

Upstream pages carry the per-function syntax. They also cover functions the bundled IronCalc build may not have yet.

| Group | Page |
| --- | --- |
| Math and trigonometry | [math-and-trigonometry](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| Statistical | [statistical](https://docs.ironcalc.com/functions/statistical.html) |
| Logical | [logical](https://docs.ironcalc.com/functions/logical.html) |
| Text | [text](https://docs.ironcalc.com/functions/text.html) |
| Date and time | [date-and-time](https://docs.ironcalc.com/functions/date-and-time.html) |
| Lookup and reference | [lookup-and-reference](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| Information | [information](https://docs.ironcalc.com/functions/information.html) |
| Financial | [financial](https://docs.ironcalc.com/functions/financial.html) |
| Engineering | [engineering](https://docs.ironcalc.com/functions/engineering.html) |

Also useful: [value types](https://docs.ironcalc.com/features/value-types.html), [error types](https://docs.ironcalc.com/features/error-types.html), [optional arguments](https://docs.ironcalc.com/features/optional-arguments.html), [formatting values](https://docs.ironcalc.com/features/formatting-values.html) and [unsupported features](https://docs.ironcalc.com/features/unsupported-features.html).

---

# Platforms

Generated from `site/reference/supported-platforms.md` for the docs route `/reference/supported-platforms`.

# Platforms

Four targets live in this repository, and they are not at the same level of finish.

| Target | Where it lives | State |
| --- | --- | --- |
| Desktop app (Tauri 2) | `src-tauri/` with the React shell in `src/` | macOS, Windows and Linux build from source. Only Apple Silicon macOS 11 or later has a release pipeline. |
| Mobile app (Expo) | `apps/mobile/` | iOS and Android build from source with the native SDKs. No public TestFlight or Play listing. |
| Web shell | `apps/web/` | Static build of the same React shell, no Tauri runtime. `pnpm build:web`, then `pnpm preview:web`. |
| Vault server | `apps/server/` | Hosts one vault as a Git working clone for the web shell. Node 22.14 or newer, plus `git` on the `PATH`. |

## Desktop

Building the desktop app needs the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system: a Rust toolchain plus the platform webview and build tools.

Signed and notarized builds exist for Apple Silicon macOS only, and those are the builds that get automatic updates. A Windows, Linux or Intel macOS build runs, but its update check stops before any network request. See [Releases and updates](release-channels.md).

A vault is a folder of Markdown files, so the same vault opens on any of these targets. What differs is which features the host can offer: Git operations, the local AI agent and native windows exist on desktop, and the web shell depends on the server for file access.

## Mobile

The mobile app reads a vault from the device filesystem or from a linked folder, and syncs through GitHub. Over-the-air updates stay off unless a Métis-owned Expo project is configured, and the app says so in its update screen.

Run it with `pnpm mobile:start`, or `pnpm mobile:ios` for a simulator.

## Reporting a platform problem

Start from **Copy Diagnostics** in the **Contribute** dialog ([Contributing](contribute.md)); it fills in the build and platform for you. Add what it cannot know: Intel or Apple Silicon if you built it yourself, whether the vault is a plain folder, a Git repo or a linked mobile folder, and the steps that trigger the problem.

---

# Vault Expressions

Generated from `site/reference/vault-expressions.md` for the docs route `/reference/vault-expressions`.

# Vault Expressions

`{{...}}` inside an HTML block is a vault expression. Métis replaces it with a value from the vault before it sanitizes and renders the block. Helena's header on the Aurora matter note uses four of them:

```html
<h2>{{title}}</h2>
<p>{{upper(status)}} · next hearing {{formatDate(hearing_date, "long")}}</p>
<p>Deadline owner: {{[[person-caio-mendes]].title}}</p>
```

Sheet formulas read the same `[[note]].field` targets, with IronCalc doing any math. The differences are at the end of this page.

## Targets

On the note that holds the block:

| Expression | Reads |
| --- | --- |
| `{{status}}` | A frontmatter property. |
| `{{this.status}}` | The same property, with `this` spelled out. |
| `{{deadline.owner}}` | A nested key. |

On another note, named by a wikilink:

| Expression | Reads |
| --- | --- |
| `{{[[project-lins-estate]].status}}` | A property. |
| `{{[[person-caio-mendes]].workload.hours_per_week}}` | A nested key. |
| `{{[[project-metis-intake]].has_notes}}` | A relationship field, as a comma-joined list. |
| `{{[[project-aurora-labor-defense]].title}}` | The note's display title. |
| `{{[[partners-meeting-2026-03-02]].3}}` | Line 3 of the body, counting from 1 after the frontmatter. |
| `{{[[sumi-caseload-plan]].C4}}` | Cell C4 of a sheet note. |

The wikilink resolves like any link in Métis: by filename, path or title, provided exactly one note matches. After the dot, an A1-shaped single segment is a cell and a bare number is a line. A cell reference splits the grid on commas; a line reference keeps the line whole, commas included.

A property name is looked up in frontmatter, then in the note's relationship fields and indexed properties. If none has it, four built-in fields answer: `title`, `status`, `path` and `filename`. Names match loosely on case and punctuation, so `{{Hours per week}}` reaches `hours_per_week`.

## Helpers

Numbers and dates:

| Helper | Example |
| --- | --- |
| `formatCurrency(value, currency, digits?)` | `{{formatCurrency(fees_26q1, "BRL", 0)}}` |
| `formatPercent(value, digits?)` | `{{formatPercent(intake_rate, 1)}}` |
| `formatNumber(value, digits?)` | `{{formatNumber(billable_hours, 0)}}` |
| `round(value, digits?)` | `{{round(on_time_filings, 1)}}` |
| `formatDate(value, format?)` | `{{formatDate(hearing_date, "long")}}` |

`formatCurrency` returns nothing unless you give it a three-letter currency code. `formatDate` accepts `short`, `medium` (the default), `long` and `YYYY-MM-DD`. Both follow the app locale.

The numeric helpers take numbers or numeric strings, after removing `$`, `€`, `£`, commas and spaces. `"86,000"` parses. `"R$ 86.000"` does not, because the `R` survives the cleanup.

Text:

| Helper | Example |
| --- | --- |
| `trim(value)` | `{{trim(client_name)}}` |
| `upper(value)`, `lower(value)`, `title(value)` | `{{title(status)}}` |
| `replace(value, from, to)` | `{{replace(status, "_", " ")}}` |
| `truncate(value, length, suffix?)` | `{{truncate(summary, 120)}}` |

`replace` swaps every occurrence of a literal string; regex characters are matched as typed. `truncate` keeps `length` characters and adds `...`, or your own suffix.

Empty values and data:

| Helper | Example |
| --- | --- |
| `default(value, fallback)` | `{{default(owner, "Unassigned")}}` |
| `isEmpty(value)` | `{{isEmpty(hearing_date)}}` |
| `json(value)` | `{{json([[project-metis-intake]].has_notes)}}` |

Empty means `null`, `""` or `[]`. If any argument fails to resolve, a helper gives up, with two exceptions: `default` and `json` read the unresolved argument as empty and keep going.

Expressions have one operator. `+` concatenates strings:

```html
<p>{{client_name + " (" + status + ")"}}</p>
```

For sums or comparisons, do them in a sheet note and read the result cell. Expressions have no loops, assignment, custom functions or network access, and they never inject raw HTML.

## Output

A value is a string, number, boolean, `null` or an array of those. Arrays print joined with `, `.

Everything prints as escaped text. A property holding `<strong>Open</strong>` shows the tags literally.

When an expression cannot be parsed or resolved, the escaped `{{status}}` stays on the page. A broken dashboard looks broken, which is the failure you want to notice.

## json() for scripts

An HTML block that runs a script usually wants data. Put `json(...)` in a non-executing script tag:

```html
<script type="application/json" id="matters">
{{json([[project-metis-intake]].has_notes)}}
</script>
```

Scalars and plain arrays come out as their JSON form. A wikilink, or an array made only of wikilinks, comes out as one summary object per note:

```json
{
  "deepLink": "metis://sumi/project-aurora-labor-defense.md",
  "path": "/Users/sumi/sumi/project-aurora-labor-defense.md",
  "raw": "[[project-aurora-labor-defense]]",
  "status": "Active",
  "target": "project-aurora-labor-defense",
  "title": "Padaria Aurora labor claim"
}
```

`title` uses the link's alias when it has one. Unresolvable fields are `null`.

`<`, `>`, `&` and the Unicode line separators are escaped, so the payload cannot end its own script tag. Read it with `JSON.parse` from a block fenced with `scripts="sandboxed"` and build elements with DOM calls. More in [Use HTML Blocks](/guides/use-html-blocks).

## In sheet formulas

```txt
=[[sumi-caseload-plan]].C4
=[[project-lins-estate]].status
=[[partners-meeting-2026-03-02]].3
```

Two things change in a cell. Properties come from frontmatter only, so `title`, `path` and `filename` are unavailable. A reference that fails shows `#N/A` and the expression text does not stay visible. Formula details: [Spreadsheet Formulas](/reference/spreadsheet-functions).

---

# View filters

Generated from `site/reference/view-filters.md` for the docs route `/reference/view-filters`.

# View filters

A saved view is one YAML file in `views/` inside the vault. The extension has to be `.yml`. The file name is the view's identity, so renaming the file makes a different view.

Here is a view that Helena at Sumi Advocacia keeps open all day, `views/open-matters.yml`:

```yaml
name: Open matters
icon: scales
color: blue
sort: "modified:desc"
filters:
  all:
    - field: type
      op: equals
      value: Project
    - field: status
      op: any_of
      value:
        - Active
        - Waiting on client
```

## Top-level keys

| Key | Type | Notes |
| --- | --- | --- |
| `name` | string | Required. A file without it is skipped. |
| `filters` | group | Required. A map with exactly one key, `all` or `any`. |
| `icon` | string | A Phosphor icon name or an emoji. Without one the sidebar shows a funnel. |
| `color` | string | One of `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `teal`, `pink`, `gray`. Anything else gets no accent. |
| `sort` | string | `option:direction`, for example `modified:desc`. |
| `order` | integer | Position in the sidebar. Views sort by `order`, then by file name. |
| `listPropertiesDisplay` | list of strings | Preserved on save. |

Anything else in the file is ignored. A file that fails to parse is skipped silently, and the other views keep working, so a view that vanished from the sidebar usually has a typo in an operator name.

## Groups

`all` means every child has to match. `any` means one is enough. A child is either a condition or another group, nested as deep as you want.

```yaml
filters:
  any:
    - field: belongs_to
      op: contains
      value: "[[project-aurora-labor-defense]]"
    - all:
        - field: type
          op: equals
          value: Person
        - field: related_to
          op: contains
          value: "[[project-aurora-labor-defense]]"
```

Archived notes are left out unless some condition in the tree names the `archived` field. There is no `not` group: use the negative operator instead.

## Operators

Ten exist. A condition is `field`, `op`, and `value` for the operators that take one.

| `op` | What it does |
| --- | --- |
| `equals` | Case-insensitive equality. On a list field, matches a single-element list. |
| `not_equals` | The inverse. |
| `contains` | Substring on text. On a list, an exact element match. On a relationship field, an exact link when the value is bracketed, a substring when it is plain text. |
| `not_contains` | The inverse. |
| `any_of` | `value` is a YAML list. True when the field matches one of the items. |
| `none_of` | True when it matches none of them. |
| `is_empty` | Missing, blank or false. |
| `is_not_empty` | The opposite. |
| `before` | Strictly earlier than a date. |
| `after` | Strictly later. |

The filter editor in the app offers eight of them. `any_of` and `none_of` work but you have to write them in the file by hand.

## Fields

| Field | Reads |
| --- | --- |
| `type` | The note's type. |
| `status` | The `status` property. |
| `title` | The title. |
| `filename` | The file name. |
| `body` | The note's text snippet (the indexed excerpt). |
| `archived`, `favorite` | Booleans. Use `value: true` or `value: false`. |
| anything else | A relationship field first, then a frontmatter property. |

There is no built-in field for the modified or created date, the path or the file kind. A view that filters by date needs a date property in the frontmatter, such as `deadline` on a matter note. Sorting by modification date still works, because `modified` is a sort option.

## Dates

`before`, `after` and a date `equals` accept an absolute date (`2026-03-02`, or a full timestamp) and a small relative grammar:

- `today`, `yesterday`, `tomorrow`
- `10 days ago`, `one week ago`, `three months ago`
- `in 1 week`, `in two days`

The amount is a number or a word up to twelve. The unit is `day`, `week`, `month` or `year`, with or without the `s`. Relative values resolve to midnight. `this week` and `-7d` do not parse, and anything unparseable makes the condition false, which errs toward showing fewer notes.

Caio's deadline review at Sumi is one condition:

```yaml
filters:
  all:
    - field: deadline
      op: before
      value: in 1 week
```

A numeric property is read as a Unix timestamp in seconds.

## Wikilinks

Relationship fields hold wikilinks, and matching works on the link stem, so `[[person-helena-sumi|Helena]]` matches `[[person-helena-sumi]]` and the alias `Helena`. Write the value in brackets when you want an exact link and plain when you want a substring.

## Regex

Add `regex: true` to a condition. It applies to `equals`, `not_equals`, `contains` and `not_contains`, and is ignored on everything else. Matching is always case-insensitive and unanchored, so `equals` with a regex behaves like a search unless you add `^` and `$`.

```yaml
filters:
  all:
    - field: title
      op: contains
      value: "^(aurora|vale norte)"
      regex: true
```

Patterns are capped at 256 characters and checked for the nesting that makes a regex blow up. A pattern that is invalid, too long or unsafe matches nothing, including on `not_contains`.

## Sorting

`sort` is `option:direction`. The direction is `asc` or `desc`, and it is required: a bare `title` is invalid and falls back to the default sort.

| Option | Sorts by |
| --- | --- |
| `modified` | The displayed modification date. |
| `created` | Creation date, falling back to modification date. |
| `title` | Title, with locale-aware comparison. |
| `status` | Active, Paused, Done, Finished, then by date. |
| `property:<Name>` | That property, with empty values last. A bare name that is not built in is read as a property. |

One key only. Changing the sort control in the note list writes it back into the view file, and a type's own sort wins over the view's.