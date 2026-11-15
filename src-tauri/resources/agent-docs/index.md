# Métis agent docs

Generated from the Markdown pages in site/ so an agent running inside a vault can read the product docs offline.

Read this map first. For anything specific, run `rg` across this folder.

Asked to restructure a vault (types, relationships, where notes should live, how to make it readable for people and agents)? Open `pages/templates/vault-templates.md`, then the concept pages for types, relationships, properties, the Inbox, archiving and custom views.

## Start

- [First launch](pages/start/first-launch.md), route `/start/first-launch`
- [The starter vault](pages/start/getting-started-vault.md), route `/start/getting-started-vault`
- [Install Métis](pages/start/install.md), route `/start/install`
- [Open or create a vault](pages/start/open-or-create-vault.md), route `/start/open-or-create-vault`

## Concepts

- [AI](pages/concepts/ai.md), route `/concepts/ai`
- [Editor](pages/concepts/editor.md), route `/concepts/editor`
- [Files and media](pages/concepts/files-and-media.md), route `/concepts/files-and-media`
- [Git](pages/concepts/git.md), route `/concepts/git`
- [Inbox](pages/concepts/inbox.md), route `/concepts/inbox`
- [Notes](pages/concepts/notes.md), route `/concepts/notes`
- [Properties](pages/concepts/properties.md), route `/concepts/properties`
- [Relationships](pages/concepts/relationships.md), route `/concepts/relationships`
- [Spreadsheets](pages/concepts/spreadsheets.md), route `/concepts/spreadsheets`
- [Types](pages/concepts/types.md), route `/concepts/types`
- [Vaults](pages/concepts/vaults.md), route `/concepts/vaults`

## Guides

- [Build custom views](pages/guides/build-custom-views.md), route `/guides/build-custom-views`
- [Capture a note](pages/guides/capture-a-note.md), route `/guides/capture-a-note`
- [Commit and push](pages/guides/commit-and-push.md), route `/guides/commit-and-push`
- [Set up AI models](pages/guides/configure-ai-models.md), route `/guides/configure-ai-models`
- [Add a Git remote](pages/guides/connect-a-git-remote.md), route `/guides/connect-a-git-remote`
- [Create types](pages/guides/create-types.md), route `/guides/create-types`
- [Manage display preferences](pages/guides/manage-display-preferences.md), route `/guides/manage-display-preferences`
- [Organize the Inbox](pages/guides/organize-inbox.md), route `/guides/organize-inbox`
- [Ask the AI](pages/guides/use-ai-panel.md), route `/guides/use-ai-panel`
- [Use the command palette](pages/guides/use-command-palette.md), route `/guides/use-command-palette`
- [Use HTML Blocks](pages/guides/use-html-blocks.md), route `/guides/use-html-blocks`
- [Use media previews](pages/guides/use-media-previews.md), route `/guides/use-media-previews`
- [Use The Rich Editor](pages/guides/use-rich-editor.md), route `/guides/use-rich-editor`
- [Use Spreadsheets](pages/guides/use-spreadsheets.md), route `/guides/use-spreadsheets`
- [Navigate a note by heading](pages/guides/use-table-of-contents.md), route `/guides/use-table-of-contents`
- [Use wikilinks](pages/guides/use-wikilinks.md), route `/guides/use-wikilinks`

## Templates

- [Vault templates](pages/templates/vault-templates.md), route `/templates/vault-templates`

## Reference

- [Contributing](pages/reference/contribute.md), route `/reference/contribute`
- [Editing these docs](pages/reference/docs-maintenance.md), route `/reference/docs-maintenance`
- [Files on disk](pages/reference/file-layout.md), route `/reference/file-layout`
- [Frontmatter keys](pages/reference/frontmatter-fields.md), route `/reference/frontmatter-fields`
- [Keyboard shortcuts](pages/reference/keyboard-shortcuts.md), route `/reference/keyboard-shortcuts`
- [Releases and updates](pages/reference/release-channels.md), route `/reference/release-channels`
- [Spreadsheet File Format](pages/reference/spreadsheet-format.md), route `/reference/spreadsheet-format`
- [Spreadsheet Formulas](pages/reference/spreadsheet-functions.md), route `/reference/spreadsheet-functions`
- [Platforms](pages/reference/supported-platforms.md), route `/reference/supported-platforms`
- [Vault Expressions](pages/reference/vault-expressions.md), route `/reference/vault-expressions`
- [View filters](pages/reference/view-filters.md), route `/reference/view-filters`

## Troubleshooting

- [Agent not detected](pages/troubleshooting/ai-agent-not-found.md), route `/troubleshooting/ai-agent-not-found`
- [Git asks for credentials](pages/troubleshooting/git-auth.md), route `/troubleshooting/git-auth`
- [Model provider errors](pages/troubleshooting/model-provider-connection.md), route `/troubleshooting/model-provider-connection`
- [Merge conflicts](pages/troubleshooting/sync-conflicts.md), route `/troubleshooting/sync-conflicts`
- [Vault won't open](pages/troubleshooting/vault-not-loading.md), route `/troubleshooting/vault-not-loading`

## Generated Files

- `all.md`: every page in one file, for a single full read.
- `search-index.json`: title, headings, section, path and URL of each page.
- `<section>.md`: the pages of one section joined together.
- `pages/`: one file per docs page, mirroring site/.
