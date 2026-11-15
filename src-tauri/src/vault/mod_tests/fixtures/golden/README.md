# Golden vault output

`demo-vault-v2.json` is what the Rust scanner (`list_vault`) returns for the `demo-vault-v2/` folder at the repo root. Two tests read it:

- `vault::golden_vault_fixtures` in `src-tauri` compares the Rust scan against it.
- `packages/vault-index/test/golden.test.ts` builds the index in TypeScript from the same folder and compares it field by field.

If either side changes how it reads a note, one of the two tests fails and tells you which note differs. That is the point: the web index and the desktop scanner have to agree.

## What the file holds

An array of normalized entries, one per file in the vault.

- Sorted by path, so diffs stay small.
- Paths are relative to the vault root, with forward slashes (`note.md`, `folder/note.md`).
- No absolute paths and no `modifiedAt` or `createdAt`, so the file is the same on every machine.
- Empty and default fields are left out.

## Regenerate it

Do this only when the scanner or the demo vault changed on purpose (a new `VaultEntry` field, a parsing fix, an edited demo note):

```bash
cd src-tauri
REGENERATE_GOLDEN=1 cargo test --locked --lib vault::golden_vault_fixtures
git diff -- src/vault/mod_tests/fixtures/golden
```

Read the diff before you commit it. If a test fails and you did not mean to change the output, fix the scanner instead of regenerating.

## Check it

```bash
cd src-tauri
cargo test --locked --lib vault::golden_vault_fixtures
cd ../packages/vault-index
pnpm exec vitest run
```

## Add another vault

1. Put the sample vault in its own folder.
2. Copy `test_demo_vault_v2_golden_fixture` in `src-tauri/src/vault/golden_vault_fixtures.rs` and point it at the new folder and a new JSON name.
3. Run once with `REGENERATE_GOLDEN=1` to create the file, then commit the folder and the JSON together.
