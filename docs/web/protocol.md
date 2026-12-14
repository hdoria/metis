# Métis remote protocol

Version 1.13. The HTTP and websocket protocol between a Métis client and a server that hosts one vault as a git working clone. `packages/protocol/src/index.ts` carries the wire types, the version constant, the capability list and the error codes; when this page and that file disagree, the file is right. The reference server is `apps/server`, the reference client `packages/collab-client`.

Two ideas hold the whole thing together. A vault stays a git repository of markdown files and attachments, so the desktop app, the server and `git log` all see the same bytes ([ADR 0004](../adr/0004-git-is-the-sync-mechanism.md), [ADR 0009](../adr/0009-web-build-talks-to-a-remote-vault-server.md)). And every file carries a revision that anyone can recompute: the `etag` is the git blob id, `sha1("blob <size>\0" + bytes)`.

## Talk to a server with curl

Sumi Advocacia keeps its vault in a repository called `sumi`. The server hosting it binds `127.0.0.1:8787` by default and wants the bearer token in every request:

```bash
export METIS_URL=http://127.0.0.1:8787
export METIS_TOKEN='…'   # the server's METIS_SERVER_TOKEN
metis() { curl -s -H "Authorization: Bearer $METIS_TOKEN" "$@"; }
```

Start with the vault description. It tells you the protocol version, what the server can do, and what your credential may do:

```bash
metis "$METIS_URL/v1/vault"
```

```json
{
  "protocolVersion": "1.13",
  "capabilities": ["files.read", "files.write", "sync.git", "collab.yjs", "access.tickets"],
  "vault": { "name": "sumi", "branch": "main", "head": "9f2c7b1e…" },
  "collab": {
    "available": true,
    "path": "/v1/collab/docs",
    "docFormat": "metis.blocknote/1",
    "blocksFragment": "blocks",
    "frontmatterField": "frontmatter",
    "metaMap": "meta"
  },
  "access": { "subject": null, "grants": [{ "scope": "*", "role": "owner" }] }
}
```

Read a note. The response carries its revision in `ETag` and, for notes, the id of its collaborative document in `Metis-Doc-Id`:

```bash
metis -i "$METIS_URL/v1/files/projects/aurora-labor-defense.md"
```

Write it back with the revision you edited. Every path segment is percent-encoded; the slashes stay:

```bash
metis -X PUT -H 'If-Match: "4c1d9a3f…"' \
  --data-binary @aurora-labor-defense.md \
  "$METIS_URL/v1/files/projects/aurora-labor-defense.md"
```

```json
{
  "outcome": "updated",
  "path": "projects/aurora-labor-defense.md",
  "etag": "7b55e0c2…",
  "commit": "a3f9d14c…",
  "pushed": false,
  "docId": "4f2b8c1a-6d3e-4a07-9b55-2e1c7d0a9f31"
}
```

`pushed: false` means the commit is safe on the server, flushed to disk before the answer, and has not reached the git remote yet. Pushes run in the background a few seconds later, so that is the normal answer to a write (ADR 0309); the change feed's `push-success` says when it lands. A push that fails is retried on its own, with a growing delay, until it lands. If someone pushes the same file before the server's commit gets there, the write keeps the path it was answered with and the pushed version becomes a conflict copy next to it (ADR 0310).

## Transport, credentials and negotiation

The reference server binds loopback and speaks plain HTTP. To listen on anything else, set `METIS_SERVER_ALLOW_NON_LOOPBACK=1`, and put a proxy that terminates TLS in front of it. It will not start without `METIS_SERVER_TOKEN`, and the token must have at least 16 characters. That token is the owner credential for the one vault the server hosts.

Send it as `Authorization: Bearer <token>` on every route. The exception is `GET /healthz`, which needs no credential, is not rate limited and reveals nothing about the vault: `200 {"status":"ok"}` once the vault is ready, `503 {"status":"not_ready"}` before. A request with no credential or a wrong one gets `401 unauthorized` and `WWW-Authenticate: Bearer`.

