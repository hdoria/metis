---
status: accepted
date: 2026-11-14
---

# 0012. en.json is the canonical locale keyset

## Context

Métis is used in Portuguese and English first, and the UI is translated into more languages than I can review myself. Translations drift: a key gets added in one file and forgotten in another, or a placeholder gets renamed in English and the German string keeps the old one and renders a literal `{count}`.

## Decision

UI strings live in flat JSON catalogs in `src/lib/locales/`, one file per locale (21 today, from `pt-BR.json` to `zh-TW.json`). `en.json` is the source: it defines the full set of keys, currently 1,362.

`pnpm l10n:validate` runs `scripts/validate-locales.mjs`, which checks every other catalog against `en.json`:

- every value is a string, and the catalog is flat;
- no key is missing and no key is extra;
- each translated string uses the same `{name}` placeholders as the English one.

CI runs the check, so a pull request that adds a string to the UI has to add it to `en.json` and to every locale.

## Consequences

What it costs:

- Adding one string means touching 21 files, and the translations I cannot read myself stay rough until a speaker fixes them.
- English has to be written first, even for a feature I think about in Portuguese.

What it makes easy:

- A missing translation fails CI before it reaches a user.
- Placeholders cannot break silently, which matters for strings like "{count} notes" in languages with different word order.
- A new locale starts from `en.json`, and the validator lists every key still missing.
