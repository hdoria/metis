# Build custom views

Generated from `site/guides/build-custom-views.md` for the docs route `/guides/build-custom-views`.

# Build custom views

A view is a question you ask often enough that you want it on the sidebar. Métis stores each one as a YAML file in `views/` inside the vault, so views travel with the notes and go through Git like everything else.

## Write the question first

Before you touch the dialog, write the sentence the view answers. For Sumi Advocacia:

- Which matters are still open? (`type` equals `Project`, `status` not `Closed`)
- What is waiting on Caio for the Weekly deadline review? (`belongs_to` contains `procedure-weekly-deadline-review`)
- Which clause notes has nobody reviewed since the Vale Norte filing? (`reviewed_on` before a date)

A view that tries to answer three questions at once answers none of them well. Make a second view.

## Create one in the app

Click `+` on the **VIEWS** header in the sidebar (**Create view**). Name it, build the conditions, save. Right-click an existing view for **Edit view**, **Customize icon & color…** and **Delete view**. Double-click or press `F2` to rename it, which changes the display name and leaves the filename alone.

The builder gives you AND/OR groups: **Match all conditions** or **Match any condition**, plus **Add filter** and **Add group** for nesting. Eight operators are offered there: equals, does not equal, contains, does not contain, is empty, is not empty, before, after. There is a `.*` toggle per condition that treats your value as a case-insensitive regular expression.

Sorting and visible columns are not in that dialog. You set them from the note list once the view is selected, through the column picker (**Customize Active matters columns**) and the sort control. Both write back into the view file. Saving the view from the dialog afterwards clears the stored sort, so set sort last.

## The file

```yaml
name: Active matters
icon: gavel
color: blue
sort: "modified:desc"
listPropertiesDisplay:
  - status
  - belongs_to
filters:
  all:
    - field: type
      op: equals
      value: Project
    - any:
        - field: status
          op: equals
          value: Intake
        - field: status
          op: equals
          value: Litigation
```

`name` and `filters` are required. `filters` must hold exactly one `all` or `any` group at the root, and a group's children can be conditions or further groups with no depth limit. `order` controls the sidebar position. The filename has to end in `.yml`, and Métis derives it from the name when it creates the file (`active-matters.yml`).

Hand-editing gets you two operators the dialog does not offer, `any_of` and `none_of`, which take a YAML list:

```yaml
filters:
  all:
    - field: status
      op: any_of
      value: [Intake, Litigation, Appeal]
```

A view file Métis cannot parse is skipped quietly. It will not appear in the sidebar and no error is shown, so check the file when a view goes missing.

## Fields you can filter on

Built in: `type`, `status`, `title`, `filename`, `archived`, `favorite`, and `body` (the note snippet, not the whole file). Every other field name is matched against relationship keys first, then frontmatter property keys, which is how `belongs_to` and `reviewed_on` work. An unknown field behaves as empty.

List values, including multi-target relationships, are tested element by element, so `contains` on `related_to` matches when any target matches.

Archived notes are left out unless a condition mentions `archived`. Only Markdown notes are considered.

## Dates that keep moving

`before` and `after` accept relative values that resolve when the view runs:

- `today`, `yesterday`, `tomorrow`
- `3 days ago`, `one week ago`, `two months ago`
- `in 2 weeks`, `in 30 days`
- An absolute `2026-03-02`

So "contracts nobody has looked at since the quarter started" is `field: reviewed_on`, `op: before`, `value: one month ago`, and it stays true next month without editing. The value input in the dialog previews what it resolves to, and says so when it does not recognize the text.

Dates come from frontmatter properties you maintain, such as `hearing_date` or `reviewed_on`. There is no built-in filter field for file modification time, so a view cannot ask "changed this week" on its own.

More detail in [View Filters](/reference/view-filters), and [file layout](/reference/file-layout) for where `views/` sits in the vault.