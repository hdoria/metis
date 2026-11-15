# Relationships

Generated from `site/concepts/relationships.md` for the docs route `/concepts/relationships`.

# Relationships

A relationship is a frontmatter field whose value contains wikilinks. That is the whole rule. Métis does not keep a separate link table, and there is no schema to register a relationship in before you use it.

```yaml
---
type: Project
status: Active
belongs_to:
  - "[[area-litigation]]"
related_to:
  - "[[person-bianca-torres]]"
  - "[[project-lins-estate]]"
blocked_by:
  - "[[procedure-new-client-intake]]"
---
```

Four fields there, four relationships. A field can hold one link or a list.

## The three Métis knows by name

`belongs_to`, `related_to` and `has` are recognized, and so is any field starting with `has_` (`has_filings`, `has_hearings`). Everything else, `blocked_by` included, is a custom relationship. Custom fields behave the same way; they just do not get a named inverse.

## Inverses come for free

Write the link once and the other note shows it from its side. You never hand-maintain a reverse link.

| Field on note A pointing at B | What B shows |
| --- | --- |
| `belongs_to` | **Children** |
| `related_to` | **Referenced by** |
| `belongs_to` or `related_to` from an Event | **Events** |
| any custom field, say `blocked_by` | **← Blocked by** |

So `area-litigation.md` lists Aurora and Vale Norte under **Children** without a word of frontmatter of its own. And *Partners meeting 2026-03-02*, being an Event, shows up under **Events** on every note it points at, which is what you want from a calendar entry.

The properties panel orders those groups the same way every time: Children, Events, Referenced by, then custom labels alphabetically.

## Body links are a different thing

A `[[wikilink]]` in a paragraph is a reference. It appears under **Backlinks** in the properties panel, with the sentence around it for context, and it stays out of filters and relationship navigation.

Helena writes `[[person-bianca-torres]]` in a paragraph when Bianca happened to take a call. When Bianca takes over the Lins inventory, Helena adds `related_to: "[[person-bianca-torres]]"` to the matter's frontmatter, and from then on a view can filter the firm's matters by Bianca.

## Neighborhood

The editor toolbar has **Open note's neighborhood**, which turns the note list into the graph around the current note. Both directions, outgoing and inverse. Escape takes you back where you were.

[Use wikilinks](/guides/use-wikilinks) covers link syntax and resolution.