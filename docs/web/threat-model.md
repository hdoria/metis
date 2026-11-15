# Métis web: threat model

Scope: the self-hosted server in `apps/server/src`, the browser build in `apps/web`, and the client
code they share (`src/lib`, `packages/protocol`, `packages/collab-client`). The account service
behind `/api/shares` lives outside this repository, so nothing here describes it. A self-hosted
server has no such API, and the shell then offers no sharing (`src/lib/sharing/sharesApi.ts`).

## What is worth protecting

| Asset | Where it lives |
|---|---|
| The vault's files and git history | the server's working clone, `METIS_SERVER_DATA_DIR/vault` |
| The server token, which is the owner credential | `METIS_SERVER_TOKEN`, and whatever the client puts it in |
| Access tickets, signed on that token, scoped to one subject | minted by whoever holds the token |
| The git remote URL, with any credentials in it | `METIS_VAULT_REMOTE_URL`, the clone's config |
| The S3 key pair | `METIS_R2_ACCESS_KEY_ID`, `METIS_R2_SECRET_ACCESS_KEY` |
| Browser-side copies of notes | the `metis-entries` IndexedDB database and the service worker's caches |

## Trust boundaries

The server crosses four of them. A browser talks to it over HTTP and one websocket per open note.
It talks to the vault's git remote. With `METIS_BLOBSTORE=r2` it signs requests to an S3 endpoint.
And on a client's say-so it fetches an image from a host it has never seen
(`POST /v1/attachments/imports`).

Inside the container, git and the file system are one boundary of their own: a note's name is
attacker-controlled text that ends up in an `execFile` argument vector and a path on disk.

## Who the attacker is

1. **No credential.** Reaches the port, guesses, floods.
2. **A scoped access ticket.** Holds `viewer` or `editor` on one note or on the vault, and wants
   the rest of it, or wants to keep what was revoked.
3. **A URL.** Gets the server to fetch something: cloud metadata, a service on the private network,
   a 40 GB response.
4. **A hostile vault.** Commits a file named `.git/config`, a symlink to `/etc/passwd`, a path
   that looks like a pathspec.

## Credentials and scope

`Access` (`access.ts`) is what one request may do. The bearer token is `Access.OWNER` and carries
`owner` on the vault scope `*`. Everything else comes from an access ticket.

A ticket is `ta1.<payload>.<signature>`, both base64url. The signature is HMAC-SHA256 over
`ta1.<payload>` with a key derived from the server token (`accessTickets.ts`), so the token holder
can mint tickets and nobody else can. Verification compares with `timingSafeEqual`, and the payload
has to pass every check before it becomes an `Access`: version 1, a subject of 1 to 200 characters,
1 to 100 grants whose scopes are `*` or a valid vault path, `iat` no more than 60 s ahead of the
server clock, `exp` in the future, and a lifetime of at most 10 minutes. The token itself is
compared the same way, over SHA-256 digests, in `isAuthorized` (`httpIo.ts`).

Roles rank `viewer` < `editor` < `owner`. Reads need `viewer` on the path, content writes need
`editor` on it, and creating, moving or deleting anything needs `editor` on the whole vault.
Revoking needs `owner`, which only a vault-scope grant can carry.

A path that no grant covers answers 404, not 403: `requireRead` throws `notFound`, so a viewer
cannot map the vault by reading status codes. Listings are filtered the same way through
`access.visible()`: `GET /v1/files`, search results, `GET /v1/entries` and the SSE change feed all
drop paths the caller cannot read. Entity tags of the entries route get a `viewTag()` suffix, a
truncated SHA-256 of the subject and its grants, so two accesses never share a cached view of the
same vault head.

`POST /v1/access/revocations` (owner only) writes a cutoff per subject. Tickets of that subject
minted at or before the cutoff stop being accepted for the rest of their short life, and every open
websocket and change feed admitted on them is closed unless the remaining access still covers what
it opened (`accessRevocations.ts`, `upgrade.ts`). Cutoffs older than twice the maximum ticket
lifetime are dropped, since they can no longer refuse anything.

## Paths

`vaultPath()` (`paths.ts`) is the only way a client-supplied path becomes a `VaultPath`, and the
type is branded so the compiler asks for it. It rejects an empty path, anything over 1024 bytes,
backslashes, C0 and DEL control characters, empty, `.` and `..` segments, and any segment starting
with `.git` in any case. File routes percent-decode the URL path first and answer 400 on invalid
encoding (`routes.ts`).

