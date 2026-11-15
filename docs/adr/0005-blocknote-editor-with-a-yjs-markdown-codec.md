---
status: accepted
date: 2026-11-14
---

# 0005. BlockNote editor with a Yjs and Markdown codec

## Context

The window needs a block editor. The disk needs a plain Markdown file whose git diff shows only what changed. BlockNote edits a tree of blocks. The file is text. Every save crosses that gap, and a careless serializer turns a one-word change into a rewritten file.

The web build adds a second problem. Bianca and Caio can both have `project-lins-estate.md` open in a browser, and their edits have to meet somewhere before they reach the file.

## Decision

The editor is BlockNote (`@blocknote/core`, `@blocknote/react`) everywhere. What sits behind it depends on where the note was opened.

On the desktop, with a local vault, there is no Yjs. The editor serializes through `src/utils/richEditorMarkdown.ts` and the UI sends the Markdown to Rust, which writes the file.

A note opened through the Métis server is shared as a Yjs document of format `metis.blocknote/1` (`DOC_FORMAT` in `packages/protocol`). The body is the `Y.XmlFragment` that BlockNote's collaboration binding edits. The frontmatter is a `Y.Text` holding the YAML block as it appears in the file. A small `meta` map records the format, the revision of the file the document was last reconciled with, and the path of a conflict copy when there is one.

`packages/markdown-yjs` converts in both directions. `NoteCodec` reuses the desktop serializer on an editor that is never mounted, so a web edit and a desktop edit produce the same bytes. On the way back to disk, `preserveSource` keeps every untouched line as it was, and `FileContent.preserved` says whether that worked. When git brings a new version of the file while the document is open, `reconcile` and `merge3` merge it line by line or fork a conflict copy.

The Markdown file stays the source of truth in both cases. The Yjs document is server state that can be rebuilt from the file.

## Consequences

What it costs:

- Some Markdown has no clean block equivalent. Each such construct needs source preservation or a case in the round-trip tests under `packages/markdown-yjs/test`.
- Node has no `document`, and BlockNote needs one to parse. `headlessDom.ts` borrows a jsdom window, so the server carries jsdom.
- Two people editing the same frontmatter property merge as text. The merged YAML can be invalid.

What it makes easy:

- Editing a note in Métis gives a small, readable git diff.
- Desktop and web write a note the same way, because they share one serializer.
- Live editing in the browser is standard Yjs sync, and cursors and presence ride on Yjs awareness.
