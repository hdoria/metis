# Editing these docs

Generated from `site/reference/docs-maintenance.md` for the docs route `/reference/docs-maintenance`.

# Editing these docs

The docs live in `site/`, inside the app repo, so a behavior change and its documentation travel in the same commit. One folder per section: `start/`, `concepts/`, `guides/`, `templates/`, `reference/`, `troubleshooting/`. The sidebar is `site/.vitepress/config.ts`, and a new page only shows up once you add it there.

## Commands

```sh
pnpm docs:dev    # local preview on 127.0.0.1
pnpm docs:build  # pnpm agent-docs, then vitepress build site
```

`pnpm agent-docs` runs `scripts/build-agent-docs.mjs`, which turns `site/` into the bundled copy at `src-tauri/resources/agent-docs/`. That copy is what the in-app AI agent reads, so a docs page you never build is a page the agent cannot see. `docs:build` runs it for you.

## What to update when

| You changed | Update |
| --- | --- |
| A frontmatter key or a vault file the app writes | [Frontmatter keys](frontmatter-fields.md), [Files on disk](file-layout.md) |
| A keybinding or a command | [Keyboard shortcuts](keyboard-shortcuts.md) |
| The view filter parser or evaluator | [View filters](view-filters.md) |
| The release pipeline or the updater | [Releases and updates](release-channels.md) |
| A build target or its prerequisites | [Platforms](supported-platforms.md) |
| A new failure mode a user can hit | a page under `troubleshooting/` |

## Writing rules

Reference pages state facts that someone can check against the code. If you cannot point at the line that implements a sentence, delete the sentence.

Use the exact UI label in **bold** when you name something a user clicks, copied from `src/lib/locales/en.json`. Keep links relative, such as `release-channels.md`, so VitePress and the bundled agent copy both resolve them.

One `# H1` per page. Write the actual command, path or key combination.