import type Graph from 'graphology'
import { useEffect, useRef, useState } from 'react'
import type { GraphColorGroup } from '../../../collections/collectionTypes'
import type { VaultEntry } from '../../../types'
import type { GraphCommunities } from './graphCommunities'
import { revealEdgesAt } from './graphMapAppearance'
import type { VisibleGraph } from './graphModel'

/**
 * The groups of the visible notes in Map mode, null in All links and until the first detection arrives. The
 * layout worker detects them (only when the notes or the links between them change, not on a note save or a
 * settings change) and posts each result through `receive`, so the main thread never waits for one. A
 * detection that is still running leaves the previous groups on screen. The previous result survives a
 * switch to All links and back.
 */
export function useCommunities(enabled: boolean) {
  const [found, receive] = useState<GraphCommunities | null>(null)
  return { communities: enabled ? found : null, receive }
}

interface RevealSource {
  graph: Graph
  communities: GraphCommunities | null
  /** The hovered note, else the focused one. */
  node: string | null
  /** What the sync effect redraws the links from; each change resets the links, so the reveal is applied again. */
  visible: VisibleGraph
  typeEntryMap: Record<string, VaultEntry>
  theme: string
  groups: GraphColorGroup[]
}

/** Map mode: draws the links of the hovered or focused note to other groups for as long as the emphasis lasts. */
export function useRevealedMapEdges({ graph, communities, node, visible, typeEntryMap, theme, groups }: RevealSource) {
  const shown = useRef<ReadonlySet<string>>(new Set())
  useEffect(() => {
    shown.current = communities ? revealEdgesAt(graph, communities, node, shown.current) : new Set()
  }, [graph, communities, node, visible, typeEntryMap, theme, groups])
}
