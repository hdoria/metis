# Server search: index and benchmark

`src/searchIndex.ts` keeps every markdown note of the vault in memory, lowercased, and answers `GET /v1/search` from that. The index is serialized to `search-index.json` in the blob store with the commit it was built from, so a restart reads it back instead of re-reading the vault.

On startup the stored index is compared with the vault's head. Same commit: it is used as it is. Different: the changed files since that commit are reapplied, up to 500 of them, because past that a full rebuild costs about the same. A stored index that is missing, of another version or unreadable is logged and rebuilt. Writes, renames and deletes update the affected note in place and save again.

Ranking is deliberately plain. A query that matches a whole word of the title scores 10, a title substring scores 5, and each content match adds 0.5 up to 20 matches. Frontmatter and fenced code blocks are excluded from the searchable text, so a query never hits a YAML key or a code sample. A result carries at most 3 snippets, each the matching line trimmed to 300 characters.

## Benchmark

`scripts/search-bench.ts` generates 6,000 notes into a throwaway git clone under the system temp directory, builds the index over them, runs 10 warm-up queries and then 100 measured queries from a rotating list of 10 terms, each with a limit of 50 results. It prints mean, p50, p95 and p99, and exits non-zero when p95 goes over 300 ms. The temp directory goes away at the end.

```bash
node --experimental-strip-types apps/server/scripts/run.ts apps/server/scripts/search-bench.ts
```

Run it when you change matching, scoring or snippet extraction. It has no package script and no CI job, and it writes nowhere outside its own temp directory.

## Tests

`test/searchIndex.test.ts` has 16 cases over real git repositories in temporary directories: title and content matching, case folding, title-over-content ranking, snippets with multibyte text, frontmatter and code-block exclusion, the write/delete/rename updates, persistence and rebuild of a stale index, and the result and per-file limits. They run under `pnpm test:server`.
