# Métis desktop stability adaptations

## Approved scope

The user approved the recommendation to bring three focused Tolaria fixes into Métis: large-document guards, stable AI transcript scrolling, and visibility-based mounting of embedded whiteboards. This document records the accepted scope and implementation decisions. Kanban, mobile, Windows/Wry, branding, dependencies and release packaging are outside this work.

## Approach

Adapt the relevant changes against Métis components and regression tests. A broad upstream merge would also import unrelated product, integration and identity changes; copying only a final component would omit its supporting contracts and tests. Keep small logical commits with upstream references.

## Required behavior

- Detect documents with at least 1,000,000 JavaScript string units or any line with at least 100,000 units, using a linear scan without splitting the entire document into an array.
- HTML exceeding either limit must show an accessible, localized Métis fallback without sanitizing/constructing iframe content. Preserve existing sandbox, referrer policy, focus handling and export root for supported content.
- Raw documents exceeding either limit must show that fallback before CodeMirror/editor hooks initialize. Preserve original content, pending saves and ordinary editing when changing between supported/oversized notes. Split the active editor into a child component to preserve React hook order.
- AI history scrolls only its own container. Follow appended/streamed messages when the user was within 24 pixels of the bottom; preserve their position when reading earlier messages. Changing activity or unrelated callbacks must not force a scroll. Keep the existing history memoization behavior.
- Embedded whiteboards initialize within 600 pixels of visibility, reserve their configured width/height before activation, and remain mounted afterward. Without IntersectionObserver they initialize normally. Preserve snapshot/size updates, export behavior and Markdown durability for never-visited boards.
- Keep Métis display identity, io.github.hdoria.metis configuration, locale placeholders, Sentry consent and signed updater unchanged. No dependencies or native Rust changes are planned.

## Acceptance and stopping condition

Boundary tests, component regression tests and existing affected editor/export tests pass; lint, 21-locale validation, full root test command and production frontend build pass; independent reviews approve the individual changes and combined diff; the verified changes reach main with successful hosted CI. Record actual outcomes and any platform limitations. Test only disposable fixture vaults.

## Primary references

- Large documents: https://github.com/refactoringhq/tolaria/commit/0879118c013aa8a43b765e4b0845c12750fe3b28
- AI scroll: https://github.com/refactoringhq/tolaria/commit/4b29d05d7d9020fe581e04992f7d8ddcbf0f4aaf and https://github.com/refactoringhq/tolaria/commit/95e46c5434a6ff3da3afd90fab0423580385754e
- Whiteboard visibility: https://github.com/refactoringhq/tolaria/commit/275cb3eb1191eb57a0958e1aa87cf053d1bd3e21
