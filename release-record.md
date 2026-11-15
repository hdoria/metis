# Métis verification record

I log here what was actually built, signed, deployed and checked, with the numbers I saw. Day-to-day validation runs in [GitHub Actions](docs/ci.md), Codacy and the local CodeScene hook; the commands are in [Getting Started](docs/GETTING-STARTED.md#local-validation). Automated macOS drafts follow [the release workflow](docs/macos-release.md). Commit IDs below that predate this repository's first commit do not resolve here; treat those entries as history.

Newest first.

## 2026-11-13: Sentry-enabled evaluation package

Sentry lives in Popcode's account, in two projects: `metis-desktop` (React) and `metis-native` (Rust). The DSNs stay in private local build files. No auth token, GitHub secret or upload workflow went into the repository. Crash reporting still needs the user's opt-in, the existing redaction stays on and default PII collection stays off. PostHog, Replay, tracing and log ingestion are not configured.

Two test events proved the pipeline end to end:

- A production React error reached [METIS-DESKTOP-2](https://popcode.sentry.io/issues/7846822529/) and resolved to `throwMetisSentryProductionSmoke` with source context through its debug ID.
- A real Tauri panic reached [METIS-NATIVE-1](https://popcode.sentry.io/issues/7846821455/) and resolved to its source line after the dSYM and source bundle upload. The test exited before vault, window or MCP startup.

Both used throwaway verification settings, and every temporary trigger was removed before the final build. This covers Chromium JavaScript errors and Rust panics. OS-level crashes and the shipped macOS WebView at runtime are unverified.

| Item | Value |
| --- | --- |
| Releases | `metis-desktop@0.1.0+sentry.20261113`, `metis-native@0.1.0+sentry.20261113`, environment `production` |
| Source maps | 1,568 JavaScript/map pairs uploaded before native compilation, then moved out of the shipped assets |
| Native debug UUID | `3B9D9A22-D23B-3F45-BAB3-05DBD7484B40`, processed by Sentry |
| Notarization | app `70b7e5fe-2eb3-4beb-94a6-9584cf8c23cc`, DMG `15a1a904-c6d2-4119-be25-689bf11eebb5`, both accepted with no issues |
| Installer | `src-tauri/target/release/bundle/sentry-evaluation/dmg/Métis_0.1.0_aarch64_sentry_avaliacao.dmg`, 23,986,223 bytes |
| DMG SHA-256 | `adf593d813551a0a7233d39ab7f9c53ef3ad2ba67efc8bf6d2ce84fcee55fe0b` |
| App | 70 files, 45,989,261 bytes |

Staples, strict signatures, Gatekeeper, disk-image integrity and mounted payload comparisons passed. Tests: 66 frontend telemetry, 17 Rust telemetry, TypeScript and both production builds. A separate reviewer confirmed the consent path, the release and environment fallbacks, and that no test trigger shipped. Details: [Sentry setup](docs/sentry-setup.md). Nothing was uploaded publicly.

## 2026-11-13: tldraw evaluation package

SDK 4.5.10 accepted the supplied key as an evaluation license that expires on 2026-11-27. The key stays outside Git and the license enforcement code is untouched. I confirmed the key made it into the build by comparing the frontend, its Brotli copy and the native artifact byte for byte.

Apple notarized the app (`79d24349-5a5f-4ef1-81b8-81f64204ad6a`) and the DMG (`9fbcc3f1-9aea-4d11-b032-8daeaa717ecb`) with no issues. Signatures, hardened runtime, timestamps, stapled tickets, Gatekeeper and the mounted contents all checked out on a second, independent pass.

- DMG: `src-tauri/target/release/bundle/evaluation/dmg/Métis_0.1.0_aarch64_avaliacao.dmg`, 23,117,380 bytes
- SHA-256: `bf1aebc92a021cfa2eafe5a687fcd9afe6e426fc2dfc15dba6f3dbc80a02fa83`

The 18 whiteboard tests and 59 telemetry tests passed. In an isolated browser the whiteboard rendered as licensed, created a shape and saved a snapshot. The native app was not launched against a vault. What the evaluation license sends over the network is in the [integration audit](docs/integrations-audit.md). An evaluation license is a trial: public distribution needs a license that outlives it.

## 2026-11-12: signed and notarized macOS package

Signing uses Popcode's Developer ID, team `C42XKG5G6X`. Getting there took three tries:

1. Fastlane 2.237.0 failed with `Service key is empty` before asking for a password. Apple had retired the configuration endpoint it called (HTTP 404). Fastlane 2.241.2 fixed the lookup ([fastlane#30206](https://github.com/fastlane/fastlane/pull/30206)); I pinned that version and confirmed the public lookup worked without credentials.
2. Authentication then worked, but Apple refused to create the certificate: Developer ID Application certificates need the Account Holder, and the first account was an Admin. The setup now uses the Account Holder for the certificate and the notarization profile.
3. The Account Holder ran the local setup. Keychain lists `Developer ID Application: Popcode (C42XKG5G6X)` and the `metis-popcode` notarization profile authenticates. No certificate was revoked at any point, and no credential is in Git.

A copy of the production app was signed with hardened runtime and a secure timestamp. Apple accepted the app (`66376cf6-6d17-4988-997a-a798c974e8de`) and the DMG (`4eff3b66-b902-4906-9c89-c83133249cfe`), with clean notarization logs. Gatekeeper reported `accepted`, source `Notarized Developer ID`.

| Artifact | Size | SHA-256 |
| --- | --- | --- |
| `src-tauri/target/release/bundle/signed/macos/Métis.app` | 42,256,717 bytes, 70 files | |
| `src-tauri/target/release/bundle/signed/dmg/Métis_0.1.0_aarch64.dmg` | 23,115,501 bytes | `32b7db71611c91154a15651915d197a8f8f98ebb96d5a5b705108052948f6975` |

Version 0.1.0, arm64, macOS 11 or later. Local evidence sits in `src-tauri/target/metis-local-package/official-popcode.ixDzNe/`, summarized in `official-package-metadata.json`. The app was never installed or launched against personal data. The step-by-step procedure is in [local macOS packaging](docs/macos-local-build.md).

Before this, the same build shipped as an ad-hoc signed DMG for local testing only. `spctl` rejected it, as expected without a Developer ID.

## 2026-11-12: landing on Vercel and metisapp.com.br

The landing runs in the Vercel project `popcode/metis-landing`. Deployment `dpl_2cwVAWc8pfhRF85yGbaWsidr2biF` reached READY at https://metis-landing-roan.vercel.app, built from the landing source on main. Unauthenticated requests returned 200 for the page, credits, license, JavaScript, CSS, icon and font, and the published HTML, credits and license matched the local build byte for byte.

`metisapp.com.br` and `www.metisapp.com.br` are attached to that project. DNS sits on Cloudflare (the exact records are in [hosting](docs/hosting/vercel.md)). Once DNS was applied, Vercel reported both names `configured-correctly`, and 1.1.1.1 and 8.8.8.8 returned Vercel's addresses. The first TLS handshake had no certificate, so I issued one:

```bash
vercel certs issue metisapp.com.br www.metisapp.com.br --scope popcode
```

After that, TLS 1.3 and hostname validation passed for both names. `https://www.metisapp.com.br/creditos.html?check=domain` answered 308 to the apex with path and query intact. I ran these checks with curl `--resolve` against public DNS answers, certificate validation on. My local resolver had not picked up the names yet, so I make no claim about propagation everywhere.

GitHub autodeploy refused the repository connection. Deploys go through the CLI.

## 2026-11-12: first full local verification

Disposable fixtures only, no personal vault.

| Check | Result |
| --- | --- |
| Frozen pnpm install | Passed |
| ESLint | Passed, zero errors or warnings |
| Desktop TypeScript and frontend build | Passed |
| Web, documentation and landing builds | Passed |
| Locale validation | 21 catalogs, 1,362 English keys |
| Frontend Vitest | 678 files, 6,394 passed, 1 skipped |
| Server and packages | 48 files, 1,033 passed, 2 skipped, 95.82% line coverage |
| Mobile typecheck and tests | Passed, 461 files, 2,773 tests |
| Rust library | 1,194 passed, 2 ignored subprocess helpers |
| Native integration | 5 passed (Git remote setup, web and desktop persistence parity) |
| MCP | 73 passed |
| Release and AppImage scripts | 16 passed |
| Playwright smoke (installed Chrome) | 12 passed: creation, onboarding, autosave, note switching |
| macOS debug bundle | Built, Métis.app, 104.02 MiB |

Playwright ran on the installed Chrome because the pinned Chromium download did not finish. The debug bundle launched and showed the Métis menus and welcome screen; the final native UI recheck did not run because the computer-use session dropped.

## Still unverified

Windows and Linux packaging, iOS and Android on physical devices, and a full install-and-update cycle (that needs a first public release). Mobile GitHub login needs a Métis-owned OAuth client; local folders work without it. Public distribution waits on a continued tldraw license (`VITE_TLDRAW_LICENSE_KEY`).
