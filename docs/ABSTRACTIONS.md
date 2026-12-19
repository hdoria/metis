# Abstractions

The concepts you need before you change Métis. Each section says what the thing is, where it lives, and the rules that bite. When this page and the code disagree, the code wins and this page has a bug.

Every example uses the same vault: Sumi Advocacia, a nine-person law firm in Pinheiros, São Paulo, kept in `~/Documents/sumi`.

## Contents

1. [The vault on disk](#the-vault-on-disk)
2. [VaultEntry](#vaultentry)
3. [Frontmatter keys](#frontmatter-keys)
4. [Relationships and wikilinks](#relationships-and-wikilinks)
5. [Properties](#properties)
6. [Types](#types)
7. [Views and filters](#views-and-filters)
8. [Vault expressions](#vault-expressions)
9. [The editor and its durable blocks](#the-editor-and-its-durable-blocks)
10. [Spreadsheet notes](#spreadsheet-notes)
11. [The inspector](#the-inspector)
12. [Commands](#commands)
13. [Settings](#settings)
14. [The vault backend](#the-vault-backend)
15. [Platform capabilities](#platform-capabilities)
16. [The MCP tool surface](#the-mcp-tool-surface)

## The vault on disk

A vault is a folder. Métis reads it, indexes it and writes Markdown back into it. There is no database of record: delete the cache and nothing is lost.

```
~/Documents/sumi/
  person-helena-sumi.md
  project-aurora-labor-defense.md
  project-lins-estate.md
  procedure-new-client-intake.md
  sumi-caseload-plan.md          # a spreadsheet note
  type/
    person.md
    project.md
    procedure.md
  views/
    open-matters.yml
  layouts/
    type-project.yml             # Kanban choice for the Projects type
  attachments/
    aurora-hearing-notice.pdf
  AGENTS.md
```

Conventions the code relies on:

- One note per `.md` file. Most notes sit flat at the root, with kebab-case filenames.
- `type/` holds type definitions. The folder tree in the sidebar hides it (`FOLDER_TREE_EXCLUDED_DIRS` in `src-tauri/src/vault/mod.rs`), because types get their own sidebar section.
- `views/` holds saved views as `.yml` files.
- `layouts/` holds one `.yml` file per built-in, type or folder collection whose layout differs from List. Saved views keep the same choice inside their own file.
- Any directory whose name starts with `.` is skipped by the scan, along with `.git` and `.metis`.
- Non-Markdown files still become entries. `classify_file_kind` sorts them into `text` (yml, json, csv, html, ts, py and friends, opened in the raw editor) or `binary` (PDFs, images, everything else).

Invariant: the scanner only parses frontmatter for files ending in `.md`. A `.markdown` file is classified as Markdown for display but goes through `parse_non_md_file`, so it gets no type, no properties and no relationships.

## VaultEntry

`VaultEntry` is the in-memory record for one file. The sidebar, note list, views, inspector, search results and wikilink resolution all read it. If a field is not on `VaultEntry`, those surfaces cannot see it without opening the file.

Where it lives:

| Piece | Path |
| --- | --- |
| TypeScript shape | `src/types.ts` |
| Rust shape | `src-tauri/src/vault/entry.rs` |
| Desktop parser | `parse_md_file` in `src-tauri/src/vault/mod.rs` |
| Web/server/mobile parser | `packages/vault-index/src/index.ts` |
| Parity fixture | `src-tauri/src/vault/mod_tests/fixtures/golden/demo-vault-v2.json` |

Two parsers produce the same record: Rust on desktop, `@metis/vault-index` everywhere else. Both are checked field by field against the golden fixture built from `demo-vault-v2/`. If you change how a field is derived, change both and regenerate with `REGENERATE_GOLDEN=1 cargo test --package metis --lib vault::golden_vault_fixtures`. Forgetting the TypeScript side is the classic way to make the web app disagree with the desktop.

The fields you touch most:

| Field | Comes from |
| --- | --- |
| `path`, `filename` | The file. `path` is absolute on desktop. |
| `title` | An H1 on the first non-empty body line, else frontmatter `title:`, else the filename stem title-cased (`project-lins-estate` becomes `Project Lins Estate`). |
| `hasH1` | Whether the first non-empty body line is `# ...`. |
| `isA` | Frontmatter `type` (aliases `is_a`, `Is A`). First element if it is a list. |
| `status` | Frontmatter `Status`/`status`, collapsed to one scalar. |
| `archived`, `organized`, `favorite`, `favoriteIndex` | `_archived`, `_organized`, `_favorite`, `_favorite_index`. Booleans accept `yes`, `no`, `1`, `0`. |
| `relationships` | Every non-reserved key whose value holds a wikilink. |
| `belongsTo`, `relatedTo` | Copies of `relationships.belongs_to` / `related_to` (or the spaced spellings). |
| `properties` | Every non-reserved scalar or scalar-array value. |
| `outgoingLinks` | Wikilink targets in the body only, sorted and deduplicated. |
| `snippet` | Up to 160 bytes of body text after the H1, with Markdown stripped. |
| `wordCount` | Body words without frontmatter, H1 or wikilinks. Rules in `src/shared/wordCountContract.json`. |
| `modifiedAt`, `createdAt` | Filesystem dates. In a git vault, `createdAt` comes from git and `modifiedAt` is the newer of git and the filesystem. |
| `fileKind` | `markdown`, `text` or `binary`. Missing means `markdown`. |
| `icon`, `color`, `order`, `sidebarLabel`, `template`, `sort`, `view`, `visible`, `listPropertiesDisplay` | Type metadata. Meaningful on type notes. |
| `noteWidth`, `display` | `_width` (`normal` or `wide`) and `_display` (`text` or `sheet`). Anything else becomes `null`. |
| `workspace` | Which mounted vault the entry belongs to when several are open. |

Things that bite:

- The H1 is the title. The app writes notes with an H1 and no `title:` key. `title:` is read only as a fallback for older files.
- `owner` and `cadence` are plain properties now. Read them as `entry.properties.Owner`.
- `outgoingLinks` ignores frontmatter. Links in frontmatter show up in `relationships`.
- Untitled notes are renamed once from their first H1 (`auto_rename_untitled` in `src-tauri/src/vault/rename.rs`, gated by the `initial_h1_auto_rename_enabled` setting). After that, renaming is explicit.

## Frontmatter keys

Frontmatter is YAML between `---` fences. Métis splits keys into three groups.

**Known keys** have fixed meaning. The table lives in `src-tauri/src/frontmatter/keys.rs` and is mirrored in `src/utils/systemMetadata.ts`:

| Canonical key | Also read as |
| --- | --- |
| `type` | `is_a`, `Is A` |
| `Status` | `status` |
| `_archived` | `archived`, `Archived` |
| `_icon` | `icon` |
| `color` | `_color` |
| `_order` | `order` |
| `_sidebar_label` | `sidebar_label`, `sidebar label` |
| `_sort` | `sort` |
| `_width` | `width` |
| `title`, `aliases`, `template`, `view`, `visible`, `_display`, `_organized`, `_favorite`, `_favorite_index`, `_list_properties_display`, `_pinned_properties` | themselves |

**System keys** start with `_`. They hold app state (favorite order, archive flag, sheet formatting). Users can edit them, but agents should leave them alone unless asked.

**Everything else** is user data: a relationship if the value contains a wikilink, a property otherwise.

A Sumi note:

```yaml
---
type: Project
Status: Active
client: Padaria Aurora
practice_area: Labor
hearing_date: 2026-04-14
billable_hours: 32
belongs_to:
  - "[[area-litigation]]"
owner: "[[person-helena-sumi]]"
related_to:
  - "[[procedure-weekly-deadline-review]]"
_favorite: true
---

# Aurora labor defense

Padaria Aurora is defending a claim from a former baker over unpaid overtime.
Caio tracks the filing deadlines in [[procedure-weekly-deadline-review]].
```

Things that bite:

- `is_reserved()` treats every `_` key and every known key as off-limits for properties and relationships. `type` never shows up in `properties`.
- Writes canonicalize some aliases. Editing `icon` in the inspector writes `_icon`; `archived` becomes `_archived`. Keys with `canonicalize_on_write: false` (like `Status`) keep the author's spelling.
- When the YAML does not parse (common in Notion exports), `RawFrontmatter::parse_fallback` reads simple `key: value` lines and `  - item` lists so `type` and `_archived` survive. Nested structures are lost in that path.
- Unquoted colons inside list items (`- Prazo: 15 dias`) come back from the YAML parser as objects. `sanitize_array_item` turns them back into `"Prazo: 15 dias"` strings. Quote values with colons when you write them.

## Relationships and wikilinks

A relationship is any non-reserved frontmatter key whose value contains `[[...]]`. The key name is the label. `belongs_to`, `related_to` and `has` get special treatment in the UI (`src/utils/relationshipKeys.ts`); anything else, like `owner` or `client_contact`, is a custom relationship and works the same way.

Extraction is in `extract_relationships` (`src-tauri/src/vault/frontmatter.rs`). A note with `type: Project` also gets a synthetic `relationships.Type = ["[[project]]"]`, which is how type pages list their instances. Type notes themselves (`type: Type`) do not.

Wikilink forms:

- `[[project-lins-estate]]` by filename stem
- `[[Lins estate]]` by title or alias
- `[[project-lins-estate|the Lins inventory]]` with display text
- `[[clients/lins/inventory]]` by path suffix
- `[[Lins estate#Inventory]]`, `[[clients/lins/inventory#Inventory|the list]]` and `[[#Inventory]]` point at a heading

Heading links follow [ADR 0329](adr/0329-heading-wikilinks-and-settled-heading-rename-rewrites.md). `src/utils/wikilinkHeadings.ts` owns the split, the loose heading key and the rewrites; `wikilinkHeadingParts` in `src/utils/wikilink.ts` tries the whole target as a note first, so `[[C# Notes]]` still links to the note "C# Notes". Resolution, backlinks and the note-rename rewrite in `src-tauri/src/vault/rename_links.rs` ignore or carry the `#Heading` part. Opening one reveals the heading once the note loads; a missing heading renders the link with a dashed style. When the user leaves a note whose single heading was renamed, `useVaultHeadingRenameLinks` rewrites `[[Note#Old]]` in the notes that link to it.

Resolution is `resolveEntry` in `src/utils/wikilink.ts`. It is case-insensitive and tries, in order: path suffix (only when the target has a `/`), filename stem, alias, exact title, then a humanized title (`lins-estate` matching "Lins Estate"). The first pass that finds something wins, and entries in the source note's workspace are preferred.

Things that bite:

- Relationship values are stored as the raw link text (`"[[person-helena-sumi]]"`), brackets included. Use `wikilinkTarget()` before comparing.
- In YAML, quote wikilinks. `owner: [[person-helena-sumi]]` without quotes is a nested flow list. The parser rescues the single-item case into `[[person-helena-sumi]]`, but do not rely on it.
- Renaming a note rewrites the wikilinks that point to it in other files. `VaultRenameResult.updatedFiles` and `failedUpdates` report how that went. A failed rewrite leaves a dangling link, so surface `failedUpdates`.
- Backlinks and "Referenced by" are computed on the client from every entry's `outgoingLinks` and `relationships` (`src/components/inspector/useInspectorData.ts`). They are cached per entries array, so mutate entries immutably or the cache serves stale results.

## Properties

A property is a non-reserved frontmatter value that is a scalar (string, number, boolean, null) or an array of scalars, with no wikilink inside. `extract_properties` builds the map. Objects and arrays that mix types are dropped from `properties`; they stay in the file and are visible in the raw editor.

The inspector picks a display mode per property in `src/utils/propertyTypes.ts`. The modes are `text`, `number`, `date`, `boolean`, `status`, `url`, `tags` and `color`. Detection, roughly:

- numbers and booleans by their YAML type
- `status` when the key contains "status" or the value is a known status word
- `tags` when the key contains tags, keywords, categories or labels
- `date` for ISO or common date strings, or empty values under keys like `deadline`, `due`, `start`
- `color` for CSS colors starting with `#`, or under a color-like key

A user can override the mode per property name. Overrides are stored in the vault config (`property_display_modes`), so they apply to every note in that vault with that key.

Dates are stored as written and only displayed differently. The app setting `date_display_format` picks the style (`src/utils/dateDisplay.ts`): `us`, `european`, `friendly` (the default), `iso`, and two compact ones. `short` shows `Nov 21, 2026`. `short-current-year` drops the year for dates in the current year, so `Nov 21` this year and `Nov 21, 2025` last year. The two short formats apply to the note list only. Everywhere else, `useDateDisplayFormat` (`src/hooks/useAppPreferences.ts`) falls back to `friendly`.

Things that bite:

- A property and a relationship can share a name across notes. `owner: Lívia Prado` is a property; `owner: "[[person-livia-prado]]"` is a relationship. Views and the inspector look up relationships first.
- A single-item list collapses to a scalar in `properties`. `practice_area: [Labor]` reads as `"Labor"`.
- On type notes, `Status` is copied into `properties` under its original spelling so it can act as a default for new instances.

## Types

A type is a note with `type: Type`. The note's title is the type name. Instances point at it with `type: <Name>`.

```yaml
---
type: Type
icon: scales
color: purple
order: 10
sidebar label: Matters
_list_properties_display:
  - client
  - Status
Status: Intake
practice_area: Labor
---

# Project

A client matter with a responsible lawyer and a deadline owner.

## Parties

## Deadlines

- [ ] Confirm the first filing date with Caio
```

What each key does:

| Key | Effect |
| --- | --- |
| `icon` (`_icon`) | Phosphor icon name, kebab-case |
| `color` | Accent: red, purple, blue, green, yellow or orange |
| `order` (`_order`) | Sidebar position, lower first |
| `sidebar label` (`_sidebar_label`) | Sidebar section label; overrides the auto-plural |
| `template` | Body pre-filled into new instances |
| `sort` (`_sort`) | Default note-list sort, `option:direction`, e.g. `modified:desc` or `property:hearing_date:asc` |
| `view` | Default layout: `all`, `editor-list` or `editor-only` |
| `visible` | `false` hides the type from the sidebar |
| `_list_properties_display` | Properties shown as chips in the note list |

Templates resolve in `src-tauri/src/vault/type_templates.rs`. An explicit `template:` wins. Without one, the body after the `# Title` line becomes the template, but only if it has structure: a `## ` heading, a `- [ ] ` checkbox or a `Label:` line. The example above qualifies because of `## Parties`.

Instance defaults come from the type's valued scalar properties (`Status: Intake`, `practice_area: Labor`). Structural keys, `_` keys, `owner` and `cadence` are excluded. The rules live in one file, `src/utils/typeInstanceDefaults.mjs`, imported by both the app and the MCP server so a note created from either side starts the same way.

Things that bite:

- The folder does not make the type. A file in `type/` without `type: Type` is a regular note, and a `type: Type` note at the root is a real type. The app creates new types at the vault root (`noteCreationCore.ts`); `type/` is where seeded and hand-made ones usually live.
- Lookup is by title, trimmed and lowercased (`src/utils/typeDefinitions.ts`). Archived type notes stop counting as definitions.
- With several workspaces mounted, the same type name can exist in each. Use `findTypeDefinitionForWorkspace` when it matters which one you get.
- Do not infer type from any folder. `isA` comes from frontmatter only.

## Views and filters

A view is a saved query stored as YAML in `views/<name>.yml`. Sumi's paralegal keeps this one:

```yaml
name: Open matters
icon: scales
color: purple
order: 1
sort: "property:hearing_date:asc"
listPropertiesDisplay:
  - client
  - hearing_date
filters:
  all:
    - field: type
      op: equals
      value: Project
    - field: Status
      op: none_of
      value: [Closed, Lost]
    - any:
        - field: owner
          op: contains
          value: "[[person-helena-sumi]]"
        - field: hearing_date
          op: before
          value: in 2 weeks
```

Schema: `src/utils/viewSchema.ts` (TypeScript) and `src-tauri/src/vault/views.rs` (Rust). A group is `{all: [...]}` or `{any: [...]}` and groups nest.

Operators: `equals`, `not_equals`, `contains`, `not_contains`, `any_of`, `none_of`, `is_empty`, `is_not_empty`, `before`, `after`. Add `regex: true` to the four text operators to match a case-insensitive pattern.

Field resolution, in order:

1. Built-ins: `type` (or `isa`), `status`, `title`, `filename`, `archived`, `favorite`, `body` (matches the snippet only).
2. A relationship with that name, case-insensitive.
3. A property with that name, case-insensitive.
4. Otherwise the field is null, so `is_empty` matches.

Text comparison is case-insensitive. Dates for `before` and `after` accept ISO dates, `today`, `yesterday`, `tomorrow`, `3 days ago`, `in two weeks` (numbers as digits or words up to twelve; units day, week, month, year). Parsing lives in `src/utils/filterDates.ts` and `src-tauri/src/vault/view_date_filters.rs`.

Things that bite:

- Archived notes are hidden from every view unless some condition, at any depth, names the `archived` field. The rule and its fixtures are in `src/shared/viewFilterArchivedContract.json`.
- There are three evaluators: `src/utils/viewFilters.ts` (desktop and web UI), `evaluate_view` in Rust, and `src/utils/viewFilterEvaluation.ts` (mobile, via `apps/mobile/src/workspace/mobileSavedViews.ts`). They already differ at the edges: the Rust archived check compares the field name case-sensitively, and the mobile evaluator always hides archived notes. If you change filter semantics, change all three and extend the shared contract.
- `save_view` refuses filenames that do not end in `.yml`.
- `body` searches the 160-byte snippet. A view cannot find a phrase deep in a long brief.
- An invalid regex makes the condition false. It does not throw.

Behind the `obsidian_bases` flag (on in Alpha builds, off in every other build on any channel; `ff_obsidian_bases` overrides both, [ADR 0024](adr/0024-alpha-builds-turn-on-graph-and-base-views.md)), desktop also lists Obsidian `.base` files as read-only saved views ([ADR 0319](adr/0319-obsidian-bases-as-the-saved-view-format.md)). `src-tauri/src/vault/base_views.rs` lowers their filter expressions onto the same filter model; an expression it cannot evaluate matches nothing and shows a warning icon on the view. Métis never writes, renames, reorders or deletes a `.base` file.

Desktop can pin one saved view per vault (`src/hooks/usePinnedSavedView.ts`). The pin lives in local app storage under `metis:pinned-saved-view:<vault>`, never in the synced YAML. While a view is pinned, the sidebar collections, their counts, folders, Inbox, Changes and Pulse resolve against that view's notes, and new notes take its type and properties. Search, quick open and Neighborhood still see the whole workspace. The note list still resolves type definitions (card icons and colors, the type page header and its sort) from the whole vault through `typeEntries`, because type notes rarely match the pinned view. Saved view icons (`SidebarViewIcon`) keep the view's own color: an active view shows the filled icon like other active sidebar rows, and a pinned view row always does.

### Layouts

A collection renders as a List (the default), a Kanban or a Calendar. The renderers are registered in `src/collections/layoutRegistry.tsx`, and both consume the same resolved entries. A saved view keeps its layout under an optional `presentation` mapping in its own YAML. Built-in, type and folder collections keep it in `layouts/*.yml`, keyed by collection identity. A missing file means List, and nothing is rewritten until someone changes the layout.

Each registration declares its label, icon and extra header controls (`groupBy` for Kanban). `useCollectionLayout` (`src/components/note-list/useCollectionLayout.ts`) resolves the effective settings, persists only real changes and tracks the Kanban editor panel. `CollectionLayoutBody` renders the registered layout. The board is split into `kanbanModel.ts` (grouping, column order, collapsed and hidden columns, optimistic moves), `useKanbanDrag.ts` (drag sensors and drop handling), `KanbanColumn` (a full column, or a collapsed vertical strip that still accepts drops), `KanbanHiddenColumns` (the list at the end of the board that shows hidden columns again), `KanbanCard` (it reuses `PropertyChips`), `KanbanEditorPanelClose` and `useKanbanPanelOutsideClose` (a click on empty board, lane or header space closes the panel like its close button, while cards, controls, menus and drags keep it open). Collapsing or hiding a column changes only `collapsedColumns` or `hiddenColumns` in the layout config, never a note.

On the desktop the board takes over the list and editor area. Opening a card slides the regular editor in from the right, over the board, so the note keeps its usual tabs, autosave and inspector (`docs/adr/0302-kanban-layout-owns-the-workspace.md`).

The Calendar places each note on the day of a date property (by default the list's best date property, preferring `date`, `due`, `start` or `scheduled`) in a month, week, quarter or year view. Quarter and year are compact overviews, and `showIcons` controls note icons separately from the card properties. An optional end-date property turns a note into a range drawn as one bar per week row. Dragging a note rewrites its date through the ordinary frontmatter update, and a range keeps its duration. Notes without a valid date wait in a "No date" tray. Cards on a day stack at their natural height, and the rest of a busy day folds into "+N more". The calendar code lives in `src/components/note-list/calendar/`, and `docs/specs/calendar-layout.md` describes its behavior. Opening a note uses the same right-hand panel as the Kanban.

A Graph layout (note links drawn with sigma, laid out by a live d3-force simulation in a worker) is registered behind the `graph_layout` feature flag: on in Alpha builds and on the alpha channel, off by default elsewhere. Nodes can be dragged, hovered and focused, and its force, display, search and color-group settings are saved per view. The selected note is drawn larger with a bold label and no ring; a plain click on empty canvas or Escape deselects it in the graph while the note stays open, and a pan or wheel zoom keeps the selection. The renderer choice is in `docs/specs/graph-layout.md` and the interaction decisions in `docs/adr/0306-live-graph-interaction-with-d3-force-in-a-worker.md`.

The eye control in the note-list header toggles card properties in Kanban and Calendar and saves that visibility per collection. In Graph it toggles node labels through the `showLabels` setting.

Layout storage has one entry point, `src/components/note-list/collectionLayoutStorage.ts`. On the desktop it calls the Rust commands that read and write `layouts/*.yml`. On the web build there is no vault folder for layouts, so each choice is kept in the browser's `localStorage` under `metis:web-collection-layouts` and survives a reload on that browser only. Cards in Kanban and Calendar always show the properties checked in the visible-properties picker. A leftover `showProperties` in an old layout file is ignored and dropped on the next save.

When a Kanban board has more columns than fit, `useKanbanColumnStack.ts` stacks the columns scrolled past either edge as overlapping cards, and the stack follows the scroll position. It only stacks when the visible width holds at least two of the widest columns.

Kanban owns no data. Dropping a card writes the grouping property into that note's frontmatter through the ordinary frontmatter update. Column order is presentation config and never reorders notes. The decision record is `docs/adr/0301-note-collection-layouts.md`.

## Vault expressions

Vault expressions are `{{ ... }}` templates that pull values from the vault into an HTML block. The parser and evaluator are in `src/utils/vaultExpressions.ts`; the React context that feeds it entries and file contents is `src/components/VaultExpressionContext.ts`.

What you can reference:

| Expression | Value |
| --- | --- |
| `{{ Status }}` | Property of the current note |
| `{{ [[project-aurora-labor-defense]].hearing_date }}` | Property of another note |
| `{{ [[sumi-caseload-plan]].C4 }}` | A cell in a spreadsheet note |
| `{{ [[procedure-monthly-billing-close]].3 }}` | Line 3 of another note's body |
| `{{ first_name + " " + last_name }}` | Concatenation |

Functions: `upper`, `lower`, `title`, `trim`, `truncate`, `replace`, `round`, `formatNumber`, `formatPercent`, `formatCurrency`, `formatDate`, `default`, `isEmpty`, `json`. Number and date formatting follow the app locale, so `{{ formatCurrency([[sumi-caseload-plan]].D12, "BRL") }}` prints reais the way São Paulo expects.

Things that bite:

- Values are HTML-escaped before insertion. Only `json()` emits raw output, and that is a JSON literal.
- Expressions resolve first, then the result goes through the HTML block sanitizer. You cannot use an expression to smuggle a script into a blocked block.
- An unresolved reference renders as its own escaped source text and is reported in `unresolved`, so a typo stays visible on the page.

## The editor and its durable blocks

Each note opens in one of two editors:

- **Rich**: BlockNote (`@blocknote/*` 0.46, patched under `patches/`). Entry point `src/components/Editor.tsx`.
- **Raw**: CodeMirror over the exact file text (`src/hooks/useCodeMirror.ts`). Text files always open here.

Markdown on disk is the source of truth. The rich editor converts Markdown to blocks on open and blocks back to Markdown on save, debounced by 1,500 ms (`AUTO_SAVE_DEBOUNCE_MS` in `src/hooks/useEditorSave.ts`).

Some content has no lossless BlockNote equivalent, so Métis wraps it in a "durable block". Before parsing, a codec replaces the fenced block with a token like `@@METIS_HTML_BLOCK:<payload>@@`. After parsing, it injects a custom block carrying the payload. On save, the custom block writes the original fence back. The shared machinery is in `src/utils/durableMarkdownBlocks.ts`; the list of codecs is in `src/utils/editorDurableMarkdown.ts`.

| Block | Fence | Codec |
| --- | --- | --- |
| HTML block | ```` ```html height="320" scripts="sandboxed" ```` | `src/utils/htmlBlockMarkdown.ts` |
| Mermaid diagram | ```` ```mermaid ```` | `src/utils/mermaidMarkdown.ts` |
| Whiteboard | ```` ```tldraw ```` with board id, height and width in the info string, the tldraw snapshot as the body | `src/utils/tldrawMarkdown.ts` |

Callouts, math, highlights and file attachments have their own serializers next to these.

**HTML blocks** render in a sandboxed iframe. Height is clamped between 180 and 960 px (default 320). Scripts default to `blocked`: DOMPurify strips them and the CSP is `script-src 'none'`. With `scripts="sandboxed"`, inline scripts run inside an isolated iframe with `script-src 'unsafe-inline'` and no access to the app. The sanitizer is `src/utils/htmlBlockSandbox.ts`; the desktop protocol handler that serves the frame is `src-tauri/src/html_block_protocol.rs`. A Sumi example, an intake funnel widget for the firm's dashboard note:

```html height="240"
<h2>Intake this quarter</h2>
<p>{{ [[sumi-caseload-plan]].B2 }} consultations, {{ [[sumi-caseload-plan]].B3 }} engagements.</p>
```

**Whiteboards** use tldraw 4.5, rendered through `src/components/GuardedTldrawCanvas.tsx`. The whiteboard license is the reason public distribution is still on hold; read `docs/macos-release.md` before you ship anything that bundles it. An embedded whiteboard mounts only once it comes within 600 px of the viewport, through the `useNearViewportOnce` gate in `src/hooks/useNearViewportOnce.ts`, or when PDF export asks for it.

**PDF previews** render through `src/components/PdfFilePreview.tsx` on the lazily loaded PDF.js runtime. `loadPdfDocument` accepts only app-generated sources (`asset://localhost` or `http(s)://asset.localhost` vault asset URLs without credentials or ports, or `blob:` URLs from the app's own origin) and checks them before PDF.js loads. The page list is capped at 2,000 pages, each page at 16,384 laid-out pixels tall and each canvas at 4096 px per edge, so crafted metadata cannot drive unbounded allocations. Later pages share the `useNearViewportOnce` gate with whiteboards.

Things that bite:

- Fence length grows with the content. If a payload contains three backticks, the codec uses four. Never hand-build these fences in code; call the codec's serializer.
- The raw editor shows the fences, the rich editor shows the blocks. Edits in either must round-trip byte-for-byte for content you did not touch. The `editorRawModeSync.*.test.ts` and `editorMarkdownSourceIntegrity.test.ts` files guard this; add a case when you add a block type.
- A Markdown construct the rich editor cannot represent will be rewritten on the next save. If you find one, give it a codec. Patching the serialized Markdown with a regex afterwards breaks on the next edge case.

## Spreadsheet notes

A note with `_display: sheet` opens in the sheet editor. Its body is CSV. Its formatting lives in a `_sheet` frontmatter block. Formulas run on IronCalc (`@ironcalc/wasm`).

```yaml
---
type: Note
_display: sheet
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 220
  cells:
    D1:
      bold: true
    D2:
      num_fmt: "R$ #,##0.00"
---
Matter,Owner,Hours (Mar),Fees (Mar)
Aurora labor defense,Helena Sumi,32,=C2*450
Vale Norte contract,Rafael Okada,41,=C3*520
Lins estate,Bianca Torres,18,=C4*380
```

Where it lives: `src/utils/sheetCsv.ts` (splits frontmatter from the CSV body and serializes rows back), `src/utils/sheetMetadata.ts` (the `_sheet` schema: `show_grid_lines`, `frozen_rows`, `frozen_columns`, per-column width, per-row height, per-cell number format, font, fill, alignment, wrap and borders), `src/utils/sheetWorkbook.ts`, and the UI under `src/components/sheet-editor/` and `SheetEditor.tsx`.

Formulas can reach into the vault: `[[project-lins-estate]].hearing_date` reads a property, `[[sumi-caseload-plan]].B3` reads a cell in another sheet, `[[note]].3` reads a body line. The patterns are in `src/utils/sheetExternalReferences.ts`.

Things that bite:

- Serialization preserves untouched source rows. A save that only edits C3 must not reformat row 4. Use the `serializeCsvRowsPreserving*` helpers.
- The workbook is the first sheet only (`SHEET_INDEX = 0`). Serialization scans up to 1,000 rows and 200 columns by default.
- `_sheet` is the only place formatting persists. Before you expose a new format control, add its key to `sheetMetadata.ts` or the value disappears on reload.

## The inspector

The inspector is the right-hand panel for the active note. `src/components/Inspector.tsx` stacks these panels, all under `src/components/inspector/` except the first:

| Panel | Shows |
| --- | --- |
| `DynamicPropertiesPanel` | Properties, type picker, workspace picker, add property |
| `RelationshipsPanel` | Relationship keys and their linked notes |
| `InstancesPanel` | On a type note, the notes of that type |
| `ReferencedByPanel` | Notes whose frontmatter relationships point here, grouped by key |
| `BacklinksPanel` | Notes whose body links here, with context |
| `GitHistoryPanel` | Recent commits touching the file |
| `NoteInfoPanel` | Path, dates, size, word count |

Edits go through `useInspectorPropertyActions.ts` and `src/hooks/frontmatterOps.ts`. On desktop that calls the Rust commands `update_frontmatter` and `delete_frontmatter_property` (`src-tauri/src/frontmatter/ops.rs`), which patch the frontmatter block and return the new file, and the open entry is patched in memory right away.

Things that bite:

- The properties panel edits the open note's parsed frontmatter, while every panel about other notes reads `VaultEntry`. A change that skips the in-memory patch (`ENTRY_DELETE_MAP` and friends in `frontmatterOps.ts`) shows up in the editor and nowhere else until the next reload.
- Backlinks skip any note already listed under "Referenced by", so a note that links here from both frontmatter and body appears once.
- Backlinks match against body `outgoingLinks` only. A mention in a frontmatter value that is not a relationship key does not count.

## Commands

A command is anything a user can trigger from a menu, a shortcut or the command palette. There are two layers.

**The app command manifest** is `src/shared/appCommandManifest.json`. It defines 49 commands with a stable `id`, a `route`, an optional `shortcut` and whether the native menu owns it. It also defines the native menu tree (`menus`, `appMenu`) and `menuStateGroups`, which list commands that need an open note or an active find. Both sides read the same file: `src/hooks/appCommandCatalog.ts` imports it, and `src-tauri/src/menu.rs` embeds it with `include_str!`. A Rust test (`manifest_command_items_reference_known_commands`) fails if a menu item points to a missing command key.

Routes come in four kinds:

| Kind | Count | Example |
| --- | --- | --- |
| `handler` | 38 | `fileNewNote` calls `onCreateNote` |
| `filter` | 4 | `goInbox` selects the Inbox filter |
| `view-mode` | 3 | `viewEditorOnly` |
| `active-tab-handler` | 4 | `noteArchive` acts on the active note |

Dispatch is `src/hooks/appCommandDispatcher.ts`. A command arrives from the renderer keyboard, the native menu (Tauri emits `menu-event` with the command id), a direct call, or the DOM event `metis:dispatch-command`. The dispatcher suppresses the echo when one key press reaches it both as a native accelerator and as a renderer key event.

**The command palette** is built per render by `src/hooks/useCommandRegistry.ts` from builders in `src/hooks/commands/` (navigation, note, git, view, settings, AI agent, type, filter). Each returns `CommandAction` objects with a group, label, keywords and an `enabled` flag. Labels come from the locale catalogs through `localizeCommands.ts`.

Things that bite:

- A new menu command needs three things: a manifest entry, a handler in `AppCommandHandlers`, and a label in every locale catalog. The locale check in CI fails on a missing key.
- Shortcut combos are limited to `command-or-ctrl`, `command-or-ctrl-shift` and `command-shift`.
- Browsers own some desktop shortcuts (⌘N, ⌘P, ⌘D, zoom). On the web, `src/hooks/webShortcuts.ts` leaves those to the browser and moves the most used commands to ⌥⌘. Everything else stays reachable from the palette with ⌘K.

## Settings

Settings live in two places, and putting a value in the wrong one is a common mistake.

**App settings** apply to the installation. The shape is `Settings` in `src/types.ts` and `src-tauri/src/settings.rs`: theme, UI language, date format, git provider and auto-commit, AI agent defaults, telemetry consent, release channel, update checks, file visibility in All Notes, multi-workspace. The date format is `date_display_format`. The file is `settings.json` in the app config directory under the namespace `io.github.hdoria.metis` (dev builds use `io.github.hdoria.metis.dev`, or set `METIS_APP_CONFIG_NAMESPACE`). The same directory holds `vaults.json`, `last-vault.txt`, `window-state.json`, `ai-workspace-sessions.json` and `ai-provider-secrets.json`. The list is `mcp-server/app-config-policy.json`, shared by the Rust app and the MCP server.

**Vault config** applies to one vault on one machine: zoom, view mode, editor mode, note layout, tag and status colors, property display modes, Inbox and All Notes column choices, the git setup prompt, the AI agent permission mode. The shape is `VaultConfig` in `src/types.ts`. It is stored in `localStorage` under `metis:vault-config:<vault path>` by `src/hooks/useVaultConfig.ts`, and modules read it through `src/utils/vaultConfigStore.ts`.

**The vault itself** carries what should travel with the files: types, views, `AGENTS.md`.

Things that bite:

- Vault config never syncs. If Sumi's status colors should look the same on Helena's and Rafael's machines, they belong in the vault, and today there is no such field.
- `normalize_settings` in Rust runs on every read and every save. A field you add without a normalizer goes to disk exactly as the UI sent it.
- Never read or write another application's config directory. The namespace exists so dev builds and tests cannot touch a real user's settings.
- The scan cache lives outside the vault in `~/.metis/cache`, one file per vault path hash. Override it with `METIS_CACHE_DIR` in tests.

## The vault backend

`VaultBackend` is the seam between the UI and wherever the vault lives. Everything the UI does to files goes through it. Types are in `src/lib/vaultBackend/types.ts`; the factory is `createVaultBackend` in `src/lib/vaultBackend/index.ts`.

| Kind | When | Implementation |
| --- | --- | --- |
| `tauri` | Running inside the desktop app | `createCommandVaultBackend` over Tauri `invoke`, backed by the Rust vault crate |
| `remote` | Web build with `METIS_REMOTE_URL` and `METIS_REMOTE_TOKEN` on `window` | `packages/collab-client/src/remoteVaultBackend.ts`, talking to `apps/server` |
| `mock` | Browser without a remote, and most unit tests | `createCommandVaultBackend` over `mockInvoke` from `src/mock-tauri/` |

The interface:

- `files`: `list`, `reload`, `reloadEntry`, `read`, `write`, `rename`, `renameFolder`, `createFolder`, `deleteFolder`, `delete`, `search`, `saveAttachment`.
- `chrome`: `listFolders`, `listViews`.
- `collab`: open a note as a live Yjs document. `null` on `tauri` and `mock`.
- `snapshot()`: the cached scan for instant startup. Desktop only.
- `capabilities`: `collaboration`, `atomicRevisions`, `attachments`.

Writes are revision-checked. `read` returns a `revision`; pass it back as `baseRevision` on `write` and the write only lands if the file has not changed. `baseRevision: null` means "create, fail if it exists". Omitting it is an unconditional overwrite. The result is either `written` with the new revision or `conflict` with the current file and, on the remote, the path of the conflict copy it kept.

Things that bite:

- Revisions are opaque. On `tauri` and `mock` they are a content hash (`h1-` plus cyrb53, `contentRevision.ts`) and the check is compare-then-write in the client, so `atomicRevisions` is `false`. On `remote` the server issues them and enforces the check. Never parse a revision or compare two by anything but equality.
- On the web, the collaborative document is the main write path. Markdown files stay canonical for git, export and desktop; `packages/markdown-yjs` converts between the two.
- `reload` forces a full rescan on desktop and returns cached data elsewhere. After saving one note, call `reloadEntry` for that path.
- Bump `VAULT_BACKEND_INTERFACE_VERSION` when the interface changes shape.

## Platform capabilities

`resolvePlatformCapabilities` in `src/lib/platformCapabilities.ts` turns the backend kind into feature flags. Components check the flag.

| Capability | `tauri` | `mock` | `remote` |
| --- | --- | --- | --- |
| `git` | yes | yes | no |
| `mcp` | yes | yes | no |
| `updater` | yes | no | no |
| `multiWindow` | yes | yes | no |
| `openCode` | yes | yes | no |
| `cliAgents` | yes | yes | no |
| `perNoteEditors` | no | no | yes |
| `offlineRead` | no | no | yes |

`mock` behaves like desktop on purpose, so unit tests exercise the full desktop surface. `perNoteEditors` is there because each Yjs binding needs its own BlockNote instance; desktop shares one editor and swaps content. `offlineRead` turns on the service worker in `src/lib/offline/`, which caches the shell and recent notes, and the offline outbox ([ADR 0315](adr/0315-web-offline-edits-outbox.md)): offline, note edits and new notes wait in IndexedDB (`offlineEdits.ts`) and are replayed with their base revision on reconnect (`offlineEditReplay.ts`), while renames, deletes, property edits and attachments stay refused.

Things that bite:

- Checking `isTauri()` inside a component bypasses this table, and a `mock` test run will not catch what the `remote` build then shows. Add a capability instead.
- `resolveBrowserBackendKind` and `hasRemoteVault` both look at the same two window globals. If you add a third way to configure a remote, update both.
- Opening a link or file through the system opener can fail (Linux without `xdg-open` reports "No such file or directory"). `openExternalUrl` in `src/utils/url.ts` never rejects: it returns `"failed"`, copies the link to the clipboard and calls `reportExternalOpenFailure`, which `useExternalOpenFailureToast` shows as a toast. Fire-and-forget file opens go through `openLocalFileOrReport`.

## The MCP tool surface

`mcp-server/` is a Node stdio MCP server that gives AI agents direct access to the vault. It works on files on disk and does not go through `VaultEntry` or the Rust parser.

| Tool | Does |
| --- | --- |
| `search_notes` | Case-insensitive title and content search, default 10 results |
| `get_vault_context` | Types in use, note count, top folders, 20 most recent notes, `AGENTS.md` |
| `list_vaults` | Active vaults and whether each has `AGENTS.md` |
| `attach_vault` | Register an existing local folder as a mounted vault |
| `clone_vault` | `git clone` with the system git, then register it. Rejects an existing destination. |
| `get_note` | Parsed frontmatter, content and `mtimeMs` |
| `create_note` | New `.md` file. Never overwrites. With no `content`, writes `type:`, the type's instance defaults and an H1. |
| `update_note` | Replace the whole file. Pass `expectedMtime` from `get_note` to fail on a concurrent edit. |
| `append_to_note` | Append Markdown to the end of the body |
| `open_note` | Ask the running app to open a note in a tab |
| `highlight_editor` | Flash `editor`, `tab`, `properties` or `notelist` in the app |
| `refresh_vault` | Ask the app to rescan, optionally for one path |

Tool definitions are in `mcp-server/index.js`; the shared implementation is `tool-service.js`; file operations are `vault.js`; vault discovery is `vault-path.js` (reads `VAULT_PATH` or `VAULT_PATHS`); attach and clone are `vault-lifecycle.js`.

The app talks to it through `mcp-server/ws-bridge.js`, which the desktop spawns with the active vault paths (`spawn_ws_bridge_with_paths` in `src-tauri/src/mcp.rs`). Port 9730 is the tool bridge (`{id, tool, args}` in, `{id, result}` out), used by `src/hooks/useMcpBridge.ts`. Port 9731 is the UI bridge: `open_note`, `highlight_editor` and `refresh_vault` arrive there as `ui_action` broadcasts, handled in `src/hooks/useAiActivity.ts`. The "Install MCP" command writes a `metis` server entry into the agent config files listed in `src-tauri/src/mcp.rs` (Claude, Gemini, Cursor and the generic `~/.config/mcp/mcp.json`). That only happens when the user runs the command.

A typical agent flow for Sumi:

1. `get_vault_context` to learn the types (Person, Project, Procedure) and read `AGENTS.md`.
2. `create_note` with path `event-partners-meeting-2026-03-02.md` and full content, including `type: Event` and an H1.
3. `refresh_vault`, then `open_note` so Helena sees it.

Things that bite:

- Every path is resolved with `realpath` and checked against the vault root. Symlinks out of the vault are rejected.
- Writes go to a temp file and are renamed into place, so a crash never leaves half a note.
- The MCP server reads the disk. It cannot see the editor buffer. If the user has unsaved edits, `update_note` can overwrite what they see. That is what `expectedMtime` is for; use it.
- Call `refresh_vault` after writing so the note list and views update right away. The file watcher gets there too, later.
- `search_notes` is a linear scan that stops at `limit`. It returns the first matches it reaches, in file order, with no ranking.
- `mcp-server/type-instance-defaults.mjs` imports `../src/utils/typeInstanceDefaults.mjs` by relative path. Move the shared file and the MCP import breaks.
