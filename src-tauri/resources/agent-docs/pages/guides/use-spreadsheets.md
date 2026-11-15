# Use Spreadsheets

Generated from `site/guides/use-spreadsheets.md` for the docs route `/guides/use-spreadsheets`.

# Use Spreadsheets

Lívia runs the firm's numbers from a note called `sumi-caseload-plan`: one row per matter, hours and fees per quarter, a column that says whether each matter is on budget. It opens as a grid in Métis, and on disk it is a Markdown file with a CSV body.

The grid editor is desktop only. The mobile app shows **Spreadsheets not supported on mobile yet** where the grid would be.

## What the file looks like

```md
---
type: Project
_display: sheet
status: Active
belongs_to:
  - "[[project-metis-intake]]"
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 220
  cells:
    E2:
      num_fmt: "0.00%"
---
Matter,Hours 26q1,Fees 26q1,Target,On target
[[project-aurora-labor-defense]],142,86000,90000,=C2/D2
[[project-vale-norte-contract]],98,61000,70000,=C3/D3
[[project-lins-estate]],51,24000,30000,=C4/D4
Total,=SUM(B2:B4),=SUM(C2:C4),=SUM(D2:D4),=C5/D5
```

`_display: sheet` is the only thing that makes it a grid. The rest of the frontmatter is the same as any note, so the plan still has a type, a status and a `belongs_to` link. Column widths, frozen rows and cell formats sit under `_sheet` as plain YAML. [Spreadsheet File Format](/reference/spreadsheet-format) documents every key.

If a script or an agent edits this file, it has to read the body as CSV (a quoted cell can contain commas) and write formulas back as formulas. Saving `0.96` over `=C2/D2` loses the calculation for good.

To start one, run **New Sheet** from the command palette, or take an existing note and set **Display as** to **Sheet** in the Properties panel. Both just add `_display: sheet`.

## Moving around

| Key | In the grid |
| --- | --- |
| Arrows | Move the active cell |
| `Shift` + arrows | Extend the selection |
| `Tab`, `Home`, `End`, `PageUp`, `PageDown` | The usual spreadsheet jumps |
| `Enter` | Edit the selected cell |
| `Escape` | Stop editing, stay in the grid |
| `Delete`, `Backspace` | Clear the selection |

A value that starts with `=` is a formula, such as `=SUM(C2:C4)` or `=IF(E2>=1, "On budget", "Over")`. After two letters of a function name, a list of up to eight functions appears, and picking one types the name and its `(` for you. [Spreadsheet Formulas](/reference/spreadsheet-functions) lists what is supported.

## Matters as links

The first column of the plan is wikilinks. Type `[[` in a cell and the note picker appears, the same one the editor uses. Outside edit mode the cell shows the note's title and icon; inside it you see the raw `[[...]]` text. `Cmd`-click (`Ctrl`-click on Windows and Linux) opens the note.

## Formulas that read other notes

This is the part I use most. A sheet can pull numbers from the rest of the vault without copying them, and there are three shapes of reference.

**A property in a note's frontmatter.** Say `person-caio-mendes` has `workload: { hours_per_week: 40 }`. Then `=[[person-caio-mendes]].workload.hours_per_week` returns `40`, and `=[[project-lins-estate]].status` returns the status text. Only single values come through (numbers, true/false, text). Lists, nested maps, missing notes, missing keys and links that match more than one note all give `#N/A`.

**A cell in another sheet.** `=[[sumi-fee-schedule]].C4` reads one cell, and `$` pins it the usual way: `$C$4` never shifts when copied, `C$4` keeps the row, `$C4` keeps the column. Ranges do not cross notes, so do the `SUM` in the sheet that owns the data and read the total.

**A line of a note's body.** `=[[partners-meeting-2026-03-02]].2` returns the second line under the frontmatter, commas included. Lines count from 1.

The second and third shapes look alike, so the rule is: a letter and a number after the dot (`C4`) is a cell, a bare number (`4`) is a line, anything else is a property path. That also means a property named like `B2` cannot be read this way.

References can chain four deep, so the plan can read a fee schedule that reads a rate card. A loop comes back as `#N/A`.

## The right-click menu

Select first, then right-click. Every item applies to the whole selection.

Formatting:

| Item | Does |
| --- | --- |
| **Number** | Sets `#,##0.00` |
| **Percentage** | Sets `0.00%` |
| **Currency (USD)**, **Currency (EUR)** | Sets `"$"#,##0.00` or `"€"#,##0.00` |
| **Increase decimals**, **Decrease decimals** | One place more or less |
| **Auto** | Removes the number format |
| **Bold**, **Italic** | Toggles the style |
| **Wrap text** / **Unwrap text** | Toggles wrapping; the label shows which |
| **Clear formatting** | Deletes the cell's entry under `_sheet` |

Structure (labels name the row or column you clicked, e.g. **Delete row 4**):

| Item | Does |
| --- | --- |
| **Insert 1 row above** / **below** | Adds a row |
| **Insert 1 column left** / **right** | Adds a column |
| **Delete row** / **Delete column** | Removes it |
| **Freeze up to row** / **column** | Pins everything above or to the left |
| **Unfreeze rows** / **Unfreeze columns** | Shown only while something is frozen |

There is no alignment item. For that, add `horizontal_align` or `vertical_align` to the cell under `_sheet` in raw mode.