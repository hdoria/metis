---
status: accepted
date: 2026-11-14
---

# 0006. Types and views are files in the vault

## Context

Métis groups notes by type (Person, Project, Procedure, Measure) and shows saved views like "Active projects". Both are configuration, and configuration usually ends up in an app database or a settings file.

I want a vault to carry its own structure. If Sumi Advocacia defines a Matter type and a "Deadlines this week" view, a new laptop that clones the vault should see both without setting anything up.

## Decision

Types and views are files inside the vault.

- A type is a Markdown note in `type/`, with `type: Type` in frontmatter plus display properties such as `icon`, `color` and `sidebar label`. `type/project.md` defines Project; its body is a normal note that explains what the type is for.
- A view is a YAML file in `views/`, for example `views/active-projects.yml` with `name`, `icon`, `color`, `sort` and a `filters` tree of `field`, `op` and `value`. Rust reads and writes them in `src-tauri/src/vault/views.rs`.

Older view formats get migrated in place on scan (`view_migration.rs`), so the files on disk always match the current shape.

## Consequences

What it costs:

- A type or a view can be broken by hand. The parser has to accept partial files and the UI has to show something sensible.
- Format changes need migrations that rewrite user files, and those rewrites show up in git.
- Two people editing the same view on two devices get a git conflict in a YAML file.

What it makes easy:

- Structure travels with the vault through git, like the notes.
- The mobile app reads the same `.yml` view files (`apps/mobile/src/workspace/mobileSavedViews.ts`), so saved views work there without a separate sync.
- An agent can create a type or a view by writing a file, with no API beyond the file system.
