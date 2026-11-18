# Saved View Kanban verification

Full local-check source: 02ebd22920f8c8b7679ef280393e371574c24a84.
Final integration source: e6e20e738551f65c88380cb40dd2bd93c7a0dacd.
All implementation task gates are independently approved. Whole-branch review and current-source main CI remain delivery gates.

## Behavior and persistence

Saved Views can explicitly select Kanban, group by a validated text property, move notes and retain empty columns/order. The existing collection, search, sort and editor remain in use. List is the default and the fallback for unsupported runtimes, remote/mock backends and windows at or below 640px. Fallback and discovery do not rewrite presentation.

Presentation lives in the existing View YAML. Note moves use the note's configured owner and inspect original YAML, not flattened index metadata. Guarded native writes compare the confirmed full-file revision and source under a cooperative worktree lock. Native receipts update confirmed state; pending drafts are not rebased from watcher data.

The raw-editor compatibility fix is c2a63f75e84782373465739c34fe0a4f38982c42: consume a fired debounce so unmount cannot publish an identical draft again. Genuine pending cleanup and explicit save remain covered.

## Local checks

| Command or group | Recorded result |
|---|---|
| pnpm test: desktop | 6,729 passed, 1 skipped, 692 files |
| pnpm test: Node packaging helpers | 79 passed |
| pnpm test: web configuration | 45 passed |
| pnpm test: server | 1,055 passed, 2 skipped; 94.74% statements |
| pnpm test: development mock | 4 passed |
| Mobile typecheck and lint | Passed |
| Mobile tests | 2,817 passed, 461 files |
| Rust fmt and check | Passed |
| Rust library tests | 1,251 passed, 2 ignored |
| Frontend lint, typecheck/build | Passed |
| Locale validation | 21 catalogs, 1,388 English keys |
| Kanban Chromium smoke | 11 passed |
| Existing compatibility Chromium smoke | 8 tagged cases plus 1 successful-pull case passed |
| Focused integration tests | 165 passed, 7 files |
| Committed CodeScene comparison | 19 eligible files passed, base54fb1f2..02ebd229 |

The desktop skip is an opt-in 6,000-line performance benchmark requiring METIS_PERF_TESTS=1. Server skips are the existing commit-on-write and background-push-success SSE cases. Rust ignores are existing Claude/Codex stdin probe entrypoints. These were not reported as passing.

An initial full desktop run exposed a List keyboard regression. After restoring explicit effective-presentation handling, the entire pnpm test invocation was rerun successfully. An overlapping ESLint traversal raced temporary Playwright output cleanup; final lint ran after the browser run. No threshold or exclusion was relaxed.

## Integration follow-up

The task review reproduced two current-state defects: an old reload could publish after A→B→A, and unloaded empty arrays could authorize a partial order. The follow-up isolates reload flights/publication by visit and mounted membership, adds positive entryMembershipReady independent of loading, preserves current partial confirmations, and gives a newer successful full publication precedence over older startup/reconciliation/progressive results. A capable saved View requests one existing verification reload when retained cached rows lack a current observation. Ordinary List cache behavior remains intact; no polling or writer API was added.

On follow-up source295e8db, 258 affected tests across12 files and14 Chromium board/pull cases passed, as did lint/build and CodeScene14fix/27task files. The prior full web/server/mobile/native counts above are historical evidence on their recorded revisions, not a claim they were rerun after this TypeScript-only fix. Current-source hosted CI remains a delivery gate.

The second follow-up, e6e20e7, distinguishes independently scanned owners from descendant projections. Parent reconciliation removes deleted derived child/grandchild rows while preserving independently scanned siblings. Full reload deduplicates physical paths before both publication and return, retains the most specific configured owner and keeps backend-relative paths owner-scoped. Final affected checks: 277 tests/15 files, 15 Chromium cases, lint/build, CodeScene seven fix files and 29 task files passed. The independent scoped review approved both findings without new breakage.

## Joined evidence

- Two independent Rust processes use the actual card/View commands and shared disposable worktree lock: busy, successful publication, stale old baselines, exact receipts and unchanged idempotence.
- A completed external edit with full restored mtime survives an old move. The browser gesture also completes an outside edit before drop and checks recent-write refresh.
- Real local bare-remote clones demonstrate guarded pull of both note and View, exact bytes, stale old observations and a clean receiver.
- The actual mobile repository output equals a shared 421-byte golden; the native View scanner reopens those bytes and verifies grouping, order and unknown fields.
- Browser fixtures enforce seeded source/revision/owner rules. They demonstrate UX and wiring, not OS durability.
- Two real browser pages demonstrate trusted storage-event delivery after owner policy changes, unchanged document bytes and no receiving-page persistence echo.

## Visual and interaction QA

Chromium desktop viewport is 1400x800 with a measured 300px collection panel. Light/dark, move menus, long titles, empty and incompatible lanes were viewed independently. The incompatible capture asserts full heading/card visibility. The 640x780 capture shows List without Kanban controls; widening restores the saved preference without a write.

Existing primary text tokens correct new small-text contrast locally: light labels/pending 12.2611:1, light counts/empty 11.2116:1, dark labels 12.2163:1, dark counts/empty 13.6422:1. The global palette is unchanged.

Component and browser checks cover keyboard menu moves, Tab/Shift+Tab during pending actions, pointer cancellation before and after activation, confirmed announcements, late-response ownership, focus after removal/reparenting and rejected moves. The standard DndKit cancellation retains its normal short click guard.

## Platform and storage limits

Verified on macOS 26.6 arm64 with Rust 1.100.0, headless Chromium, Vitest/JSDOM and disposable filesystem adapters/vaults. The newly added Rust dependencies had isolated locked-graph Rust1.77.2 probes; this is not a whole-app minimum-version certification.

No mounted native WebView, VoiceOver/other screen reader, physical iOS/Android device or Linux/Windows desktop run was performed. Existing desktop startup maintenance and settings fallback are not confined by the vault-instance argument, so the approved independent-process route was used.

The worktree lock protects updated cooperating Métis writers. A noncooperating editor or CLI Git can race after the final filesystem comparison. Offline clones meet through the existing pull flow. Updated clients must preserve portable View fields.

No Kanban release, installation or public distribution is part of this implementation. The previously verified private icon-fix app installation is separate. Public distribution remains subject to the existing whiteboard-license requirement.

## Review disposition

All implementation task gates through5c are approved. Whole-branch review is pending. Seven deferred items require explicit triage: backlink-scope zero-update success, mobile unknown high-precision Float values, qualified sibling column-label collision, English draggable role description, board search-close focus and wall-clock recent-write smoke timing. The seventh item is React act warnings from focus interactions in the new readiness rendering test. Existing Node/Babel/Vite notices are separately recorded.

## Process references

The implementation uses incremental commits, persistent evidence and independent reviews, informed by Anthropic's [long-running agent harness guidance](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) and Google's [small-change guidance](https://google.github.io/eng-practices/review/developer/small-cls.html) and [review criteria](https://google.github.io/eng-practices/review/reviewer/looking-for.html). These references do not replace the code and runtime checks above.