Responses always carry `Metis-Protocol-Version`, plus `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`. If your client sends `Metis-Protocol-Version` too, the server compares majors and answers `400 unsupported_protocol_version` on a mismatch. Inside a major, a new minor adds routes, optional fields, capabilities or error codes and removes nothing, so skip what you do not know.

`GET /v1/vault` lists the server's capabilities. Look one up before calling what it covers:

- **Files.** `files.read`, `files.write`, `files.rename` and `files.delete` cover the file routes. `files.conflict-copy` means a write that cannot have its path is saved beside it. `files.rename.links` means `POST /v1/rename` can rewrite wikilinks.
- **Folders.** `folders.rename`, `folders.create` and `folders.delete`, one per folder route.
- **Reading the vault.** `search.text` for `GET /v1/search`; `entries.index` and `entries.delta` for `GET /v1/entries` without and with `since`; `changes.feed` for `GET /v1/changes`; `docs.ids` when notes carry a stable `docId`.
- **Sync and imports.** `sync.git` when a git remote backs the vault, which is what gives `pushed` and `POST /v1/sync` a meaning. `attachments.import` for `POST /v1/attachments/imports`.
- **Sharing.** `access.tickets` for access tickets, `access.authors` for the `author` a ticket may name.
- **Live editing.** `collab.yjs`, `collab.awareness` and `collab.tickets` come as a set. A server without the channel lists none of them.

## Paths

Paths start at the vault root and use `/` between segments. In a URL each segment is percent-encoded, so Caio's note `clients/Padaria Aurora/petição.md` travels as `/v1/files/clients/Padaria%20Aurora/peti%C3%A7%C3%A3o.md`. The server refuses these with `400 invalid_path`:

- anything over 1024 bytes of UTF-8;
- a backslash, or a byte below 0x20, or 0x7f;
- a segment that is empty, `.` or `..`, which is how a path tries to leave the vault;
- a segment that starts with `.git` in any letter case, so git's own files stay unreachable.

Symbolic links are left out of listings and checked out as plain files (`core.symlinks=false`), and the clone keeps bytes as they arrive (`core.autocrlf=false`).

## Limits

Budgets are kept per account. The bearer token is one account, each access ticket subject is another, and every request without a valid credential lands in one shared anonymous bucket. A storm of bad tokens drains that bucket and leaves real accounts alone.

For HTTP:

| What | Default | Over the limit |
|---|---|---|
| Requests | 50 per second, bursts up to 500 | `429 rate_limited`, with `Retry-After` and `details.retryAfterSeconds` in whole seconds. The charge happens before authentication, on every route except `/healthz`. |
| Body size | 25 MiB | `413 payload_too_large`, decided from `Content-Length` when it declares more |
| Image import | 15 MiB, 15 s, at most 5 redirects | `413 payload_too_large` or `502 remote_unavailable` |

For websockets:

| What | Default | Over the limit |
|---|---|---|
| Upgrades | Charged like requests | An accepted upgrade costs its account. A refused one costs whichever bucket an HTTP request with the same header would hit. Out of budget means `429`. |
| Sockets per account | 128 | `429` without `Retry-After`, since a slot opens only when one of that account's sockets closes |
| Sockets per document | 32 | The same `429` |
| Message size | The body limit, capped at 16 MiB | Close code `1009` |
| Silence | 60 s | The server pings on that interval and closes, with `4408`, a socket that sent nothing at all since the previous ping (a pong counts) |

Back off on `429` and after a socket closes. `CollabProvider` waits 500 ms before its first reconnect and doubles the wait each time, up to 15 s.

## Errors

Every refusal has the same body. `code` is stable, `message` is for a person reading logs:

```json
{
  "error": {
    "code": "precondition_failed",
    "message": "projects/aurora-labor-defense.md changed since the given revision",
    "details": { "current": { "path": "projects/aurora-labor-defense.md", "etag": "7b55e0c2…" } }
  }
}
```

Grouped by what the client should do about it:

