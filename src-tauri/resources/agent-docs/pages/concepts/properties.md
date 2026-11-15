# Properties

Generated from `site/concepts/properties.md` for the docs route `/concepts/properties`.

# Properties

A property is a frontmatter field Métis knows how to show, filter and edit. `status: Active` is a property. So is `hearing_date: 2026-04-14`. The file stays plain YAML either way.

## The panel

`Cmd+Shift+I` is **Toggle Properties Panel**. A note with no frontmatter shows **This note has no properties yet** and an **Initialize properties** button that writes the block for you.

Inside, each field gets an editor matched to its kind. **Add property** and **Delete property** do what they say. **Value type** picks how a field is edited and rendered:

| Value type | Behavior |
| --- | --- |
| Text | Free-form string |
| Tags | List, one chip per item |
| Number | Numeric input |
| Boolean | Yes or no |
| Status | Chip with a color you can set |
| Date | Date picker |
| URL | Link, clickable |
| Color | Color swatch |

That choice is remembered per vault, so once Lívia marks `invoice_total` as a Number it stays a Number across every billing note.

## Fields Métis writes for itself

Keys that start with `_` hold app state. They are plain YAML you can read in any editor, and the properties panel leaves them out of the editable list. Grouped by what they control:

- Look and placement: `_icon`, `_sidebar_label`, `_width`, `_display`
- Order: `_order`, `_sort`, `_favorite_index`
- Flags: `_archived`, `_favorite`, `_organized`
- Columns and pins: `_list_properties_display`, `_pinned_properties`

The one you will edit on purpose is `_list_properties_display`. Set it on a type definition and it picks the columns that note-list rows show for every note of that type. With `status` and `hearing_date` on the Project type, Caio can scan every open matter's next hearing from the list. A saved view can still bring its own column set.

## Quick adds

When a note lacks them, the panel offers one-click buttons for **Status**, **Date**, **URL** and **Icon**, each with its editor already attached. Nothing in the file format treats these four as special. Relationship fields get the same treatment for `belongs_to`, `related_to` and `has`, explained in [Relationships](/concepts/relationships).

## Using a property somewhere else

An HTML block on Lívia's billing dashboard can print values from any note:

```html
<h2>{{upper([[project-lins-estate]].status)}}</h2>
<p>Next hearing: {{formatDate([[project-aurora-labor-defense]].hearing_date, "short")}}</p>
<p>Owner: {{default(owner, "Unassigned")}}</p>
```

In a sheet note, `=[[project-lins-estate]].status` puts the Lins matter's status in a cell. The full HTML syntax is in [Vault expressions](/reference/vault-expressions); cell formulas are in [Spreadsheet formulas](/reference/spreadsheet-functions).

## Colliding keys

If two keys normalize to the same field, say `belongs to` and `belongs_to`, the panel shows **Colliding properties** and a link into the raw editor. It will not pick one for you. Fix the YAML by hand and the warning goes away.