import type Graph from 'graphology'
import { useEffect, useMemo, useRef } from 'react'
import type { GraphColorGroup } from '../../../collections/collectionTypes'
import type { VaultEntry } from '../../../types'
import { detectCommunities, type GraphCommunities, structureKey } from './graphCommunities'
import { revealEdgesAt } from './graphMapAppearance'
import type { VisibleGraph } from './graphModel'

/**
 * The groups of the visible notes in Map mode, null in All links. They are detected again only when the
 * notes or the links between them change (the structure key), not on a note save or a settings change, so
 * the layout is not reloaded and the groups do not shuffle. A new detection matches the previous one so
 * groups keep their colors and places; the previous result survives a switch to All links and back.
 */
export function useCommunities(visible: VisibleGraph, enabled: boolean): GraphCommunities | null {
  const key = useMemo(() => (enabled ? structureKey(visible) : null), [enabled, visible])
  const previous = useRef<GraphCommunities | null>(null)
  return useMemo(() => {
    if (key === null) return null
    const found = detectCommunities(visible, previous.current)
    previous.current = found
    return found
    // `visible` is read only when its structure changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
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