Blob store keys are a closed alphabet, `[A-Za-z0-9_-][A-Za-z0-9._-]*` per `/`-separated segment,
so no key can leave the root or the bucket (`store.ts`). The web client refuses the same shapes
before sending them (`assertVaultPath` in `packages/collab-client/src/remoteHttp.ts`), and the
collaborative page validates the token, display name and note path it was handed by a form, a URL
or session storage (`sessionInput.ts`).

## Git

Every `git` call goes through `git()` in `git.ts`: an argument vector, no shell, inside the clone's
directory. Four settings are passed on the command line, where no repository or user configuration
can undo them.

- `--literal-pathspecs`, because a note may legitimately be called `:(glob)*.md`.
- `core.symlinks=false`, so a committed symlink is checked out as a plain file and a hostile vault
  cannot point outside itself.
- `commit.gpgsign=false`, so the server never waits on a signing key.
- `core.quotepath=false`, so non-ASCII names come back as themselves.

`GIT_TERMINAL_PROMPT=0` keeps a credential prompt from hanging the process, `LC_ALL=C` keeps the
output parseable, and `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` are deleted from the
environment so no parent process can redirect the vault's commands at another repository. The clone
persists `core.symlinks=false` and `core.autocrlf=false` in its own config (`gitRepo.ts`).

`GET /v1/vault` reports the remote's basename, never its URL, so credentials embedded in
`METIS_VAULT_REMOTE_URL` do not reach a client (`vault.ts`).

## Outbound fetches

`POST /v1/attachments/imports` takes a URL from a client, which is the one request that makes the
server connect wherever it is told. `remoteImage.ts` allows http and https only, refuses a URL with
credentials in it, and checks the address before and after every redirect. The check is
`isPublicAddress` (`publicAddress.ts`): a `BlockList` that rejects IPv4 loopback, private,
link-local (169.254.0.0/16, which is where cloud metadata lives), shared, reserved and multicast
ranges, and accepts IPv6 only inside global unicast 2000::/3 minus the Teredo, 6to4 and
documentation ranges.

DNS rebinding is handled by passing `guardedLookup` as the request's `lookup`: it resolves, refuses
the host unless every returned address passes, then hands back the checked address, so the socket
connects to what was inspected. The response has to be a known image content type, and the
attachment is written under `attachments/<millis>-<name>.<ext>` with `If-None-Match: *`, so an
import never lands on an existing file. The name comes from the URL's last segment with everything
outside letters, digits, `.`, `_` and `-` replaced.

The S3 endpoint is operator configuration, so it is not attacker-controlled, but a typo or a
tampered environment would still point signed store requests at an internal service. `main.ts`
checks every configured endpoint at startup against the same address policy and fails with a
message for the operator (`storeEndpoint.ts`), and `R2BlobStore` checks each connection again
through `guardedLookup`. `METIS_R2_ALLOW_PRIVATE_ENDPOINT=1` lifts both for a local MinIO, and only
together with `NODE_ENV=development`.

## The websocket channel

Browsers cannot put an `Authorization` header on a websocket. So a client that already has a
credential asks `POST /v1/collab/tickets` for a 32-byte random ticket that opens one document,
works once, and expires after 60 s (`collab/tickets.ts`). Upgrades also accept a header credential
directly, in which case the socket opens with the most that credential allows on the document:
write when it can write, read when it can only read, 404 when it allows nothing (`upgrade.ts`).

Message handling is in `packages/protocol/src/collabWire.ts`. Anything over 16 MiB is refused
before it is decoded, and the `ws` layer closes the socket at `maxPayload` before buffering the
frame. Unknown message types are ignored so the channel can grow. Sync step 2 and update messages
from a read-only sender are decoded and dropped, never applied. An awareness update is stripped
down to the entries whose client ids the sender owns, so one peer cannot publish presence or a
cursor as somebody else.

Messages that arrive while the document is still opening go into a `WaitingRoom` capped at one
message in total. Past that, the socket is closed with 1009.

## Request bodies and responses

