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