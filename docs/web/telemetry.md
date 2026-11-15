# Métis web: error telemetry

A web bundle built from this repository reports nothing. Sentry starts only when the build was given a web DSN and the person using it turned crash reporting on. The code is the same one the desktop app runs (`src/lib/telemetry.ts`, [ADR 0011](../adr/0011-crash-reports-and-analytics-are-opt-in.md)); the configuration is separate.

## Turning it on for a deployment

No workflow in this repository builds, uploads or deploys the web bundle, so these steps are manual.

1. Export the build variables and run `pnpm build:web`.
2. Export the upload variables and run `pnpm upload:web-sourcemaps` against the files that build just wrote.
3. Allow the Sentry ingestion origin in the host's `connect-src`. The bundle is static files with no response headers, so any content security policy is the host's.

| Variable | Step | What to put in it |
|---|---|---|
| `METIS_WEB_SENTRY_DSN` | build | The public DSN of the Sentry project for the web build |
| `METIS_WEB_RELEASE` | build | A release name. Optional inside a git checkout, where `git rev-parse HEAD` is used |
| `SENTRY_AUTH_TOKEN` | upload | A secret token that may create releases and upload release files |
| `SENTRY_ORG`, `SENTRY_PROJECT` | upload | Organization and project slugs, both required once a token is set |
| `SENTRY_URL` | upload | The Sentry server, `https://sentry.io` when unset |

The token stays out of Git and out of anything the browser can load. Building outside a git checkout without `METIS_WEB_RELEASE` leaves the manifest with no release, and the upload refuses it.

## Why the desktop DSN never leaks

`apps/web/vite.config.ts` overwrites `import.meta.env.VITE_SENTRY_DSN` and `VITE_SENTRY_RELEASE` with the web values (`webSentryDefine` in `apps/web/sentryWebBuild.ts`). A desktop DSN in your environment has nothing to land on. With `METIS_WEB_SENTRY_DSN` unset the bundle carries an empty DSN, and `initSentry` returns before it calls `Sentry.init`.

At runtime, `useTelemetry` waits for crash reporting to be enabled under Settings, Privacy, and for an anonymous id in the settings. Switching it off again calls `teardownSentry`.

## What leaves the browser

Web events are tagged `platform: web` and carry the release `metis-web@<commit SHA>`. Desktop events keep their own tags and releases. `sendDefaultPii` is false, so the anonymous id is the only thing that identifies a person.

Two filters run before anything is sent. The shared `beforeSend` drops errors known to be harmless and strips vault paths from the message, exception values and breadcrumb messages. Then `src/lib/webSentry.ts` shortens URLs to the origin and the first path segment, in the request URL and in each breadcrumb's `url`, `from` and `to` (where fetch, XHR and navigation end up). If Bianca opens `https://host/v1/files/clients/lins-estate.md`, Sentry sees `https://host/v1`. Collaboration tickets in query strings are cut the same way.

Frame URLs in stack traces are kept as they are. They point at files under `/assets`, and Sentry matches maps by them.

## How the maps stay off the server

`pnpm build:web` writes source maps with `sourcemap: 'hidden'`, so the served files have no `sourceMappingURL` comment. Once the bundle is on disk, the `metis-web-hidden-sourcemaps` plugin moves each `.map` from `apps/web/dist` to `apps/web/sourcemaps/` (ignored by git) and writes a `manifest.json` that pairs every map with its release and bundle file. Deploying `apps/web/dist` cannot publish a map, because none is left in it.

`apps/web/sourcemapUpload.ts` creates the release from the manifest and uploads, eight at a time, each bundle file as `~/<file>` with a `Sourcemap:` header, plus each map as `~/<file>.map`. It retries a 429 or 5xx twice and treats 409 as success (the same commit deployed again). Without `SENTRY_AUTH_TOKEN` it reports a skip and exits 0. A real failure exits 1.

## Testing it

`apps/web/tests/sentry-telemetry.spec.ts` covers both cases. Against a build with no DSN, it enables crash reporting and asserts that no request goes out, that the entry script has no `sourceMappingURL` and that no map is served beside it.

```bash
pnpm build:web
pnpm playwright:web apps/web/tests/sentry-telemetry.spec.ts --project chromium
```

To exercise the whole path, build against a fake ingest on loopback and run the same spec:

```bash
export METIS_WEB_SENTRY_DSN=http://publickey@127.0.0.1:48230/1
pnpm build:web
pnpm playwright:web apps/web/tests/sentry-telemetry.spec.ts --project chromium
```

This time the spec listens on the DSN's port, switches crash reporting on in the settings panel and makes the bundle throw. In the envelope it receives, the tag has to be `platform: web` and the release has to match `apps/web/sourcemaps/manifest.json`. The throwing frame has to resolve through the hidden map to the `throw` in `src/main.tsx`. Unset the variable and rebuild when you are done, or the next build ships that DSN.
