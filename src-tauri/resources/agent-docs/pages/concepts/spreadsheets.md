# Spreadsheets

Generated from `site/concepts/spreadsheets.md` for the docs route `/concepts/spreadsheets`.

# Spreadsheets

A sheet note is a normal note whose frontmatter carries `_display: sheet`. Métis opens it in a grid. `type` keeps doing its usual job, so the same note can be a `Project` and a spreadsheet at once.

The file on disk stays Markdown: YAML frontmatter on top, a CSV body underneath, and the grid's presentation state parked under a `_sheet` key inside that frontmatter.

## Why the grid lives in CSV

Storing a workbook binary would have been less work. I went with CSV because a binary breaks the promises the rest of the vault makes. `git diff` stops being readable, an agent can no longer touch a row without a spreadsheet library, and the file becomes unreadable the day the app stops running.

That choice costs you things. No charts, no pivot tables, no second tab inside one file, and cell formatting has to live in frontmatter, away from the cell it styles. I took the trade.

## One note, one grid

Each sheet note holds exactly one grid. When Sumi Advocacia wants fees by month and a separate roster of who leads which matter, that is two notes:

- `sumi-caseload-plan.md`
- `sumi-fee-schedule.md`

Formulas in one note read cells from the other, so splitting a model costs one wikilink. Both files stay small, and both show up in the graph like any other note.

## IronCalc does the arithmetic

Evaluation runs on IronCalc, compiled into the app. Métis parses the CSV body into a workbook, asks IronCalc for values, then writes the cell inputs back out as CSV. IronCalc aims at Excel-compatible formulas, and 195 of its functions are wired into Métis's formula autocomplete.

On top of that, Métis resolves three kinds of reference into the rest of the vault:

```txt
=[[sumi-fee-schedule]].C4
=[[project-aurora-labor-defense]].status
=[[partners-meeting-2026-03-02]].3
```

A cell address after the dot reads one cell. A property name reads frontmatter. A number reads one raw body line. Métis follows those chains four levels deep, then stops; anything missing or ambiguous comes back as `#N/A`.

## Cells can hold links

A cell that does not start with `=` keeps whatever text you type, wikilinks included:

```csv
Matter,Lead,Deadlines
[[project-vale-norte-contract]],[[person-rafael-okada]],[[person-caio-mendes]]
[[project-lins-estate]],[[person-bianca-torres]],[[person-caio-mendes]]
```

Métis renders those as note links while the cell sits idle, and shows the raw `[[...]]` again as soon as you edit it.

## Where to go from here

To build a sheet, start with [Use spreadsheets](/guides/use-spreadsheets). When you need to know exactly what lands in the file, [Spreadsheet file format](/reference/spreadsheet-format) has it. Every function in the autocomplete is listed in [Spreadsheet formulas](/reference/spreadsheet-functions), and HTML blocks read the same `[[note]].field` targets as described in [Vault expressions](/reference/vault-expressions).