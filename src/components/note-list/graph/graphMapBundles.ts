import type { GraphBundle } from './graphCommunities'

/** Pairs of groups with fewer links than this are left out of the map; they would only add noise. */
export const MIN_BUNDLE_WEIGHT = 5

/** The heaviest bundle touching each group, first one wins a tie. */
function strongestPerGroup(bundles: readonly GraphBundle[]): Set<GraphBundle> {
  const strongest = new Map<number, GraphBundle>()
  const offer = (group: number, bundle: GraphBundle) => {
    const current = strongest.get(group)
    if (!current || bundle.weight > current.weight) strongest.set(group, bundle)
  }
  for (const bundle of bundles) {
    offer(bundle.a, bundle)
    offer(bundle.b, bundle)
  }
  return new Set(strongest.values())
}

/**
 * The bundles the map draws: every pair with at least MIN_BUNDLE_WEIGHT links, plus each group's strongest
 * bundle however thin, so a group that links out at all never looks isolated.
 */
export function drawnBundles(bundles: readonly GraphBundle[]): GraphBundle[] {
  const strongest = strongestPerGroup(bundles)
  return bundles.filter((bundle) => bundle.weight >= MIN_BUNDLE_WEIGHT || strongest.has(bundle))
}
