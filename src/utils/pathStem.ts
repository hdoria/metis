/** Absolute path with forward slashes and without the `.md` extension. */
export function pathStem(path: string): string {
  return path.replaceAll('\\', '/').replace(/\.md$/, '')
}

/**
 * True when a vault-relative wikilink target (e.g. `projects/plan`) names the note at `path`.
 * Entries carry absolute paths and the vault root is unknown here, so the target
 * must match whole trailing path segments instead of a stripped root prefix.
 */
export function pathStemMatchesTarget(path: string, target: string): boolean {
  if (!target || typeof path !== 'string') return false
  const stem = pathStem(path)
  return stem === target || stem.endsWith(`/${target}`)
}
