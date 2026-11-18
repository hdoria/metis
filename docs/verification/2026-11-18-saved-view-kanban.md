# Saved View Kanban verification

Reviewed runtime repair source: `cf69fc41df415f375b16c9e9cbcdad29a33f558a`. The complete application aggregate with CI settings is on `ac4c177b81cdc190f5013efcc31fff327a62a9e2`, which repairs only test synchronization after the first hosted run. All implementation and independent repair reviews are approved. A fresh hosted main CI run remains the delivery gate; its exact SHA and result are recorded in the handoff.

## Resulting behavior

Saved Views can explicitly select Kanban, group by a validated text property, move notes and retain empty columns/order. Existing collection filters, search, sort and editor remain in use. List is the default and the fallback on unsupported runtimes, remote/mock backends and windows at or below 640px. Fallback and discovery do not rewrite presentation.

Presentation uses the existing View YAML. Moves inspect original note YAML and use the note's configured owner. Conditional native writes compare the confirmed full-file revision and source under a cooperative worktree lock. Exact publication receipts update confirmed state; watcher refreshes do not rebase pending drafts. Ordinary autosave retries only native busy responses with bounded delays and preserves the pending draft on exhaustion. Timer feedback belongs to its current editing context.

Entry and View publications are scoped to the current workspace visit and configured roots. View reads also have within-visit ordering. Positive membership readiness prevents incomplete cached/empty collections from authorizing a partial column order. Independently scanned nested owners survive parent reconciliation; derived rows are rebuilt and absolute physical paths are deduplicated before publication and return.

Changed View writes retain untouched numeric source tokens, including opaque high-precision decimals and exponents. Unsupported explicit native numeric tags/directives are refused before publication. Mobile edits preserve the same original numeric source. Shared cross-client output is 507 LF bytes with SHA-256 `20beee795060333cecf77d4b24f3972a9474f4674ba4e3ce13d14a0d6dcf8fdd`; the native scanner reopens the exact mobile-produced bytes.

The separate raw-editor compatibility fix consumes a fired debounce, preventing an identical false draft on unmount. Genuine pending cleanup and explicit save remain covered.

## Current local verification

| Check | Recorded result |
|---|---|
| Full `pnpm test`: desktop | 6,758 passed, 1 skipped, 694 files on ac4c177 with CI coverage/settings |
| Packaging helpers / web configuration / development mock | 79 / 45 / 4 passed in that aggregate |
| Server | 1,055 passed, 2 skipped, 49 files; 94.56% statements on ac4c177 |
| Final focused renderer/editor/View observation tests | 181 passed, five files on 21e6ec3; no unwrapped-act diagnostics |
| Mobile typecheck, lint and complete suite | Passed; 2,818 tests, 461 files |
| Related App/save/reload CI-repair tests | 221 passed, seven files on ac4c177; focused ESLint passed |
| Shared mobile producer/codec tests | 30 passed, two files |
| Rust fmt and locked check | Passed on committed macOS source |
| Rust library suite | 1,259 passed, 2 ignored on cf69fc4 |
| Frontend lint and build | Passed |
| Locale validation | 21 catalogs, 1,388 English keys |
| Chromium Kanban / mounted workspace / tagged pull | 16 passed, zero retries |
| Separately selected successful-pull Chromium case | 1 passed, zero retries |
| CodeScene hook tests | 26 passed, zero skipped on cf69fc4 |
| Actual CodeScene comparison 1c36918..cf69fc4 | 259 changed files, all 226 eligible checked; passed |
| CodeScene committed CI-test correction | 1cfa4b0..ac4c177 passed, one eligible file |
| Targeted CodeScene MCP review | Four original fix files and three repair targets scored 10.0, no findings |

The desktop skip is the existing opt-in 6,000-line performance benchmark (`METIS_PERF_TESTS=1`). Server skips are existing commit-on-write and background-push SSE cases. Native ignores are existing Claude/Codex subprocess entrypoints. They are not counted as passing. An older macOS Swift bridge run passed 99 tests in Task2b; no current full iOS app/device build is implied.

The current native aggregate and committed locked check verify cf69fc4 on macOS. Windows partial-failure states are injected through the actual production staging, destructor and reconciliation path on disposable macOS files. The Windows API adapter and Windows-only alternate-stream integration test were not executed; Linux/Windows runtime behavior was not exercised. The full aggregate on ac4c177 uses CI=true, two workers, the existing 30-second test timeout and coverage with unchanged source scope/thresholds. Frontend coverage is 86.68% statements, 77.98% branches, 89.06% functions and 90.10% lines; server coverage is 94.56%, 88.86%, 94.65% and 95.65% respectively. Both LCOV files are nonempty. Earlier mobile, native, focused View and Chromium results remain tied to their stated revisions; the CI repair changes no product code.

## Native metadata and durability

