---
status: accepted
date: 2026-11-14
---

# 0007. An MCP server lets AI agents work on the vault

## Context

I use AI agents every day, and most of what I want from them involves my notes: find the procedure, update the project, draft the meeting note. Copying text into a chat window does not scale.

Agents already speak the Model Context Protocol. If Métis exposes the vault over MCP, any agent that supports it can read and write notes with the same rules the app uses.

## Decision

Métis ships an MCP server in `mcp-server/`, written in Node on `@modelcontextprotocol/sdk` and served over stdio. It exposes twelve tools:

- Read: `search_notes`, `get_note`, `get_vault_context`, `list_vaults`.
- Write: `create_note`, `update_note`, `append_to_note`.
- Vault lifecycle: `attach_vault`, `clone_vault`, `refresh_vault`.
- App control: `open_note`, `highlight_editor`.

The same tool service also runs behind a WebSocket bridge (`ws-bridge.js`, ports 9730 and 9731 by default) that only accepts loopback connections. That is how an agent can open a note in the running app or highlight text in the editor.

The server writes plain files. It does not talk to a database or to the app's internals, so an agent's edit is the same kind of change as a person's.

## Consequences

What it costs:

- Agents write to the same files the user is editing. The app depends on its file watcher and conflict handling to pick those changes up cleanly.
- The MCP server reimplements part of the vault rules (frontmatter defaults, type instance defaults) in JavaScript, next to the Rust ones. They have to agree.
- An agent with write tools can make a mess. History in git is the safety net.

What it makes easy:

- Claude, Codex or any MCP client works on the vault without custom glue.
- A firm like Sumi Advocacia can ask an agent to prepare the weekly deadline review from the notes Caio already keeps.
