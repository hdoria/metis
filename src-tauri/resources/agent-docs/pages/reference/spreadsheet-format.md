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