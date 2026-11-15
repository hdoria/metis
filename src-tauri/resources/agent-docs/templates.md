# Vault templates

Generated from `site/templates/vault-templates.md` for the docs route `/templates/vault-templates`.

# Vault templates

A template is a folder of Markdown files that gives a new vault its first types, a few example notes and at least one saved view. Métis ships one, and the rest you build from notes you already keep.

This page is also the starting point agents are pointed at when someone asks how to structure a vault.

## What Métis ships

One bundled template: the **Getting Started** vault. It is built entirely from content embedded in the app, so creating it needs no network access, and what you get is a local Git repository with no remote attached.

Three ways in:

- The welcome screen, **Get started with a template**, which creates it at `~/Documents/Métis`.
- The vault menu in the status bar, **Clone Getting Started Vault**, which asks for a parent folder and creates `Getting Started` inside it.
- The command palette, **Restore Getting Started Vault**, available when you hid the default one.

**Create empty vault** is the other starting point. It runs `git init` and seeds only `type.md`, `note.md` and `AGENTS.md`, which is enough for Métis to work and leaves every modeling decision to you.

### What is inside the Getting Started vault

Five type documents, all at the root:

| File | Type | Frontmatter it demonstrates |
| --- | --- | --- |
| `project.md` | Project | `_icon: rocket`, `_color: "#3b82f6"`, `_order: 0` |
| `note.md` | Note | `_icon: note`, `color: green`, `_order: 1`, `_sort: "property:onboarding:asc"` |
| `topic.md` | Topic | `_icon: tag`, `_color: "#f59e0b"`, `_order: 2` |
| `person.md` | Person | `_icon: user`, `_color: "#14b8a6"`, `_order: 3`, `_list_properties_display: [url, related_to]` |
| `type.md` | Type | `_order: 4`, `_sort: "modified:desc"` |

Around twenty notes, mostly a guided tour of the app, each one `type: Note` with `related_to: "[[metis]]"` so the whole set hangs off a single Topic note. Among them:

- `metis.md`, a Topic that explains what the app is.
- `ana-silva.md`, a Person kept there only so you have something to link to.
- `get-familiar-with-metis.md` and `project-dashboard.md`, Projects with `status` and a few properties.
- `launch-plan-spreadsheet.md`, a note with `_display: sheet` that opens as a spreadsheet.
- `sample-report.html`, a standalone HTML file for the sandboxed preview.
- `AGENTS.md` with the vault conventions, plus a `CLAUDE.md` shim that points at it.

One saved view, `views/active-projects.yml`, named "Start here!". It matches `type` equals `Project` or `related_to` containing `metis`, and sorts by the `onboarding` property, which is how the tour notes come out in reading order.

Delete any of it. The vault is yours the moment it exists.

## The conventions a template should follow

Whatever structure you choose, keep these, because Métis and the agents reading your vault depend on them:

- One note per file, kebab-case filename, `.md`.
- The first H1 in the body is the title.
- The kind of note goes in the `type` frontmatter field, never inferred from the folder.
- Notes live flat at the vault root unless you have a reason for folders. Type documents are ordinary notes with `type: Type`, also at the root. Saved views go in `views/*.yml`.
- Relationships are frontmatter fields whose values hold wikilinks, quoted: `belongs_to: "[[project-lins-estate]]"`. A YAML list holds several.
- Frontmatter keys starting with `_` are Métis state (`_organized`, `_archived`, `_icon`, `_order`, `_width`). Set them deliberately and leave the rest alone.
- Notes that should not sit in the Inbox carry `_organized: true`. Example notes in a template usually should.

## Designing one: Sumi Advocacia

Sumi Advocacia is a nine-person firm in Pinheiros doing labor, contracts and estate work. Its template is five types and four views.

Types: Note, Person, Project, Topic, Procedure. Matters are Projects. The firm's recurring routines are Procedures.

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
court:
hearing_date:
status: Intake
---
# Project

## Facts

## Strategy

- [ ] Confirm the filing deadline
```

Empty `court` and `hearing_date` become placeholders on every new matter, `status` arrives as `Intake`, and the body becomes the starting template.

A matter note then reads:

```yaml
---
type: Project
status: Litigation
court: TRT-2
hearing_date: 2026-04-14
belongs_to: "[[person-helena-sumi]]"
related_to:
  - "[[procedure-weekly-deadline-review]]"
_organized: true
---
# Padaria Aurora labor claim defense
```

Views, one per question the firm asks every week:

- `views/active-matters.yml`: `type` equals `Project` and `status` is not `Closed`.
- `views/hearings-next-30-days.yml`: `hearing_date` after `today` and before `in 30 days`.
- `views/unreviewed-clauses.yml`: `type` equals `Note` and `reviewed_on` before `one month ago`.
- `views/people.yml`: `type` equals `Person`, sorted by title.

Two example notes per type is plenty. A template with forty example notes is a vault somebody has to clean out before they can use it.

## Before you hand a template to anyone

Strip it. Real client names, real deadlines, anything under privilege. Remove the Git remote, remove credentials and tokens, and check `attachments/` for files you pasted in while testing. Then open it once in Métis and see whether the sidebar makes sense to someone who has never read your notes.

Related reading: [Types](/concepts/types), [Relationships](/concepts/relationships), [Properties](/concepts/properties), [the Inbox](/concepts/inbox), [Build custom views](/guides/build-custom-views) and [file layout](/reference/file-layout). The bundled vault itself is described in [Getting Started vault](/start/getting-started-vault).