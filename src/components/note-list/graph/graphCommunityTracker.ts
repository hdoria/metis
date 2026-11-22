import { canonicalOf, detectIn, type GraphCommunities, type GraphTopology, keyOf } from './graphCommunities'

export interface TrackedCommunities {
  communities: GraphCommunities
  /** True when this call detected again; false when the notes and links are the ones the last call saw. */
  detected: boolean
}

/**
 * Where detection runs (the layout worker): remembers the last result, so a new detection matches it for
 * color slots and anchors, and skips the detection when only the mode was switched or the notes changed
 * without touching which notes exist and which are linked.
 */
export class CommunityTracker {
  private key: string | null = null
  private latest: GraphCommunities | null = null

  track(topology: GraphTopology): TrackedCommunities {
    const canonical = canonicalOf(topology)
    const key = keyOf(canonical)
    if (this.latest && key === this.key) return { communities: this.latest, detected: false }
    this.latest = detectIn(canonical, this.latest)
    this.key = key
    return { communities: this.latest, detected: true }
  }
}
