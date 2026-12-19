# Continuous integration

## Plan and acceptance

Use GitHub Actions with standard Ubuntu runners. The recreated `hdoria/metis` repository is private as of 2026-11-16. Run the existing lint, locale validation, root test command, CodeScene hook tests and frontend build. Keep dependencies pinned by the lockfile and actions pinned by commit SHA. Complete setup only after independent review and a successful hosted run.

Scope: `.github/workflows/ci.yml` and contributor/integration documentation. Application code and dependency versions are outside this change. Full-stack prerequisites are present: React/Tauri source, Vitest configuration and Playwright configuration. The first pipeline runs the existing non-browser test command; native packaging and browser E2E remain explicit local checks.

## Workflow

The [CI workflow](../.github/workflows/ci.yml) runs on pushes to `main`, pull requests and manual dispatch. A newer run for the same ref cancels the obsolete run. All steps must pass; tests are not retried automatically.

One standard `ubuntu-24.04` job uses Node.js 26 and the package manager pinned in `package.json` (pnpm 10.33.0). It installs with `--frozen-lockfile`, then runs:

```sh
pnpm lint
pnpm l10n:validate
pnpm test
pnpm codescene:test
pnpm build
```

`pnpm test` includes frontend Vitest tests, macOS release and AppImage script tests, web configuration tests, server tests with their existing coverage thresholds, and development mock tests. CI enables frontend coverage and selects separate frontend/server output directories; [Codacy setup](codacy.md) documents the report scope and unchanged thresholds. Frontend workers are limited to two and test timeout is 30 seconds to accommodate shared runner capacity. The complete job times out after 45 minutes: the first full run on the private runner took almost 29 minutes before the build failed, without reaching the coverage upload. After tests and build pass, trusted main runs upload both LCOV reports to Codacy.

The hook tests use a fake CLI and disposable Git repositories; they need no CodeScene login. The actual Code Health pre-push check remains local; see [CodeScene setup](codescene.md).

Only the frontend build sets `NODE_OPTIONS=--max-old-space-size=4096`, matching the existing macOS release build. In [run 43991762341](https://github.com/hdoria/metis/actions/runs/43991762341), tests passed but Vite exhausted Node's default heap near 2 GiB and exited with code 134. The explicit 4 GiB limit leaves room for other processes on the private runner and does not increase the heap of concurrent test workers. See [Node's heap option](https://nodejs.org/api/cli.html#--max-old-space-sizesize-in-mib).

## Native desktop builds

The separate [desktop compatibility workflow](../.github/workflows/desktop-platforms.yml) builds and verifies Linux and Windows installers, checks native Linux render latency and runs browser smokes under CPU load. See [Linux and Windows desktop builds](linux-desktop.md).

## Secret scan

A second `ubuntu-24.04` job, `Secret scan`, runs gitleaks 8.30.1 (archive checksum pinned in the workflow) on the commits of each push to `main` (`before..sha`) or pull request (`base..head`). Any finding fails the run. It follows the Popcode coding standard's decision to block secrets from the first day, without the parts that need a pull-request flow. `--ignore-gitleaks-allow` means an inline `gitleaks:allow` comment does not exempt a line. A false positive is recorded by fingerprint in `.gitleaksignore` with a reason; a real secret is revoked and removed, never ignored.

The full history is not scanned in CI, because the fork's initial commit makes that take several minutes. Scan it locally with `gitleaks git . --redact` after changing the rules or before making the repository public.

## Permissions and cost

The workflow requires only `contents: read` and does not persist checkout credentials. The Codacy upload step uses the repository secret `CODACY_PROJECT_TOKEN` only on trusted main runs. Pull requests use `pull_request`, so fork code is not executed with privileged `pull_request_target` access and PR runs do not receive this secret. Changes to these permissions need review.

For this private repository, standard GitHub-hosted runners consume the owner's included compute allowance; additional usage can be billed. Public repositories have a separate free-runner policy. See [GitHub billing documentation](https://docs.github.com/en/billing/concepts/product-billing/github-actions). This workflow uses a standard runner, disables automatic package-manager caching and uploads no artifacts. It does not change billing settings. Reassess cost before changing repository visibility or adding runners/storage.

CI reports failures in GitHub Actions and PR checks. Branch protection/required checks are separate repository settings; this setup does not prevent direct pushes to `main`.

## Local reproduction

Install the pinned package manager, run `pnpm install --frozen-lockfile`, then run the commands above with `CI=true`, `VITEST_MAX_WORKERS=2` and `VITEST_TEST_TIMEOUT_MS=30000`. Git must be available because tests create disposable repositories. Do not load local signing, telemetry or licensing files into CI.
