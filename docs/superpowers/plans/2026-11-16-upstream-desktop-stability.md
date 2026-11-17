# Upstream desktop stability implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adapt the three desktop stability fixes approved by the user without importing unrelated Tolaria changes.

**Architecture:** Add one shared document-size predicate/fallback, stabilize the existing AI history container, and defer embedded whiteboard runtime mounting while preserving its mutation/export contracts. Implement and review each independent task sequentially, then verify the combined changes.

**Tech Stack:** Existing React 19, TypeScript, Vitest, CodeMirror, tldraw, Playwright and pnpm; no dependency changes.

**Spec:** `docs/superpowers/specs/2026-11-16-upstream-desktop-stability-design.md`

## Global Constraints

- Keep Métis display identity, io.github.hdoria.metis configuration, locale placeholders, Sentry consent and signed updater unchanged. No dependencies or native Rust changes are planned.
- Test only disposable fixture vaults. Preserve existing editor save/read-only behavior and whiteboard mutation guards.
- Scope is only the three approved desktop fixes; no Kanban, mobile, Windows/Wry, icon redesign or new release/package version.
- Root owns integration and pushes; workers commit only their assigned files and never push or spawn agents.

## Review Focus

- A supported Raw document with pending edits switches to an oversized note: flush only the original path/content, never overwrite or truncate the large note (Task 1 regression).
- Document size exactly on either boundary, multiline totals, final lines and Unicode strings behave consistently (Task 1 predicate tests).
- Streaming, activity changes and unstable parent callbacks cannot pull a reader away from earlier AI messages (Task 2 component tests).
- Whiteboards without IntersectionObserver remain usable; leaving the viewport after activation never discards their drawing (Task 3 component tests).
- Printing/exporting a note with a never-visited whiteboard cannot silently replace its drawing with an empty placeholder (Task 3 export investigation and regression).

---

### Task 1: Guard oversized HTML and Raw documents

**Files:** Create `src/utils/largeTextDocument.ts`, `src/utils/largeTextDocument.test.ts`, `src/components/LargeDocumentFallback.tsx`, `src/components/HtmlFilePreview.test.tsx`, `src/components/RawEditorView.largeDocument.test.tsx`; modify `src/components/HtmlFilePreview.tsx`, `src/components/RawEditorView.tsx` and the existing 21 `src/lib/locales/*.json` catalogs. Existing Raw editor tests may gain targeted save-transition cases.

**Interfaces:** Export `LARGE_TEXT_DOCUMENT_LIMIT = 1_000_000`, `LONG_TEXT_LINE_LIMIT = 100_000`, `isLargeTextDocument(content: string): boolean`; `LargeDocumentFallback({ locale?: AppLocale })` uses `filePreview.largeDocumentTitle` and `filePreview.largeDocumentDescription`. HTML locale comes from existing `useAppLocale`; Raw keeps its locale prop.

- [x] Write predicate boundary and component tests first; prove they fail because the guard/fallback is absent. Include no parsing/iframe/CodeMirror for large content, ordinary content rendering, locale use and small/large note transitions with pending-save protection.
- [x] Implement the linear predicate and accessible shared fallback; adapt upstream logic with Métis copy in all existing catalogs, preserving locale placeholders and normal HTML/Raw behavior. No unrelated import reformatting.
- [x] Run new tests plus existing Raw editor, HTML sanitizer and locale validation tests; record exact commands/results and red/green evidence in the task report.
- [x] Commit only assigned paths with `fix(editor): guard oversized html and raw documents` and upstream attribution; await independent spec/quality review.

### Task 2: Respect the reader's AI transcript position

**Files:** Modify `src/components/AiPanelChrome.tsx`, `src/components/AiPanelChrome.performance.test.tsx`; create `src/components/aiPanelScroll.ts` and `src/components/aiPanelScroll.test.ts` if the pure helper warrants separate tests.

**Interfaces:** Existing `AiPanelMessageHistory` props and `onScrollStateChange` contract remain unchanged. A pure helper may expose `isNearBottom({ scrollHeight, clientHeight, scrollTop }): boolean` with a 24-pixel inclusive threshold; no other task depends on it.

- [x] Add failing tests for following at/below the threshold, preserving position above it, activity-only changes, callback-only changes and existing composer/history memoization.
- [x] Adapt both upstream scroll changes: track whether the reader was near the bottom, update only the container's scrollTop, preserve callback semantics and avoid ancestor/smooth scroll side effects.
- [x] Run focused AI history tests, record red/green outcomes and check no new message rerenders while typing.
- [x] Commit assigned paths with `fix(ai): preserve transcript scroll while reading history` and references to both upstream commits; await independent spec/quality review.

