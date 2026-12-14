import type { MarkdownLinkDestination } from './markdownLinkDestinations.ts'
import type { MarkdownLinkPath } from './markdownLinkPath.ts'

/** Resolve candidates in source order. A resolved link owns its entire destination. */
export function resolveMarkdownLinkDestinations(
  destinations: readonly MarkdownLinkDestination[],
  findTarget: (candidate: MarkdownLinkPath) => string | null,
): string[] {
  const targets: string[] = []
  let resumeAt = 0
  for (const { candidates, end, start } of destinations) {
    if (start < resumeAt) continue
    for (const candidate of candidates) {
      const target = findTarget(candidate)
      if (target === null) continue
      targets.push(target)
      resumeAt = end + 1
      break
    }
  }
  return targets
}

/** Resolve a destination in a remote vault's relative path space without consulting the host filesystem. */
export function relativeMarkdownNotePath(sourcePath: string, candidate: MarkdownLinkPath): string | null {
  const directory = sourcePath.split('/').slice(0, -1)
  const segments = candidate.rootRelative ? [] : directory
  for (const segment of candidate.path.split('/')) {
    if (segment === '..') {
      if (segments.length === 0) return null
      segments.pop()
    } else if (segment !== '' && segment !== '.') {
      segments.push(segment)
    }
  }
  const path = segments.join('/')
  return /\.md$/i.test(path) ? path : null
}
