# Use wikilinks

Generated from `site/guides/use-wikilinks.md` for the docs route `/guides/use-wikilinks`.

# Use wikilinks

A wikilink points at another note by its path stem, which is the vault-relative path without the `.md`. `[[person-helena-sumi]]` resolves to `person-helena-sumi.md`, wherever it sits in the vault.

```md
Helena ([[person-helena-sumi]]) argued the preliminary objection in
[[project-aurora-labor-defense]]. Deadline control stays with
[[person-caio-mendes|Caio]].
```

The pipe sets the display text. Without it, Métis shows the last path segment with dashes turned into spaces.

## Let autocomplete pick the target

Type `[[` in the editor and the suggestion list opens right away, before you type anything. `@` opens the same list after two characters. Both insert a wikilink.

The list matches your query against the note title, its aliases, its type and its path, and shows up to ten results. When two notes share a title, Métis appends the parent folder so you can tell `Deadlines (project-aurora-labor-defense)` from `Deadlines (project-lins-estate)`.

Type a name that does not exist yet and the last item becomes **Create a new note called "Padaria Aurora"**. Picking it creates the note and links to it in one step, which is the fastest way to grow a vault while you write.

## Links in frontmatter are relationships

Métis reads any frontmatter field whose value contains a wikilink as a relationship, so the field name is yours to choose:

```yaml
---
type: Note
belongs_to: "[[project-vale-norte-contract]]"
related_to:
  - "[[topic-plain-language-contracts]]"
  - "[[person-rafael-okada]]"
reviewed_by: "[[person-helena-sumi]]"
---
```

Three names carry extra meaning. `belongs_to` is the parent link, `has` (and any `has_*` field) is the child link, and `related_to` is the general connection. Anything else, such as `reviewed_by` above, is kept and shown under its own label. Incoming `belongs_to` links appear on the other note as **Children**, and incoming `related_to` links as **Referenced by**.

Quote the value. `belongs_to: [[project-lins-estate]]` is ambiguous YAML, so write `belongs_to: "[[project-lins-estate]]"`. Use a YAML list when a field holds more than one target, as in `related_to` above.

## Body or frontmatter

Put the link in the body when the connection is part of the sentence. Put it in frontmatter when you want to filter on it later: a custom view can ask for notes whose `belongs_to` contains `project-aurora-labor-defense`, and it cannot ask that of a sentence.

Doing both is normal. Rafael's note on the Vale Norte dispute carries `belongs_to` in frontmatter and still mentions `[[person-livia-prado]]` in the paragraph about billing.

## Renames keep the links

Rename a note inside Métis and it rewrites every wikilink that pointed at the old stem. Rename the file outside the app and Métis notices on the next window focus, using Git to spot the rename, and offers to update the links for you.

That is the main reason to pick a filename you can live with. Métis repairs links, and it cannot repair a title that told you nothing.

See [Relationships](/concepts/relationships) for how these links feed the properties panel and backlinks, and [View Filters](/reference/view-filters) for filtering on relationship fields.