JSON bodies are parsed into an object or refused with 400, and each field is checked by type before
use: `optionalString`, `optionalFlag`, `grantsFrom` for grants, `revocationTime` for a safe-integer
timestamp (`routes.ts`). Writes need a precondition (`If-Match`, `If-Match: *` or
`If-None-Match: *`) or they answer 428, so no client overwrites a version it never saw. Deletes
need an exact etag.

Every reply carries `cache-control: no-store`, `x-content-type-options: nosniff` and
`x-frame-options: DENY` (`httpIo.ts`). A 401 adds `www-authenticate: Bearer`, a 429 adds
`retry-after`. Errors answer `{ error: { code, message, details } }`; anything that is not a
`VaultError` is logged on the server and answered as a bare 500, so stack traces and internal
paths stay in the container. The server sends no CORS headers at all, which is why the dev preview
proxies `/v1` to it (`apps/web/previewOptions.ts`): the page talks to its own origin.

The server speaks plain HTTP. `bindHost` refuses any non-loopback bind unless
`METIS_SERVER_ALLOW_NON_LOOPBACK=1` is set, which is the operator saying there is a
TLS-terminating proxy in front (`config.ts`). `METIS_SERVER_TOKEN` is required and has to be at
least 16 characters, so the server cannot start without a credential.

## Limits

| Limit | Default | Where |
|---|---|---|
| Requests per account | 50/s, burst 500 | `rateLimit.ts`, `METIS_RATE_LIMIT_PER_SECOND`, `METIS_RATE_LIMIT_BURST` |
| Request body | 25 MiB | `METIS_SERVER_MAX_BODY_BYTES`, enforced on `content-length` and again while reading |
| Websocket message | the body limit, never above 16 MiB | `METIS_COLLAB_MAX_MESSAGE_BYTES` |
| Open sockets per account | 128 | `METIS_COLLAB_MAX_CONNECTIONS` |
| Open sockets per document | 32 | `METIS_COLLAB_MAX_CONNECTIONS_PER_DOC` |
| Socket idle timeout | 60 s | `METIS_COLLAB_SOCKET_IDLE_TIMEOUT_MS` |
| Remote image | 15 MiB, 15 s, 5 redirects | `remoteImage.ts` |
| Search query | one line, 200 characters, limit capped at 200 | `routes.ts` |
| Git command | 30 s, 256 MiB of output | `git.ts` |

One bearer token is one account, and so is each ticket subject (`credentials.ts`). Requests with no
valid credential share a single anonymous bucket, so a flood of bad credentials cannot slow a real
account down. Every websocket upgrade is charged too: an admitted one to its account, a refused one
to the bucket an HTTP request with the same credentials would have used. `/healthz` is the one route
that is never charged and never authenticated.

Idle sockets are pinged every interval and closed with 4408 when nothing came back since the last
ping. Browsers answer pings themselves, so only a dead or stuck peer is dropped
(`collab/connectionLimits.ts`).

## What the browser keeps

The web build caches the vault's entries in IndexedDB (`metis-entries`) for instant startup, and
the service worker caches the shell and read notes per account. All of it is deleted when the
account signs out or is deleted: `clearOfflineData()` drops the entries snapshot, every Métis cache
and the worker's own state (`src/lib/offline/offlineMode.ts`, triggered by the
`metis:account-signed-out` and `metis:account-deleted` events). While the browser reports no
network, the vault is read-only and a write is refused instead of being queued
(`assertVaultWritable`).

Error telemetry is off until the user turns it on, and the web build scrubs note paths and tickets
out of URLs before anything is sent. See [telemetry.md](telemetry.md).

## Known gaps

- **No per-IP limit.** Buckets are per account, and every caller without a valid credential shares
  the anonymous one. That stops credential floods from costing an account anything, and it also
  means one unauthenticated client can empty the anonymous bucket for all of them. A per-IP limit
  belongs in the proxy.
- **No message rate limit on an open socket.** Messages are capped in size, and sockets are capped
  per account and per document, but a connected editor can send as fast as it likes.
- **No idle timeout on the change feed.** SSE connections close when the client goes away or the
  server shuts down. Nothing closes a silent one (`changeEmitter.ts`).
- **No CSP from the bundle.** `apps/web` ships static files and no response headers. Content
  security policy, HSTS and the Sentry ingestion origin in `connect-src` are the host's to set.
- **The S3 endpoint is trusted as configuration.** The address checks above are the only guard;
  an operator who can set the environment can point the store at any public host.
