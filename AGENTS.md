# Métis

Free personal knowledge app. React 19 and TypeScript UI in src/, Tauri 2/Rust in src-tauri/, Expo mobile in apps/mobile/, web/server in apps/, MCP in mcp-server/.

## Workflow

Follow the user's global AGENTS.md. Plan before cross-cutting changes. Keep changes scoped. Run pnpm lint, pnpm build and relevant Vitest tests; run Rust checks for native changes and mobile checks for mobile changes. Use a fresh-context reviewer for release, updater, save and sync changes. Record actual test outcomes and platform limitations. Never claim unavailable checks passed.

For Codacy configuration or coverage uploads, read docs/codacy.md. Preserve coverage thresholds and analyze maintained sources; exclude only demonstrated generated output. Keep the upload token restricted to trusted main runs.

For macOS packaging or release automation, read docs/macos-release.md. Use the shared draft-only pipeline, preserve Sentry asset/symbol matching, and verify both the disk image and its mounted app. The repository and its releases are public (ADR 0019); ship the continued whiteboard license in the next release.

## Definition of done

Run what the change touches and report the real outcome of each command. A check that could not run is reported as not run, with the reason.

```sh
pnpm lint && pnpm l10n:validate && pnpm build      # every change
pnpm test                                          # frontend, server, web config, release scripts
(cd src-tauri && cargo test)                       # native changes; needs ~/.cargo/bin on PATH
pnpm mobile:lint && pnpm mobile:typecheck && pnpm mobile:test   # apps/mobile changes
```

UI changes also need a look in the running app (`pnpm dev`, browser mocks) and, for a feature taken from Tolaria, a side-by-side screenshot against the reference.

## Divergences from the Popcode standard

Métis takes parts of PopcodeMobile/coding-standards and departs from it on purpose here:

- No pull requests: verified work is pushed straight to `main`, so the PR template, title check, rulesets and AI PR review do not apply.
- CI is `.github/workflows/ci.yml` on GitHub-hosted `ubuntu-24.04`, not the reusable `popcode-*` workflows or the `mini` runner, which serve only PopcodeMobile repositories. Quality gates are Codacy and the local CodeScene pre-push hook instead of arch-health.
- No Prettier or Biome. Files ported from Tolaria keep its Biome formatting (tabs, semicolons) and the rest use two spaces without semicolons; `.editorconfig` leaves indentation unset for those file types.
- Commits ported from Tolaria keep the upstream subject, which can break the lowercase and 72-character rules of `.githooks/commit-msg`; the port amends them with `--no-verify`. Every other commit must pass the hook.
- ADRs keep the Métis format (`/create-adr`, frontmatter, Context/Decision/Consequences) instead of the one-paragraph format of the standard.

## Architecture decisions

Read `docs/adr/` before changing an area it covers. Write an ADR (`/create-adr`) in the same commit as a decision that is hard to reverse, would look strange without context, and had a real alternative: storage, sync, platform targets, major dependencies, privacy or security boundaries, deliberate departures from upstream Tolaria. Skip it for fixes, styling and refactors. Never rewrite an accepted ADR; supersede it. Métis numbers its own records below 0300; ported upstream ADRs keep their numbers from 0301.

## Identity and privacy

Use Métis in display text and metis in machine identifiers. Keep configuration in io.github.hdoria.metis. Never read another application's secrets or modify its settings. Test only disposable vaults. Preserve LICENSE and dependency licenses. Keep applicable component notices in site/landing/public/creditos.html, and include that page in distribution resources.

## Distribution

Origin is https://github.com/hdoria/metis. Use Conventional Commits and push verified work to main. GitHub Actions runs lint, locale checks, tests and frontend build; read docs/ci.md before changing CI. Before pushing or changing CodeScene configuration, read docs/codescene.md: project 87759, local pre-push validation and MCP setup. Use the CodeScene MCP for targeted review and hotspot investigation; keep its authentication outside Git. Run build, lint and relevant tests locally before publishing changes. Signed desktop updates are enabled through metisapp.com.br/updates (docs/macos-release.md); never commit or expose the updater key. Mobile OTA and analytics remain disabled by default until Métis-owned configuration is supplied. Preserve configured desktop Sentry and its consent controls; use docs/sentry-setup.md for instrumented builds.

Deploy the landing to Vercel project popcode/metis-landing using root vercel.json and docs/hosting/vercel.md. The official domain is metisapp.com.br. The archived Sites preview is historical; do not publish future changes there. GitHub autodeployment is not connected, so use the documented CLI workflow.

## UI

Reuse existing components and locale catalogs. Apply docs/brand/metis.md. Keep locale placeholders intact. Add behavioral tests when changing logic; branding-only replacements rely on build, localization and visual checks.
