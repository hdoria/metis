# Métis server

The server hosts one vault and serves it over the [Métis remote protocol](../../docs/web/protocol.md). It keeps the vault as a git working clone, so the files on its disk are the same Markdown you would have locally, and the git remote stays the single place both the desktop app and the server push to.

Every save is one git commit, flushed to disk before the save is answered. The commit reaches the vault's git remote in the background, within a few seconds, and a push that fails is retried until it lands, so a slow or unreachable GitHub never holds or fails a save (ADR 0309). A write that is based on an outdated revision is saved as a conflict copy; nothing is overwritten silently.

A note can also be opened as a live Yjs document under `/v1/collab/docs/<docId>`. The server writes the document back to its Markdown file on a cadence, leaving untouched lines byte-identical, and a commit that arrives from git is either merged into the open document or forked into a conflict copy.

## Run it

Start it at the top of the repository, with Node 22.14 or newer and `git` on the `PATH`:

```bash
METIS_SERVER_TOKEN="$(openssl rand -hex 24)" \
METIS_VAULT_REMOTE_URL=/path/to/sumi.git \
METIS_SERVER_DATA_DIR=/var/lib/metis \
pnpm run server
```

Write `pnpm run server`, with the `run`. Bare `pnpm server` is a pnpm built-in.

A private remote authenticates with whatever the process already has: an SSH agent, or a git credential helper. The URL you pass carries no credentials.

## Settings

Everything is an environment variable, read once at startup by `src/config.ts`. A bad value stops the server with a message instead of starting in a half-configured state.

### Vault and process

| Variable | Default | Meaning |
|---|---|---|
| `METIS_SERVER_TOKEN` | required | Bearer token for every route but `/healthz`, at least 16 characters. No token, no server |
| `METIS_VAULT_REMOTE_URL` | none | Git URL of the vault. Required until the working clone exists |
| `METIS_VAULT_BRANCH` | the remote's default | Branch to serve |
| `METIS_VAULT_FETCH_INTERVAL_MS` | `30000` | How often to pull unasked, so a desktop push reaches open documents. `0` pulls only before a write and on `POST /v1/sync` |
| `METIS_SERVER_DATA_DIR` | `./data` | Holds `vault/` (the clone) and `state/` (the indexes) |
| `METIS_SERVER_HOST` | `127.0.0.1` | Bind address |
| `METIS_SERVER_PORT` | `8787` | Port |
| `METIS_SERVER_ALLOW_NON_LOOPBACK` | unset | `1` allows a non-loopback bind. The server speaks plain HTTP, so put a TLS-terminating proxy in front of it |
| `METIS_SERVER_MAX_BODY_BYTES` | `26214400` | Largest request body accepted |

### AI chat in the browser

AI chat is off until the operator configures all three variables in the server process. Only the server bearer token can start a turn. The key stays on the server. Sending a message passes the conversation, open note and explicitly referenced notes to the provider announced in the browser.

| Variable | Purpose |
|---|---|
| `METIS_AI_PROVIDER` | `anthropic`, `open_ai`, `gemini` or `open_router` |
| `METIS_AI_MODEL` | Model ID recognized by that provider |
| `METIS_AI_API_KEY` | Provider credential from the operator's server secret store |

