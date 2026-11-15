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