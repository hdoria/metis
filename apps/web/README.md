# Métis Web

The browser build of Métis. It compiles the same React and BlockNote shell that lives in `src/`, without the Tauri runtime, into a static bundle in `apps/web/dist`. AGPL-3.0-or-later, like the rest of the repository.

Everything in this directory is build and test configuration.

With `window.METIS_REMOTE_URL` and `window.METIS_REMOTE_TOKEN` set, the shell talks to a [Métis server](../server/README.md) over `/v1`. Without them it falls back to the demo data in `src/mock-tauri/`, which is what a plain `pnpm preview:web` shows. The seam is `VaultBackend` in `src/lib/vaultBackend/`: Tauri commands on the desktop, HTTP in the browser, same interface. See [ADR 0009](../../docs/adr/0009-web-build-talks-to-a-remote-vault-server.md) and the [remote protocol](../../docs/web/protocol.md).

## Commands

Run these from the repository root.

| Command | What it does |
|---|---|
| `pnpm build:web` | Builds the shell into `apps/web/dist` |
| `pnpm preview:web` | Serves that directory on `127.0.0.1:4173` |
| `pnpm web:local [-- --vault <git repo>]` | Builds, starts a local server and serves the web on it in one step. With `--vault` it serves a bare snapshot of that repository's committed state, so browser edits never reach the repository or its remote; without it, a seeded throwaway vault. Each vault gets its own port and its own browser cache. Add `--skip-build` to reuse the last build |
| `pnpm playwright:web` | Browser checks: Chromium, WebKit, iPhone 15, iPad Pro 11 in both orientations, plus the collaboration lane (build first) |
| `pnpm bench:web` | Big-vault bench against a 6,000-note vault and its budgets (build first, see [docs/PERFORMANCE.md](../../docs/PERFORMANCE.md)) |
| `pnpm test:web-config` | Node tests for the helpers in this directory: preview options, bench budgets, icon chunk, service worker, app-shell preload, Sentry build and source-map upload, convergence report |
| `pnpm upload:web-sourcemaps` | Uploads the last build's hidden source maps to Sentry, skipped without `SENTRY_AUTH_TOKEN` ([telemetry](../../docs/web/telemetry.md)) |

## Files

| File | Purpose |
|---|---|
| `vite.config.ts` | The web build and preview server, layered on the root `vite.config.ts` |
| `previewOptions.ts` | Host, port, allowed hosts and the `/v1` proxy, all from the environment |
| `playwright.config.ts`, `tests/` | The browser suite, with a seeded server behind it |
| `playwright.bench.config.ts`, `bench/`, `bigVaultBudgets.ts` | The big-vault bench and its budgets |
| `playwright.convergence.config.ts`, `tests/convergence.spec.ts`, `tests/convergenceTargets.ts`, `convergenceReport.ts` | Two-device convergence, local or against a deployment |
| `sentryWebBuild.ts`, `sourcemapUpload.ts`, `scripts/upload-sourcemaps.ts` | The build's own Sentry DSN and release, hidden source maps in `sourcemaps/` (never in `dist`), and their upload |
| `collab.html` | The second page of this build, one note as a live document |

Two more documents cover what this bundle does differently and what an exposed server has to survive: [UI departures](../../docs/web/ui-departures.md) and the [threat model](../../docs/web/threat-model.md).

## Preview server

`previewOptions.ts` resolves four things from the environment, so device testing never needs a config edit:

| Variable | Default | Effect |
|---|---|---|
| `METIS_WEB_HOST` | `127.0.0.1` | Bind address |
| `METIS_WEB_PORT` | `4173` | Port. The server uses `strictPort`, so a busy port fails instead of moving |
| `METIS_WEB_ALLOWED_HOSTS` | none | Comma-separated extra `Host` headers to accept, for example a Tailscale name. An IP address needs no entry |
| `METIS_REMOTE_URL` | none | Proxies `/v1`, websockets included, to that server, so the page talks to its own origin |

`/api/*` returns 404 here instead of falling through to `index.html`. Without that, the shell would see the dev vault API as available and the mock backend would act on it.

## Testing on an iPad or iPhone

The preview server binds to loopback, so a phone on the same network cannot reach it until you say so. Bind it to the address the device will use, and name the host it will ask for:

```bash
pnpm build:web
METIS_WEB_HOST=100.x.y.z METIS_WEB_ALLOWED_HOSTS=my-laptop.tailnet.ts.net pnpm preview:web
# open http://100.x.y.z:4173 on the device
```

A Tailscale address keeps this between your own machines. On a plain LAN the bundle is served over plain HTTP to everyone who can reach the port, so use a network you trust and stop the server when you are done.

The bundle on its own carries demo data and no credentials. Adding `METIS_REMOTE_URL` changes that: the proxy forwards to a real server, and the page needs that server's bearer credential. A Métis server also refuses a non-loopback bind unless you set `METIS_SERVER_ALLOW_NON_LOOPBACK=1`, and it speaks plain HTTP, so keep both ends on the private network.

## Collaborative note page

`collab.html` opens one note as a live document, with presence avatars, live cursors and a sync status. It needs a server:

```bash
pnpm build:web
METIS_REMOTE_URL=http://127.0.0.1:8787 pnpm preview:web
# http://127.0.0.1:4173/apps/web/collab.html?note=welcome.md
```

`pnpm playwright:web` covers it in the `collab` project, which starts a server with a throwaway vault and has desktop Chromium, desktop WebKit and an iPhone viewport edit the same note at once.

## Two-device convergence

`tests/convergence.spec.ts` measures how long an edit takes to cross between two real browsers. A vault owner in desktop Chromium and an editor they shared the note with on an iPhone 15 in WebKit type into it in turn. Each sample types a unique marker in one window, and a `MutationObserver` in each page records when it first appears there. Both browsers read the same machine clock, so the difference is the convergence time.

It takes 20 samples per direction after a warm-up, writes `convergence.md` and `convergence.json` with p50, p95 and max per direction and overall, and fails if p95 reaches 1000 ms, if any edit never arrives, or if fewer than 20 samples land. The owner creates and shares the note through the API the way the Share dialog does, then revokes the share and deletes the note.

Locally it runs inside the `collab` project of `pnpm playwright:web`. Against a deployment nothing is started for you:

```bash
METIS_CONVERGENCE_BASE_URL=https://… \
METIS_CONVERGENCE_OWNER_SESSION=… METIS_CONVERGENCE_EDITOR_SESSION=… \
METIS_CONVERGENCE_EDITOR=editor@example.com \
METIS_CONVERGENCE_ACCESS_CLIENT_ID=… METIS_CONVERGENCE_ACCESS_CLIENT_SECRET=… \
METIS_CONVERGENCE_OUT_DIR=/tmp/convergence \
npx playwright test --config apps/web/playwright.convergence.config.ts
```

The two sessions are the accounts' `session` cookies. `METIS_CONVERGENCE_EDITOR` is the editor's email, or `@` and a GitHub login. The Cloudflare Access service token is optional and its headers only go to that origin. That config records no traces, videos or screenshots, since they would hold those credentials.