The server streams one turn at a time. Update the server and web bundle together to enable the feature. See [ADR 0020](../../docs/adr/0020-web-ai-uses-the-vault-server.md) and the [protocol](../../docs/web/protocol.md#ai-chat).

### Blob store and index snapshots

`state/` on disk is the default. R2 (or anything S3-compatible) lets a container start with nothing on its disk.

| Variable | Default | Meaning |
|---|---|---|
| `METIS_BLOBSTORE` | `local` | `local` for disk under `state/`, `r2` for the bucket below |
| `METIS_R2_BUCKET`, `METIS_R2_ENDPOINT`, `METIS_R2_REGION`, `METIS_R2_ACCESS_KEY_ID`, `METIS_R2_SECRET_ACCESS_KEY` | none | All five are required with `METIS_BLOBSTORE=r2` or `METIS_INDEX_SNAPSHOTS=r2` |
| `METIS_R2_ALLOW_PRIVATE_ENDPOINT` | unset | `1` plus `NODE_ENV=development` lets the endpoint be a private, loopback, link-local, CGNAT or metadata address, for a local MinIO. Refused otherwise, and the Docker image sets `NODE_ENV=production`. Every connection is rechecked after its own DNS lookup |
| `METIS_INDEX_SNAPSHOTS` | unset | `r2` keeps gzipped copies of the entry and search indexes in the bucket. They download while the vault clones, are caught up with the commits since, and are published after startup and on shutdown. More than 500 changed files, or an unreadable snapshot, means a rebuild |
| `METIS_INDEX_SNAPSHOT_PREFIX` | none | Key prefix for one vault's snapshots, required with `METIS_INDEX_SNAPSHOTS`, e.g. `vaults/sumi`. The server appends a digest of its own bundle, so it never reads snapshots written by other code |

### Collaboration and limits

| Variable | Default | Meaning |
|---|---|---|
| `METIS_COLLAB` | on | `0` leaves the collaboration channel unserved; its routes answer `501` |
| `METIS_COLLAB_IDLE_MS` | `5000` | Write an edited document this long after its last edit |
| `METIS_COLLAB_MAX_WAIT_MS` | `60000` | Write it at the latest this long after its first unwritten edit |
| `METIS_COLLAB_LINGER_MS` | `30000` | Keep a document with no clients open this long |
| `METIS_COLLAB_MAX_CONNECTIONS` | `128` | Websockets one account may hold over every document |
| `METIS_COLLAB_MAX_CONNECTIONS_PER_DOC` | `32` | Websockets on one document |
| `METIS_COLLAB_MAX_MESSAGE_BYTES` | the body limit | Largest websocket message, 16 MiB at most. A bigger one closes the socket with `1009` |
| `METIS_COLLAB_SOCKET_IDLE_TIMEOUT_MS` | `60000` | Ping interval. A socket that sent nothing since the last ping, not even a pong, is closed with `4408` |
| `METIS_RATE_LIMIT_PER_SECOND` | `50` | Tokens one account gains per second. The bucket covers every route but `/healthz` and every websocket upgrade. Over it: `429 rate_limited` with `Retry-After`. Requests that carry no token share a bucket of their own |
| `METIS_RATE_LIMIT_BURST` | `500` | What a full bucket allows at once |

The defaults sit far above what the web app, collaborative editing and the e2e suites need. A test that wants different numbers sets these variables, or passes `rateLimit` and `collab.limits` to `createVaultServer`. Edge rate limits in front of the container are somebody else's configuration.

## Letting other people in

The token is the vault owner's credential, and a browser should never hold it for a vault it does not own. A front end that does hold it signs a short-lived access ticket per request: one user, one role (`viewer`, `editor` or `owner` on the vault, or `viewer`/`editor` on single notes), sent as the bearer credential in place of the token. The server verifies the HMAC with a key derived from `METIS_SERVER_TOKEN`, so there is nothing else to configure, and it enforces the ticket on every route and on the websocket.

`POST /v1/access/revocations`, owner only, refuses a subject's older tickets and closes the connections their remaining grants no longer cover. `signAccessTicket` in `src/accessTickets.ts` mints one for a self-hosted proxy or a test.

## Against a throwaway vault

```bash
pnpm server:seed /tmp/test-vault.git            # a bare repo with a fake vault
METIS_SERVER_TOKEN=local-dev-token-0123456789 \
  METIS_VAULT_REMOTE_URL=/tmp/test-vault.git \
  METIS_SERVER_DATA_DIR=/tmp/metis-data pnpm run server

curl -H 'Authorization: Bearer local-dev-token-0123456789' http://127.0.0.1:8787/v1/files
pnpm server:bench /tmp/test-vault.git 100   # latency of 100 saves; writes to that remote
pnpm run server:collab-bench /tmp/test-vault.git 30   # commit cadence of collaborative editing
BENCH_FETCH_DELAY_MS=500 BENCH_PUSH_DELAY_MS=1500 pnpm run server:save-bench /tmp/test-vault.git main 30 5
  # save acknowledgement p95, time until each commit is on the remote, saves while it is unreachable
```

The seed script takes a filler-note count as its second argument and refuses a target that already exists. Point none of this at a vault you care about.

Search latency has its own benchmark and notes in [docs/SEARCH-PERFORMANCE.md](docs/SEARCH-PERFORMANCE.md).

## Develop

| Command (repository root) | What it does |
|---|---|
| `pnpm test:server` | Vitest with coverage thresholds, Node environment, real git in temporary directories |
| `pnpm build` | Typechecks this directory with the rest of the repository (`tsc -b`) |
| `pnpm lint` | ESLint |

The file service is Node's standard library, the system `git`, and the wire types in `packages/protocol`. The collaboration channel adds `ws`, `yjs`, `y-protocols`, `lib0` and `jsdom`, and through `packages/markdown-yjs` it pulls in BlockNote and the Markdown pipeline from `src/`. That shared code is written for a bundler, so `scripts/run.ts` bundles an entry point with esbuild and then imports it.

Like `apps/web`, this is a plain directory of the root package, with no `package.json` of its own. It leaves the lockfile alone, and the desktop bundle imports none of it.