| Status | `code` | Meaning |
|---|---|---|
| **Fix the request** | | |
| 400 | `invalid_path` | The path fails a rule under [Paths](#paths) or its percent-encoding is broken. |
| 400 | `invalid_request` | A body, field or query parameter is malformed. |
| 400 | `unsupported_protocol_version` | The client sent a major the server does not speak. |
| 405 | `method_not_allowed` | Wrong method for this route. `Allow` names the right ones. |
| 413 | `payload_too_large` | The body, or an imported image, is over the limit. |
| 426 | `upgrade_required` | The collaboration route was called as plain HTTP. |
| 428 | `precondition_required` | A write or delete did not say which version it builds on. |
| **Check the credential** | | |
| 401 | `unauthorized` | No credential, a wrong token, or a forged, expired or revoked ticket. |
| 403 | `forbidden` | The ticket only reads here, may not change the vault's structure, or is not an owner. |
| 404 | `not_found` | Nothing at that file, document or route. A path no grant covers answers the same way. |
| **Re-read and decide** | | |
| 409 | `destination_exists` | The rename or folder target is taken, or the path names a folder. |
| 412 | `precondition_failed` | A rename or delete sent an old `etag`. `details.current` holds the current one. |
| **Wait or give up** | | |
| 429 | `rate_limited` | The account spent its request budget. |
| 500 | `internal` | Something unexpected. The server logs the cause and does not return it. |
| 501 | `not_implemented` | This server does not serve the collaboration channel. |
| 502 | `remote_unavailable` | An image import failed: the host returned an error, redirected too often or ran out of time. |

One `409` is a success: a write saved as a conflict copy answers `409` with a `WriteResult` body and no `error`.

## Routes

Everything lives under `/v1`. The tables give the shape; the TypeScript interfaces in `packages/protocol/src/index.ts` give the field types.

### Reading the vault

| Route | Answer |
|---|---|
| `GET /v1/vault` | `200` with `VaultResponse`: version, capabilities, `{ name, branch, head }`, collaboration settings, and `access` for this caller. |
| `GET /v1/files[?prefix=<path prefix>]` | `200 { head, files: FileEntry[] }`. Each entry has `path`, `size`, `etag`, and `docId` for notes. `prefix` is a plain string prefix. |
| `GET /v1/files/<path>` | `200` with the bytes, `ETag`, `Metis-Doc-Id` for notes, and `Content-Type: text/markdown; charset=utf-8` for `.md` or `application/octet-stream` otherwise. `If-None-Match` with the current etag gets `304`. |
| `GET /v1/entries[?since=<head>]` | `200 { head, entries: VaultEntry[] }`, or with `since` a delta `{ head, changed, deleted }`. The `ETag` combines the head with a digest of the caller's grants, so two accesses never share a cached answer. `If-None-Match` gets `304` on the full listing. |
| `GET /v1/search?q=<text>[&limit=<n>]` | `200 { results, truncated }`. `q` is one line of 1 to 200 characters, matched case-insensitively against the content and the path of every markdown note outside dot folders. `limit` defaults to 50 and is capped at 200. Each result has `path`, `pathMatch` and up to 3 matches of `{ line, text }`, each cut at 300 characters. |

A `VaultEntry` is the parsed view of a file: `title`, `filename`, `isA`, `aliases`, `belongsTo`, `status`, `relationships`, `outgoingLinks`, `snippet`, `wordCount`, `fileSize`, `hasH1` and `fileKind` (`markdown`, `text` or `binary`). Clients use it to draw lists and graphs without reading every file.

### Changing files

| Route | Answer |
|---|---|
| `PUT /v1/files/<path>` | `201` for `created` and `recreated`, `200` for `updated` and `unchanged`, `409` for `conflict`. Body is a `WriteResult`; `Server-Timing` reports the pull, commit and push phases. |
| `DELETE /v1/files/<path>` | `200 { path, commit, pushed }`. Needs `If-Match` with an etag; `If-Match: *` is refused. |
| `POST /v1/rename` | `200` with `RenameResult`. |
| `POST /v1/attachments/imports` | The `WriteResult` of the stored image. |

A write states what it was based on, or it is refused with `428`:

| Header | Meaning |
|---|---|
| `If-Match: "<etag>"` | I edited this revision. A file that moved on since becomes a conflict copy; a file that was deleted comes back, as `recreated`. |
| `If-None-Match: *` | I believe this path is free. |
| `If-Match: *` | Overwrite whatever is there. |

When the stored revision is not the one the client edited, the bytes are committed next to the file as `projects/aurora-labor-defense (conflict 2026-03-02 1412).md`, in UTC, numbered if that name is taken too. The answer is `409` with `outcome: "conflict"`, `path` pointing at the copy, and `current` naming the version that kept the requested path. The save is never dropped on the floor.

`POST /v1/rename` takes `{ from, to, ifMatch?, rewriteLinks?, title?, oldTitle? }` and moves the note in one commit. With `rewriteLinks: true` the wikilinks to it across the vault are rewritten in that same commit, and `rewritten` lists the notes that changed. `title` is written to the note's `title` property when it differs from the old one; `oldTitle` says which title the links use, read from the note when omitted. `from === to` with a `title` retitles in place. A taken destination is `409 destination_exists`.

`POST /v1/attachments/imports` takes `{ "url": "https://…" }` and downloads the image server-side into `attachments/<millis>-<name>.<ext>`, never over an existing file. Only `http` and `https`, no credentials in the URL, and `image/jpeg`, `png`, `gif`, `webp`, `bmp` or `tiff` by content type. Every resolved address is checked and the socket is pinned to it, so DNS cannot rebind the fetch to an internal host; each redirect is checked again.

### Folders

Git keeps no empty folder, so a folder created through the protocol holds an empty `.keep` file.

| Route | Body | Answer |
|---|---|---|
| `POST /v1/folders` | `{ path }` | `201 { path, commit, pushed }`. `409` when anything is already there. |
| `POST /v1/folders/delete` | `{ path }` | `200 { path, commit, pushed, deleted }` with every file removed. A folder with no tracked file is `404`. |
| `POST /v1/folders/rename` | `{ from, to, rewriteLinks? }` | `200` with `moved` listing every file's old and new path. |

Renaming `projects` to `matters` is a single commit that moves every tracked file under it. Pass `rewriteLinks: true` and a link written with the folder in it, `[[projects/aurora-labor-defense]]`, becomes `[[matters/aurora-labor-defense]]`. A link by title or by bare file name already resolves after the move, so it stays as written. Moving a folder into itself (`to` inside `from`) is `400 invalid_request`.

### Sync and the change feed

`POST /v1/sync` pulls, then pushes anything pending, and answers `200 { head, pulled, pushed }`. `pulled: false` means the git remote could not be reached and the server is serving its own copy. Clients call it to pick up what the desktop app pushed.

`GET /v1/changes` is a Server-Sent Events stream of `text/event-stream`. Each `data:` line is a `ChangeEvent`:

```
data: {"type":"commit","head":"a3f9d14c…","paths":["projects/aurora-labor-defense.md"]}
```

`type` is `commit`, `pull`, `push-success` or `push-failed`. `paths` comes with commits only, `error` with `push-failed` only. The first event on a new connection is `{"type":"commit","head":"connected"}`. A connection opened on an access ticket only hears about paths it may read, and a commit that touched none of them is not sent at all.

## Access tickets

Only the owner holds the server token. Everyone else reaches the vault through a front end that keeps the token, signs a short-lived ticket per person, and sends it as `Authorization: Bearer <ticket>`. Minting happens in that front end; the server checks signatures and grants and nothing else. Servers before 1.9 reject every ticket with `401`, which fails closed.

A ticket is `ta1.<payload>.<signature>`, both base64url. The signature is HMAC-SHA256 over the text `ta1.<payload>`, keyed with HMAC-SHA256(the server token, `metis access ticket v1`). Whoever holds the token can mint tickets; nobody else can.

```json
{
  "v": 1,
  "sub": "person-bianca-torres",
  "grants": [
    { "scope": "*", "role": "viewer" },
    { "scope": "projects/lins-estate.md", "role": "editor" }
  ],
  "iat": 1772452320000,
  "exp": 1772452920000,
  "author": { "name": "Bianca Torres", "email": "bianca@sumi.adv.br" }
}
```

What the server checks: `v` is 1, `sub` is 1 to 200 characters, `grants` has 1 to 100 entries, `exp` is in the future, `exp - iat` is at most 10 minutes, and `iat` is no more than 60 seconds ahead of the server's clock. The whole ticket is at most 16 KiB. Unknown fields are ignored. A malformed `author` spoils the ticket.

Roles are ordered. `viewer` reads what its scope covers, `editor` also writes the content of what its scope covers, `owner` is the token's own role and is only valid on the vault scope `*`. A path scope is one note, and may carry `viewer` or `editor` only.

| Action | Needs |
|---|---|
| Read a file, a listing entry or a change event | `viewer` on the vault or on that path. Anything outside every grant answers `404`, so the ticket learns nothing about what exists. |
| Write the content of a file | `editor` on the vault or on that path, otherwise `403 forbidden`. |
| Create, rename or delete files and folders, import an attachment | `editor` on the vault. |
| `POST /v1/sync` | Any `editor` grant. |
| `POST /v1/access/revocations` | `owner`, so the token or a vault-scoped owner ticket. |

### Public-link visitors

A subject that starts with `link:`, such as `link:l_8f3…`, is an anonymous visitor of an anyone-with-the-link URL of one note ([ADR 0327](../adr/0327-members-guests-and-public-link-visitors.md)). Every visitor of one link shares that subject, so one revocation closes them all. Such a ticket holds exactly one grant, `viewer` or `editor` on one `.md` note. A `link:` ticket with the vault scope `*`, a second grant or any other file is refused with `401`, so a link visitor never lists the vault, never sees another note, and never adds, moves or deletes files.

### Who the commit names

Commits are made by the server, as `Metis Remote <remote@metis.invalid>` unless the host sets another committer. With `author` on the ticket, the commits a subject's changes cause name the person in a trailer:

```
Update projects/lins-estate.md

Co-authored-by: Bianca Torres <bianca@sumi.adv.br>
```

`name` is at most 100 characters, `email` at most 254 and shaped `x@y`; neither may hold control characters or angle brackets, and leading or trailing whitespace is refused. The owner's own commits get no trailer, so they stay exactly as they were. When a flush or a replay covers several people, each appears once, in the order they first took part.

### Revoking

`POST /v1/access/revocations` takes `{ subject, grants?, before? }` and answers `200 { closed }`. `grants` is what the subject still holds, none by default. `before` is a time in milliseconds on the minting clock, now by default.

Say Helena takes Bianca from editor to viewer on `projects/lins-estate.md`. The front end posts `{ "subject": "person-bianca-torres", "grants": [{ "scope": "projects/lins-estate.md", "role": "viewer" }] }`, then mints Bianca's next tickets from its updated records. On the server, any ticket of hers signed up to `before` stops working, and so do collaboration tickets obtained with one. Her write socket on the Lins note closes with `4403`; a read socket stays open, because `viewer` still covers it. Change feeds she can no longer read close too, and `closed` counts everything that was shut.

## Git order of operations

The server owns one git working clone per vault, and its remote is called `upstream`. Mutations take a single lock and run one at a time: touch the files, commit, flush. The git remote stays off that path: fetches and pushes run in the background, outside the lock, so a slow or unreachable GitHub never holds or fails a save (ADR 0309). Every 30 seconds the server also fetches on its own; `METIS_VAULT_FETCH_INTERVAL_MS=0` turns that off, and then only writes and `POST /v1/sync` pull.

Take the Sumi vault. Rafael pushes an edit to `project-vale-norte-contract.md` from his desktop. If the server has nothing unpushed, it hard-resets to `upstream` and is done.

Now say the server could not reach the remote for a while, and in that window Rafael pushed while Bianca saved two notes through the web build. The remote wins. The server resets to it and replays Bianca's two changes file by file as a single new commit, keeping the co-authors of the commits it replaced. A replayed change to a file Rafael also touched is saved as a conflict copy, and a replayed deletion of such a file is dropped.

A rejected push sends the server back to integrate the remote, and the push is retried until it lands. A save already answered `updated` keeps its path through that replay; the remote version of the same file becomes the conflict copy (ADR 0310). No force-push ever happens, and a commit that reached the remote is never rewritten.

Shutdown writes every open document to its file, commits and pushes. If the push fails, the log says how many commits are still local. A remote with no commits is a startup error, so seed it with a vault first.

## Collaboration

Several people can type in the same note at the same time, each over a websocket into one shared Yjs document. The file on disk stays the thing of record: the server builds the document from the markdown, writes it back to the markdown, and can throw the document away and build it again.

### Document ids

Every note the server serves gets a `docId`, a random UUID, and the live document of that note is addressed by it. Rename `project-lins-estate.md` on the desktop, push, and the server keeps the same id once the rename is pulled. The id lives only in server state, so the note's file never changes because of it. Deleting a note retires its id, and a conflict copy starts with a new one. If the server loses its state, every note gets a new id and every document is rebuilt from the Markdown.

### Opening a socket

A browser's websocket API has no way to set `Authorization`. The client spends its credential on a one-use ticket first:

```bash
metis -X POST -d '{"docId":"4f2b8c1a-6d3e-4a07-9b55-2e1c7d0a9f31","access":"write"}' \
  "$METIS_URL/v1/collab/tickets"
```

`201` answers `{ ticket, expiresAt, path, access }`. The ticket is 32 random bytes, lives 60 seconds, and opens one document once. `access` is `write` by default; `read` joins without the ability to edit, and asking for `write` on a note the credential may only read is refused.

Then open `GET /v1/collab/docs/<docId>?ticket=<ticket>` as a websocket. A caller that can send headers may skip the ticket and send its credential instead, and gets the most its access allows on that document. A plain HTTP request to the route is `426 upgrade_required`; a server without the channel answers `501 not_implemented`.

Frames are the y-websocket framing, so a stock Yjs provider connects: the first varint is `0` for sync, `1` for awareness, `3` for an awareness query. Unknown message types are ignored, which is how the channel grows.

| Close code | Meaning |
|---|---|
| `1001` | The room is closing: the last client left, or the server is stopping. |
| `1009` | A frame above the message limit. |
| `4400` | The message could not be read. |
| `4403` | The access this socket was opened with was revoked or narrowed. |
| `4408` | Nothing arrived for the idle timeout. |
| `4410` | The note was deleted. |
| `4422` | A change is not valid for this kind of document. |

### Shared types

`metis.blocknote/1` is the format of the document behind a note, and its name is bumped when the shared types inside change. There are three of them, and a document may hold nothing else ([ADR 0005](../adr/0005-blocknote-editor-with-a-yjs-markdown-codec.md)):

| Name | Type | Holds |
|---|---|---|
| `blocks` | `Y.XmlFragment` | The note body, which is what BlockNote's collaboration binding edits. |
| `frontmatter` | `Y.Text` | The frontmatter, which BlockNote does not model. |
| `meta` | `Y.Map` | `format`, `baseRevision` (the etag of the markdown the document was last reconciled with), and `conflictCopy` when there is one. |

`meta` is the server's to write. A change to it from a client is put back at once and the correction goes to everyone. The server also checks the vocabulary of every incoming change on a scratch copy first: an unknown shared type, node, attribute or mark is turned down with `4422`. It checks vocabulary and not structure on purpose, because two valid edits can merge into a structure the editor schema dislikes, and editors repair that on read. A change that builds on something the server has not seen yet is left out without blaming the sender, which then gets a sync step 1 so it resends the change together with its base.

### What happens to a document

When Caio opens `project-aurora-labor-defense.md` in the browser, the server loads the document from its stored snapshot if it has one and builds it from the Markdown otherwise. A snapshot whose `baseRevision` differs from the file's current etag is reconciled with the file before anyone sees it. Snapshots live in the blob store under the `docId`, so the server and a reconnecting browser share one Yjs history.

While Caio types, nothing touches git. The document is written back through the same path a `PUT` takes: 5 seconds after his last keystroke, or 60 seconds after the oldest edit still unwritten, whichever comes first. It is also written when the last person leaves and when the server stops. Lines he did not touch keep their bytes, and if the result equals the file, no commit is made. An empty room stays alive for 30 seconds, so reloading the page does not rebuild it.

Suppose Helena pushes a change to the same note from her desktop while Caio is still in it. If the document has no unwritten edits, it takes Helena's version. If their edits sit on different lines, the server merges the three versions in one transaction that every open browser receives. If they touched the same lines, the document wins and Caio keeps everything under his cursor: the document is rebased onto Helena's file and written over it, Helena's version is committed beside it as a conflict copy, and `meta.conflictCopy` gives the copy's path so the editor can say where it went.

A rename pulled from git carries the open document along with its `docId` and its unwritten edits, and the next flush writes to the new path. A pulled deletion first writes the unwritten edits back to the old path, which brings the note back with them, and then closes the room with `4410`.

## AI chat

`GET /v1/ai/capabilities` returns `{ "available": true, "provider": "…", "model": "…" }` only to the server bearer credential when the operator enabled AI. Other authenticated sessions see `{ "available": false }`.

`POST /v1/ai/chat` accepts `message`, the displayed `provider` and `model`, and optional `systemPrompt`. The same server bearer is required. A provider or model change returns `409` before the server shares any content. The response is `text/event-stream` with one JSON `data:` event per frame (`TextDelta`, `Done`, or `Error`). A failed or incomplete provider response does not count as a completed turn. The server accepts one in-flight turn, bounds the body, and cancels the upstream request if the browser disconnects. Neither the key nor a raw provider error is sent back. See [ADR 0020](../adr/0020-web-ai-uses-the-vault-server.md).

## Version history

Minor versions only add. A client that stays inside an older minor keeps working.

| Version | Added |
|---|---|
| 1.1 | The collaboration channel and `POST /v1/collab/tickets`. |
| 1.2 | The change feed (`GET /v1/changes`) and the vault index (`GET /v1/entries`). |
| 1.3 | `POST /v1/attachments/imports` and the `remote_unavailable` code. |
| 1.4 | `rewriteLinks`, `title` and `oldTitle` on `POST /v1/rename`. |
| 1.5 | The fork keeps the live document, and `meta.conflictCopy` names the copy of the incoming file. Up to 1.4 the file kept its path and the document's version became the copy. |
| 1.6 | Rate limits and websocket limits: `rate_limited` with `Retry-After`, the `429` upgrade refusal, the `4408` idle close. |
| 1.7 | `POST /v1/folders/rename`. |
| 1.8 | `POST /v1/folders` and `POST /v1/folders/delete`. |
| 1.9 | Access tickets, the `forbidden` code, `POST /v1/access/revocations`, the `4403` close code, and `access` in `GET /v1/vault`. |
| 1.10 | The optional `author` of an access ticket and its `Co-authored-by` trailer. |
| 1.11 | Note history: `GET /v1/history/<path>` lists a note's checkpoints (`?checkpoint=<id>` serves one) and `POST /v1/restore` writes one back as a new commit, behind `history.read` and `history.restore` (ADR 0312). |
| 1.12 | The `link:` subject prefix for public-link visitors, whose tickets carry exactly one note grant (ADR 0327). |
| 1.13 | The optional server-configured AI capability and streaming chat routes (ADR 0020). |
