# Performance budgets

Métis has two benchmarks, and both time what a person waits for: content on screen, the frame after a keystroke, the row that answers a query. Neither runs in CI. You run them by hand when your change could make something slower.

## Which one to run

Changed startup, the note list or the editor? Run the renderer bench. Changed the web bundle, its cache or how it loads a vault from the server? Run the web bench.

```bash
pnpm perf           # renderer bench: build, then every scenario
pnpm perf:editor    # renderer bench, small and large notes only
pnpm perf:ci        # renderer bench with one warm-up and five samples (local, despite the name)
pnpm perf:update    # renderer bench, then rewrite the baseline
pnpm perf:test      # unit tests for the bench's statistics and threshold code

pnpm build:web
pnpm bench:web      # web bench against a 6,000-note vault
```

Neither bench opens a real vault. The renderer bench answers the shell's fetches with generated data, and the web bench seeds a fresh vault in the system temp directory on every run.

## The renderer bench

`scripts/editor-performance-benchmark.mjs` builds the production renderer, serves it with `pnpm preview` on `127.0.0.1:41742` and drives a single isolated Chromium session. Before the page loads it sets `__METIS_PERFORMANCE_HARNESS__`, the only switch that turns on the DEV note and editor timing logs inside a production build (`src/utils/performanceLogging.ts`). A normal session never logs them.

| Scenario | What it loads | What it times |
|---|---|---|
| `startup` | 500 vault entries | The marks `metis:react_shell`, `metis:active_usable` and `metis:app_interactive` |
| `list` | 2,000 virtualized rows | Scrolling to the end until row 1,800 is drawn and two frames have passed |
| `small` | A 5-section note among 500 entries | Eight editor metrics, from editor visible and first content to block resolve, block apply, editor swap and total note open |
| `large` | A 460-section note among 500 entries | The same eight metrics, on a note heavy enough to show a regression |

A scenario gets one warm-up that is thrown away and five measured samples. Change that with `--warmups` and `--iterations`, or `EDITOR_PERF_WARMUPS` and `EDITOR_PERF_ITERATIONS`. The budget is checked against the median. The p90 is printed next to it so you can see noise. The full result goes to `test-results/performance-summary.json`.

Run `pnpm perf:editor --scenario code710` to measure 50 keystrokes beside a 710-line Pine code block. The report records the time from keydown to the second animation frame, p50 and p95, the note open time, and how many callback gaps exceed 50 ms. The first five keystrokes are warm-ups. This adapts Tolaria’s long-code-block probe (TOL-541) to the existing Chromium benchmark. The scenario is opt-in and report-only until Métis has its own representative budgets for it.

## The web bench

`apps/server/scripts/seed-test-remote.ts` writes a bare git repository with 6,000 notes (four written by hand, 5,996 generated). A Métis server serves a clone of it on loopback, `pnpm preview:web` serves the static bundle, and one headless Chromium session runs the steps below in this order. The 5-second pause after the warm opens is there so the background reload falls inside the measured window.

| Step | Metric | Budget |
|---|---|---|
| Open with an empty cache | Time to the `metis:note_list_painted` mark | 2,500 ms |
| | Longest `longtask` until the IndexedDB snapshot is written | 600 ms |
| Open three more times from that snapshot | Time to the same mark, median of the three | 1,000 ms |
| | Longest `longtask` in the last warm open plus its background reload | 400 ms |
| | Total blocking time (`longtask` time above 50 ms) in that window | 600 ms |
| | JS heap after a forced garbage collection, no note open yet | 80 MB |
| Wait 5 seconds | | |
| Click a row in the list | Time until the note body is in the editor | 2,000 ms |
| Type 44 characters | `keydown` to the task after the next animation frame, median and p95 | 50 and 100 ms |
| | Longest `longtask` while typing | 200 ms |
| Search for a token that matches one note | Time until that row is visible, 300 ms debounce included | 1,500 ms |

Each number is a single sample except the warm open (median of three) and typing (median and p95). The warm open budget matches the cache-first paint that `apps/web/tests/cache-startup.spec.ts` checks, so the two stay at 1 s together.

At the end the bench prints the table, writes `big-vault.json` and `big-vault.md` to `test-results/web-bench/`, and fails with the name of every metric over its budget.

## When a budget fails

Find out why before you touch a number.

The renderer budgets are in `.editor-performance-thresholds.json`: a baseline median, the p90 and a maximum median per metric. A missing scenario, a missing threshold or a measurement that is not a finite number fails the run, the same way a slow median does. `pnpm perf:update` computes a new maximum from the current medians and keeps whichever is lower, the old one or the new one:

- for most metrics, the larger of `median * 1.35` and `median + 25 ms`, rounded up
- for `editFrameMs`, the largest of `median * 2.5`, `median + 8 ms` and `16 ms`

So the update only ever tightens. A maximum goes up only when someone edits the file by hand, and that is right when the milestone or the fixture changed on purpose. Put the reason in the commit message. A p90 that keeps rising under a steady median means the scenario got noisier, and that deserves a look before any budget moves.

For the web bench, `BIG_VAULT_BUDGETS` in `apps/web/bigVaultBudgets.ts` is the source the run checks against, and the table on this page copies it. A commit that moves one number moves both and explains the move in its message.

## Adding a renderer scenario

The fixture and the scripted interaction go into `scripts/editor-performance-benchmark.mjs`, and both have to be deterministic. Stop the clock at the first moment the result is visible or takes input, and give each new metric a name and a label in `metricLabels`. Any new statistics, planning or threshold code gets a test that `pnpm perf:test` runs.

Then record the first threshold with `pnpm perf:update` (one warm-up, five samples) and check that a plain `pnpm perf` passes without changing the threshold file again.
