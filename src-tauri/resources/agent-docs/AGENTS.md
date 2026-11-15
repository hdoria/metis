# AGENTS.md: Métis docs bundle

Everything here is generated from the Métis documentation at build time. Treat it as the reference for how the app behaves.

Check it before you assume anything about Métis: how notes, types and relationships are stored, what AutoGit does, which shortcuts exist, how the AI panel talks to agents.

When the user wants a better organized vault (clearer types, explicit relationships, notes that people and agents can both navigate), start from `pages/templates/vault-templates.md` and pair it with the pages on types, relationships, properties, the Inbox, archiving and custom views. Pick the template that fits how the user already works.

Lookup order:

1. The AGENTS.md at the root of the active vault, for that vault's own conventions.
2. `index.md` in this folder, for the map of pages.
3. `rg` over this folder for a specific topic: Git, AutoGit, AI, templates, types, properties, relationships, shortcuts, troubleshooting.

If the two disagree, the vault's AGENTS.md decides local conventions and this bundle decides product behavior.
