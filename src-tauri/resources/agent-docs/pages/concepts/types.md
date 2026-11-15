# Types

Generated from `site/concepts/types.md` for the docs route `/concepts/types`.

# Types

A note's type is one frontmatter line:

```yaml
type: Project
```

At Sumi Advocacia a client matter is a Project, everyone in the firm is a Person, the weekly deadline review is a Procedure, on-time filings is a Measure and 26q1 is a Quarter. The sidebar groups by type. So do the note-list columns, new-note templates and view filters.

Only that line assigns a type. Métis never reads one from a path, so dragging `project-lins-estate.md` into `archive/` leaves it a Project.

## Type definitions

A type definition is a regular note with `type: Type` in its frontmatter. Its H1 is the type name, matched case-insensitively. Nothing else marks it as special, so a definition works wherever it sits in the vault. **New Type** creates one at the vault root:

```md
---
type: Type
_icon: scales
_color: blue
_sidebar_label: Matters
_order: 10
_sort: "property:hearing_date:asc"
---

# Project
```

`_icon` takes a Phosphor icon name in kebab-case (`scales`, `briefcase`, `user-circle`). An unknown name shows a plain file icon. `_sort` takes `modified`, `created`, `title`, `status` or `property:<field>`, each with `:asc` or `:desc`. `visible: false` keeps a type out of the sidebar, which is what the built-in Type definition does with itself.

With **Pluralize type names in sidebar** on (a Settings toggle for all types), the sidebar shows *Projects* for Project. A `_sidebar_label` on the definition always wins, which is how Project becomes *Matters* above.

## What a new note starts with

A new note copies two things from its type definition: a body template and default property values.

### Body template

The simplest template is the definition's own body. Write a checklist or a few `##` headings under `# Project` and new matters open with them. Métis looks for template-like lines (a `##` subheading, a `- [ ]` checkbox or a template field) and, when it finds one, copies the body. A definition body that is only prose counts as a description of the type and is not copied.

To keep the description and the template apart, put the template in the `template` field:

```yaml
template: |
  ## Facts

  ## Deadlines

  ## Next step
```

### Property defaults

Any ordinary frontmatter field on a type definition becomes the starting value for new notes of that type. Give the Project type `status: Active` and every new matter opens active. A relationship field works the same way, so `belongs_to: "[[area-litigation]]"` on the type puts every new matter under Litigation.

Only fields with an actual value carry over. Underscore keys and type metadata are excluded too, so `_icon: scales` styles the type without being copied into every Project.

## Why I group by type

Folders still work, and many vaults show up with a tree already in place. I reach for types first anyway. A path such as `clients/aurora/notes/` records where a file sits and goes stale when the client relationship changes. `project-aurora-labor-defense.md` with `type: Project`, `belongs_to` Litigation and `related_to` Caio Mendes records what the note is and who it touches, wherever the file ends up.

[Create types](/guides/create-types) walks through building one.