### Task 3: Defer offscreen embedded whiteboards safely

**Files:** Modify `src/components/TldrawBlockView.tsx`, its test, `src/components/TldrawWhiteboard.tsx` and its test, `src/utils/notePdfExport.ts` and its test; create `src/utils/notePdfPreparation.ts` and its test. Narrowly update `tests/smoke/tldraw-whiteboard-notes.spec.ts` for visibility/export coverage. Snapshot-readiness wiring in `src/components/useTldrawBoardStore.ts` is allowed only if required to report actual snapshot restoration.

**Interfaces:** Keep `TldrawBlockView` props and `updateTldrawBlockPropsSafely` calls unchanged. Observer rootMargin is `600px`; placeholders use the existing whiteboard sizing conventions. Do not alter `TldrawWhiteboard` licensing/dialog/permission behavior. Export `registerNotePdfPreparation(element: HTMLElement, prepare: () => Promise<void>): () => void` and `prepareNotePdfExport(root: HTMLElement): Promise<void>` from the new utility; only participants contained in the active PDF export root are prepared. Add optional readiness notification to `TldrawWhiteboard` after the real editor mounts and its saved snapshot is restored, preserving existing onMount guard cleanup. No new guarantee about remote image/network completion.

- [x] Add failing tests: no runtime before proximity; activate on observer intersection; preserve saved dimensions/snapshot; retain runtime after leaving; disconnect on cleanup; eager fallback if observer unavailable; never mutate saved block merely by showing a placeholder.
- [x] Implement visibility-based activation, keeping the module lazy and activation sticky. Register block preparation to activate and await actual readiness; settle/reject on unmount or load failure instead of hanging. Await preparation inside the existing PDF export cleanup/error path, after save cancellation is resolved and before the two-frame wait/export callback. Generic no-board export stays immediate. Add regressions for all these cases.
- [x] Run component/mutation/export tests and the real-browser fixture-vault whiteboard regression; preserve Markdown snapshots and avoid wholesale upstream smoke formatting changes.
- [x] Commit assigned paths with `perf(editor): defer offscreen embedded whiteboards` plus upstream attribution; await independent spec/quality review.

### Integration and delivery

- [x] Independently review each task, then run lint, locale validation, the full `pnpm test`, and `NODE_OPTIONS=--max-old-space-size=4096 pnpm build` on the integrated result. Use targeted CodeScene MCP review and preserve the pre-push hook.
- [x] Obtain a fresh-context combined review; resolve material findings with focused regressions. Record tests, limitations, commits and rulings in the plan ledger.
- [ ] Integrate the verified branch into main without a PR, push once and confirm hosted CI/Codacy outcomes. Preserve the existing untracked research note when bringing documentation back to the source checkout.

## Reviewed implementation record

- Large-document guard: `40f1a3f`, 63 focused tests; independent review approved.
- AI scrolling: `c961d5a` and subscriber correction `a60013e`, 54 focused tests; independent review and scoped re-review approved.
- Whiteboards/PDF: `2d91e28` and lifecycle decomposition `b1fb0a0`, 64 focused tests and three real Chromium fixture-vault regressions; independent review and scoped re-review approved.
- Final whole-branch review found no Critical/Important issue. CodeScene checked all 21 eligible changed files with no introduced degradation.
- Integrated lint, 21 catalogs and 18 hook tests passed. The first full-suite attempt encountered documented macOS sleep intervals; focused recovery of all four affected files passed 21 tests. The full rerun with two workers and the existing CI timeout passed 7,643 tests with three existing skips: frontend 6,460, release scripts 79, web configuration 45, server 1,055 and development mock 4. Production build passed with the existing 4 GiB Node heap setting. Hosted verification remains the delivery gate; its result for the pushed commit is recorded in the final handoff and GitHub Actions.
- Native-host PDF files/dialogs and non-Chromium engines are unverified. No installer or version bump is part of this work. Optional visible recovery after a failed deferred module import remains a follow-up; PDF preparation rejects that failure.

### Implementation decisions

1. Continue under the user's existing approval for all three adaptations; no repeated approval round. If misunderstood, scope would need rework.
2. Use a managed isolated worktree and sequential implementation/review; this costs extra setup and review time while protecting the original checkout.
3. Add explicit PDF preparation because visibility deferral alone omits never-visited drawings. Export now waits for editor readiness and rejects failed preparation.
4. Preserve the identical untracked research note through comparison and an external backup before integration; a differing copy must stop removal.
5. Keep the existing release/version unchanged; installed applications do not receive these source changes through a new installer in this task.
6. Preserve the existing keyed RawEditorView caller rather than broaden generic CodeMirror lifecycle behavior; future cross-note callers must retain that identity contract.
