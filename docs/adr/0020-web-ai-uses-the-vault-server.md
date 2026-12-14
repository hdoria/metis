---
status: accepted
date: 2026-12-14
---

# 0020. Web AI uses the vault server

## Context

Tolaria's web chat stores a model key in its hosted account service (TOL-423, upstream ADR 0316). Métis serves a single vault through a self-hosted server, with no hosted account service. Bringing the feature directly would leave the browser dependent on routes Métis cannot serve.

## Decision

The operator may configure one provider and model with the server environment. The web build discovers its model through protocol 1.13 and sends a turn only when the user submits it. The browser shows the provider before sending. The turn has the active note, cited notes and conversation context. The provider receives a text prompt without tools or filesystem access. The server bearer token authorizes this feature. Scoped access tickets, including owner tickets, cannot use the provider credential.

The key belongs to the server and is never returned to the web build. Requests go to fixed provider endpoints. Both the turn and provider stream are bounded, and a browser disconnect cancels the upstream request. The application keeps no separate server-side chat history. Provider policies apply to the request and answer.

## Consequences

A self-hosted installation can answer questions about its notes in the browser without a hosted account. The operator manages the key, provider charges and outbound connectivity. Every user of one server token uses the same configuration. Local and custom provider endpoints remain desktop features.
