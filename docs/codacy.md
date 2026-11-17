# Codacy

The private `hdoria/metis` repository was recreated on 2026-11-15 at `4200046`. The previous history, including the original Codacy setup, is preserved in `hdoria/metis-archive`; its credentials and coverage history did not transfer to the new repository.

The new repository was connected to Codacy on 2026-11-16. A repository-scoped `metis-ci` token was stored as the GitHub Actions secret `CODACY_PROJECT_TOKEN`; it expires on **2026-12-16** and must be replaced before then. No token value is stored in Git. [CI executions](https://github.com/hdoria/metis/actions/workflows/ci.yml) record generation, upload and finalization results for each commit. Require fresh upload and coverage evidence for this repository rather than using the archived project's results.

## Scope and acceptance

The `hdoria/metis` repository is connected to Codacy. Complete coverage setup when the CI generates valid frontend/server LCOV reports, uploads both for the pushed commit and Codacy reports coverage for that commit. Preserve existing test thresholds and keep tokens outside Git. Only generated outputs are excluded from code-quality analysis.

Implementation scope: `.codacy.yml`, the CI workflow, Vitest coverage configuration and integration documentation. No runtime application behavior, dependency versions or analysis-rule thresholds change. Independent review and actual report/upload results are required before declaring completion.

## Analysis

`.codacy.yml` excludes the same four generated outputs documented in [CodeScene setup](codescene.md). Their generators, tests, fixtures and application source remain included. Codacy reads this configuration from the default branch. It supersedes UI ignored-file settings; maintain exclusions in Git. See [configuration documentation](https://docs.codacy.com/repositories-configure/codacy-configuration-file/).

The previous repository initially showed grade A, 30% complexity and 18% duplication. These are historical measurements, not verified scores for the recreated repository. Do not hide maintained source to improve those numbers. An empty coverage field means Codacy has not received a coverage report; it does not mean the repository has no tests.

## Coverage generation

The existing `pnpm test` command is retained. In CI, `METIS_CI_COVERAGE=1` enables frontend V8 coverage and `VITEST_COVERAGE_DIR=coverage/frontend` selects its output directory. Server coverage already runs by default; it now also writes LCOV, with `METIS_SERVER_COVERAGE_DIR=coverage/server` selecting its CI directory.

Frontend thresholds remain 72% for lines, statements, branches and functions. Server thresholds remain 90% for lines/statements/functions and 80% for branches. Test failures and threshold failures still fail CI; the upload runs only after tests and build succeed.

The reports cover `src/`, `apps/server/src/` and the server-tested shared packages. They do not measure native Rust, mobile, landing-page or MCP-server coverage. Vitest's existing source/test exclusions are retained. Codacy coverage uses uploaded report contents, separately from `.codacy.yml` quality exclusions. See [coverage documentation](https://docs.codacy.com/coverage-reporter/).

Shared packages can appear in both reports. Codacy [combines covered lines without double counting](https://docs.codacy.com/coverage-reporter/uploading-coverage-in-advanced-scenarios/#uploading-multiple-coverage-reports-for-the-same-language). Each report is uploaded in a separate partial invocation, then finalized, so a failed individual upload cannot be hidden by another successful report.

## Repository token

In Codacy, open **metis → Settings → API tokens → Create API token**, name it `metis-ci` and select an expiration. Use a repository token, which is limited to this repository. Store it directly as the GitHub Actions repository secret `CODACY_PROJECT_TOKEN`, for example using the interactive Terminal command:

```sh
gh secret set CODACY_PROJECT_TOKEN --repo hdoria/metis
```

Paste the token only into that prompt, not into command arguments, chat, logs or tracked files. Record its expiration in the team's credential manager and replace the secret before it expires. No account-wide API token is needed. See [Codacy tokens](https://docs.codacy.com/codacy-api/api-tokens/).

The CI uploads `coverage/frontend/lcov.info` and `coverage/server/lcov.info` using `scripts/upload-codacy-coverage.sh`. It downloads the official helper at a fixed commit, verifies its SHA-256 and selects reporter version 14.1.3, whose binary checksum the helper verifies. Download, checksum, report and finalization failures propagate to CI. The token is read from the environment, not command arguments.

It uploads only on trusted `main` push/manual runs. PRs generate and validate coverage without receiving the upload token; PR coverage comparisons are not configured. Missing/expired credentials or failed uploads must fail the main run.

The workflow stores no GitHub artifacts/cache. Coverage data is sent to Codacy; the private-repository runner billing policy in [CI setup](ci.md) applies. Enabling Codacy does not enable telemetry inside Métis.

## Local verification

Validation of source `4200046` on 2026-11-16: frontend 6,396 tests passed, one skipped; line coverage 89.66%, branch coverage 77.38%. Server: 1,055 passed, two skipped; line coverage 95.98%, branch coverage 89.10%. Both pass their existing thresholds. Lint, frontend build, 21 locale catalogs, 45 web configuration tests, four development-mock tests and 92 release/hook/uploader guard tests passed. Frontend coverage ran against an exported copy of this source; web configuration checks ran in the synchronized Git checkout because the Sentry build test requires Git metadata.

For hosted verification, require successful upload/finalization in CI and coverage data for the same commit in Codacy. A successful local report or the existence of a repository secret alone does not prove that Codacy received coverage.
