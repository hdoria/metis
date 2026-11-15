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