# Create types

Generated from `site/guides/create-types.md` for the docs route `/guides/create-types`.

# Create types

A type is an ordinary note whose frontmatter says `type: Type`. Its title is the type name, and every note carrying `type: Project` belongs to the Project type. There is no schema engine behind it, which is why a type costs almost nothing to create and nothing to change.

## Create one

Click `+` on the **TYPES** header in the sidebar (**Create new type**), or run **New Type** from the command palette. Give it a name, such as `Matter`. Métis writes `matter.md` at the vault root:

```yaml
---
type: Type
---
# Matter
```

Creating a type that already exists is refused, and so is deleting a type while notes still use it. The message tells you how many notes stand in the way, and you change their `type` first.

## Shape how it behaves

Right-click the type in the sidebar for **Change display name…**, **Customize icon & color…** and **Delete type**. The customize popover offers **Icon** (with a search box), **Color** and **Template**. Everything it writes is plain frontmatter you can also edit by hand:

```yaml
---
type: Type
_icon: gavel
_color: "#3b82f6"
_order: 0
_sidebar_label: Matters
_list_properties_display:
  - status
  - belongs_to
_sort: "modified:desc"
---
# Matter
```

| Field | What it does |
| --- | --- |
| `_icon` | A Phosphor icon name in kebab-case, such as `gavel` or `briefcase`. The picker in the app searches the same list. |
| `_color` | The accent used for the type and its notes. A hex value or a named color. |
| `_order` | Position in the sidebar. Lower comes first. |
| `_sidebar_label` | An explicit sidebar label, which also turns off automatic pluralization for this type. |
| `_list_properties_display` | Properties shown as chips on notes of this type in the note list. |
| `_sort` | Default note list order, as `modified:desc`, `created:asc`, `title:asc`, `status:asc` or `property:<name>:asc`. |
| `visible` | Set it to `false` to keep the type out of the sidebar. |

## What a new Matter starts with

When Rafael runs **New Matter**, Métis copies fields and body from the Type note into the new file. Here is the firm's Matter type:

```yaml
---
type: Type
_icon: gavel
court:
hearing_date:
status: Intake
belongs_to:
---
# Matter

## Facts

## Strategy

- [ ] Confirm the filing deadline
```

| In the Type note | In each new Matter |
| --- | --- |
| `court:` with no value | An empty `court` field waiting to be filled |
| `status: Intake` | `status: Intake` |
| `belongs_to:` with no value | An empty relationship slot |
| `_icon`, `_color` and other `_` keys | Nothing; they describe the type |
| `title`, `template` | Nothing; reserved |
| The `## Facts` / `## Strategy` / checklist body | The same body |

The body rule needs care. Métis copies the text under the `# Matter` heading only if some line in it looks like a skeleton: a `## ` heading, a `- [ ] ` item, or a `Label:` line. A Type note whose body is just a paragraph explaining when to use the type keeps that paragraph to itself. If you want both an explanation and a template, put the template in a `template:` frontmatter field and write the explanation in the body.

## How many types Sumi Advocacia actually needs

Five: Note, Person, Project, Topic and Procedure. Matters are Projects (`project-aurora-labor-defense`, `project-vale-norte-contract`, `project-lins-estate`). The firm's recurring routines are Procedures (`New client intake`, `Weekly deadline review`, `Monthly billing close`). Clients are People and companies, and the rest is Notes.

What they do not need is a type per practice area. Litigation, Client intake, Deadline control and Billing are answers to "which part of the firm is this", and a property or a saved view handles that question better than a type does. A type earns its place when several notes share a role, show the same properties and get listed together.

Next: [Build custom views](/guides/build-custom-views) for listing notes across types, and [Types](/concepts/types) for how types sit in the vault model.