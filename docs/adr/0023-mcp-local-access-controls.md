---
status: accepted
date: 2026-12-18
---

# 0023. MCP vault lifecycle and WebSocket bridges have local access controls

## Context

ADR 0007 gave AI agents twelve MCP tools and a WebSocket bridge on ports 9730 (tools) and 9731 (UI actions) that only checked the remote address and the Origin header. Upstream Tolaria found three gaps (TOL-579, TOL-580, TOL-581) that apply to Métis unchanged:

- `attach_vault` and `clone_vault` accepted any absolute folder, and `clone_vault` passed any `remoteUrl` to `git clone`, including local paths, `file://` URLs and addresses on the local or private network.
- Any local process that sent no Origin could call every tool on port 9730, and any page served from `http://localhost:<port>` could send UI actions to the window through port 9731.

## Decision

**Vault lifecycle tools work only inside folders the user allows.** Métis stores the list as `mcp_allowed_roots` in its own `settings.json` (namespace `io.github.hdoria.metis`), edited in Settings > AI Agents. No MCP tool writes it. `mcp-server/vault-allowed-roots.js` reads it on every call; with no roots set, only `~/Documents` is allowed. Paths are compared after resolving symlinks, and clone re-checks the parent folder before and after Git runs.

**Clone accepts only https and ssh remotes on public hosts** (`mcp-server/clone-remote-policy.js`). Local paths, `file://`, `http://`, transport helpers and local or private addresses are rejected before Git starts. Git runs with `GIT_ALLOW_PROTOCOL=https:ssh`, without redirects, and pinned to the address that passed the check.

**Every bridge client sends a token that Métis creates on each launch.** `src-tauri/src/mcp/bridge_token.rs` creates a 256-bit token, passes it to `ws-bridge.js` as `METIS_BRIDGE_TOKEN` and writes it with mode `0600` to `mcp-bridge-token` in the Métis config folder. The window gets it through the `get_mcp_bridge_token` command; stdio MCP servers read the file on every connect attempt. The bridge compares tokens in constant time and rejects every client when it has none. The loopback and Origin checks stay in place. The bridge exits when its stdin pipe from Métis closes.

This narrows the bridge access described in ADR 0007; the rest of ADR 0007 still holds.

## Consequences

- Agents that attached or cloned outside `~/Documents` get an error that names Settings > AI Agents until the user adds a folder.
- Processes of other users cannot use either bridge. Processes of the same user can read the token file, as they can already read the vault; the boundary is the user account.
- Durable MCP entries in third-party client configs carry no secret and do not change between launches.
- Git older than 2.37 cannot honor the https address pin, so MCP refuses https clones of named hosts there and suggests updating Git or using ssh.
- Running `node mcp-server/ws-bridge.js` by hand now needs `METIS_BRIDGE_TOKEN`.
- A filesystem race by a same-user process that can already write inside an allowed root is narrowed, not closed; Node has no portable descriptor-relative rename.

MCP uses system OpenSSH for URL-based clones and connects to a verified address. Repositories that require a custom SSH command or a host alias can be cloned outside MCP and added as an existing vault from an allowed folder.