A disposable actual macOS save verifies the original explicit ACL, user xattr, exact new bytes, advanced modification time and a plain-file control. Metadata is copied and verified before checked publication. Unix inode change time participates in the final identity check. Windows supplies a same-volume backup to ReplaceFileW without permissive ignore flags. The recovery directory relinquishes recursive cleanup before the OS call. A failed replacement restores only the confirmed original identity through a no-clobber move. If restoration cannot be confirmed, both recoverable files are retained; successful-publication cleanup is best effort. Tests inject errors1176/1177, generic denial, success and a concurrently occupied target. This handles the documented [ReplaceFileW partial-failure states](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-replacefilew#return-value) without treating the macOS injection as Windows filesystem proof. Linux preserves observable attributes, including exposed POSIX ACLs, owner/group/mode, and refuses on observed copy/verification errors. These platform implementations are not interchangeable runtime proof.

Native durability tests use two independent processes and actual card/View commands against disposable worktrees: busy, successful publication, stale old observations, exact receipts and unchanged idempotence. A completed outside edit with restored full mtime survives an old move. Local bare-remote clones demonstrate guarded pull of both note and View, exact bytes and a clean receiver. Browser fixtures demonstrate UX and wiring separately from these native filesystem/process proofs.

Linux can hide privileged trusted/system attribute names from nonroot callers. Retention of such kernel-hidden metadata is not guaranteed by this unprivileged atomic replacement. Linux and Windows runtime checks remain outstanding. Official API references and the explicit decision/risk are retained with the delivery evidence.

## Visual and interaction QA

Chromium visual QA used a 1400x800 viewport with a measured 300px collection panel. Light/dark, move menus, long titles, empty and incompatible lanes were viewed independently. The incompatible capture checks full heading/card visibility. At 640x780 the UI uses List without Kanban controls; widening restores the saved preference without a write.

Existing primary text tokens improve only the new local small text: measured contrast is 12.2611:1 for light labels/pending, 11.2116:1 for light counts/empty, 12.2163:1 for dark labels and 13.6422:1 for dark counts/empty. The global palette is unchanged.

Tests cover pointer and keyboard moves, cancellation before/after activation, pending Tab/Shift+Tab, current-owner feedback and confirmed announcements, focus after removal/reparenting, unique sibling labels and Portuguese drag semantics. Actual Chromium Escape and the search shortcut return focus to populated and empty boards. The recent-write test installs renderer time before the first render, preserves real pointer gestures and checks restored filesystem mtime, outside bytes, updated column and exact writer count. Two browser pages verify storage-event delivery without receiver persistence echoes.

## Review and failed-run record

All per-task reviews approved their final scopes. Whole-branch review found 11 issues: native ACL/xattr loss, stale View observations, opaque decimal changes, false CodeScene rejection, backlink partial-success reporting, sibling label collision, English drag role, search-close focus, wall-clock smoke timing, React diagnostics and superseded autosave feedback. The first sequential fix wave closed nine original findings. Independent scoped review retained numeric type preservation and contradictory CodeScene metrics, and found a Windows partial-failure cleanup path that could remove both copies. The bounded repair adds recoverable Windows publication, preserves explicit string types across tags/anchors with complete opaque-map validation, and rejects incomplete/contradictory measured ratios while keeping documented positive forms. Native483 targeted/1,259 aggregate,26 hook and30 mobile codec tests passed. A fresh-context independent verifier approved all three repairs at cf69fc4 with no new Critical, Important or Minor finding in the repair diff. All blocking findings are closed. Integration and hosted CI follow the project delivery workflow. A Unicode block-scalar followed by a high-precision number safely refuses the edit; that usability limitation is explicitly deferred without weakening byte validation.

The first hosted run, [44306578327](https://github.com/hdoria/metis/actions/runs/44306578327), failed one App integration test after 6,757 passes and one skip. It queried Cancel before an asynchronous recovery dialog committed. An unchanged diagnostic preload delayed React scheduling and reproduced the exact original failure. Awaited async act around both reload dispatches and confirmation, with queries scoped to the live dialog, passed the same probe. All original stale-write, cancel/draft/disk, reloaded-content and final guarded-write assertions remain. The exact hosted scheduler timing is unknown. A fresh independent reviewer approved this test-only correction without findings; the subsequent local CI-like aggregate passed 7,941 tests with three existing skips. No timeout, retry, skip, production guard or coverage threshold was changed. The next hosted result belongs in the delivery handoff.

The original full-range CodeScene wrapper rejected improved/unchanged findings with improving scores. The interpreter now accepts only the demonstrated consistent nonregressing shapes, with exact positive and adversarial fixtures. The actual gate subsequently caught new source regressions introduced during the fix; these were refactored. No threshold, exclusion, authentication rule or error block was relaxed for those regressions.

An initial native aggregate had 1,252 passes, one five-second Codex stdin-probe timeout and two ignores during concurrent heavy validation. Scheduling contention is plausible but not established. The unchanged isolated probe passed in 0.62 seconds; the full sequential native run then passed in 14 seconds. Its timeout and skip behavior were not changed. Failed logs are retained. A third redundant application aggregate started after the final test-only change was stopped; it is interruption evidence, not pass evidence.

## Platform and delivery limits

Verified on macOS 26.6 arm64 with Rust1.100.0, Node26.13.0, pnpm10.33.0, headless Chromium, Vitest/JSDOM and disposable filesystem adapters/vaults. Added native package edges use already locked versions; isolated earlier Rust1.77.2 dependency probes do not certify the whole application on that compiler.

No mounted native WebView, real screen reader, physical iOS/Android device or Linux/Windows desktop run was performed. Desktop startup maintenance/settings fallback are not confined by the vault-instance argument, so the approved independent-process route was used. The lock coordinates updated participating writers; a noncooperating process can race the final comparison/publication. Existing Android fallback does not provide cross-file atomicity against a simultaneous noncooperating writer. Offline clones converge at the existing Git pull boundary.

No Kanban release, installation or public distribution is part of this implementation. The previously verified private0.1.1 icon-fix installation is separate. Public distribution retains the existing whiteboard-license requirement. The delivery handoff records the exact integrated main SHA, hosted CI result, archived logs/screens/reviews and complete ordered decision record.

## Process references

The implementation uses incremental commits, persistent evidence and independent reviews, informed by Anthropic's [long-running agent harness guidance](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) and Google's [small-change guidance](https://google.github.io/eng-practices/review/developer/small-cls.html) and [review criteria](https://google.github.io/eng-practices/review/reviewer/looking-for.html). These references do not replace code and runtime verification.
