---
status: accepted
date: 2026-12-03
---

# 0019. The repository and its releases are public

## Context

`hdoria/metis` was private while the continued tldraw license was pending. `v0.4.0` and `v0.4.1` were published as releases, but a private repository serves their assets only to signed-in collaborators. Everyone else got a 404 on the release page, on the disk image, on `https://metisapp.com.br/updates/stable/latest.json` (it redirects to the latest release on GitHub, see ADR 0010) and on every GitHub link the landing shows: code, docs, issues, license. The landing calls Métis open source under the AGPL, and no visitor could read the source or download the app.

The real alternative was to stay private until the continued tldraw license is configured, as `docs/macos-release.md` required. The tldraw evaluation key expired on 2026-11-27, and builds carrying it hide the whiteboard five seconds after it opens.

## Decision

On 2026-12-03 Hugo made the repository public. Its whole history, issues, published releases and Actions logs are readable without signing in. Before the change, `gitleaks git` scanned every local ref: the only hit in a Métis commit was the placeholder `local-dev-token-0123456789` in `apps/server/README.md`, and no key, certificate or `.env` file appears in the history of `main` or the release tags.

Publishing a release now ships it to everyone: anonymous download from GitHub and the updater path of ADR 0010 both work. Drafts stay visible only to collaborators with write access.

## Consequences

- Visitors can download the disk image and installed copies receive updates again.
- `v0.4.1` is public with the expired tldraw evaluation key, so the whiteboard disappears five seconds after it opens until a release carries the continued license.
- Anything committed is public at once. Secrets were already kept out of Git; that rule now has no safety margin.
- The landing still has no download button and still says public distribution waits for the whiteboard license. Changing that copy is separate work.
