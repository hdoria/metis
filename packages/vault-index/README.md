# @metis/vault-index

Turns a list of vault files into the entries Métis lists, links and searches. One function, no file system: you read the files, this parses them.

The desktop app scans a vault in Rust (`src-tauri/src/vault/`). The server and the web build have no Rust, so they parse the same vault here. A test keeps the two honest: `test/golden.test.ts` indexes `demo-vault-v2/` and compares every field against the fixture the Rust scanner wrote, `src-tauri/src/vault/mod_tests/fixtures/golden/demo-vault-v2.json`.

## Use it

```typescript
import { readFile, stat } from "node:fs/promises";
import { buildVaultIndex, type VaultFile } from "../../packages/vault-index/src/index.ts";

const path = "projects/aurora-labor-defense.md";
const stats = await stat(`${vaultDir}/${path}`);
const files: VaultFile[] = [
	{
		relativePath: path,
		content: await readFile(`${vaultDir}/${path}`, "utf8"),
		size: stats.size,
		createdAt: stats.birthtimeMs,
		modifiedAt: stats.mtimeMs,
	},
];

const entries = buildVaultIndex(files);
```

`buildVaultIndex` maps each file to one `VaultEntry` and returns them sorted by path. It never reads, writes or stats anything.

## What ends up in an entry

| Field | Where it comes from |
|---|---|
| `path`, `filename` | the relative path you passed |
| `title` | the first `# H1` of the body, else frontmatter `title`, else the filename with dashes and underscores as spaces and each word capitalized |
| `isA` | `type`, `Is A` or `is_a`, with wikilink brackets and a `.md` suffix stripped. `Note` when the key is absent |
| `aliases`, `belongsTo`, `status` | `aliases`/`Aliases`, `belongs_to`/`Belongs To`/`belongsTo`, `Status`/`status`. Left out when empty |
| `relationships` | every frontmatter key whose value holds wikilinks, plus `Type` pointing at `isA`. Keys starting with `_` and the reserved ones (`Status`, `aliases`, `icon`, `order` and friends) are skipped |
| `outgoingLinks` | the `[[wikilinks]]` in the body, deduplicated and sorted. Fenced code blocks are skipped |
| `snippet` | the body's prose, up to 160 bytes, with headings, fences, list markers and inline markup removed |
| `wordCount` | words after the first H1, counting letters and digits only |
| `hasH1` | whether the body has an `# H1` |
| `fileKind` | `markdown` for `.md`, `binary` for the known image, archive, media and library extensions, `text` for everything else |
| `fileSize` | the `size` you passed |

A file that is not markdown gets a path, a filename, a title and a size, with an empty snippet and a zero word count. `.yml` and `.yaml` take the title from a top-level `name:` line, so a view file shows its own name in the list.

## The pieces underneath

`src/index.ts` re-exports both layers it is built from, and the server uses them directly:

- `frontmatter.ts`: `parseDocument`, `frontmatterScalar`, `frontmatterList`, `frontmatterFlag`, `frontmatterRelationships`, `frontmatterProperties`. The parser handles single values, `- ` lists and block scalars, and nothing else.
- `markdown.ts`: `deriveTitle`, `extractSnippet`, `extractOutgoingLinks`, `hasH1`, `countWords`.

`apps/server/src/noteTitle.ts` takes `parseDocument` and `frontmatterScalar` to read one title without building an index. `apps/server/src/vaultIndex.ts` builds the whole thing and keeps it in the blob store.

Consumers import by relative path. No `package.json` declares `@metis/vault-index` as a dependency yet, so the specifier in that import does not resolve at run time.

## Tests

From this directory:

```bash
pnpm test
```

Two suites run. The golden test above, and `test/performance.test.ts`, which indexes 6,000 synthetic notes and fails if it takes 3 seconds or more. `apps/server/test/desktopParity.test.ts` covers the same package from the server side, under `pnpm test:server` at the repository root.
