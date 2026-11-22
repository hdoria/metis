import type Graph from 'graphology'
import { type GraphCommunities, NO_GROUP } from './graphCommunities'
import { type GraphPalette, withAlpha } from './graphPalette'

/** Links inside a group are drawn in the group's color, faint, so the group reads as one body. */
const GROUP_EDGE_ALPHA = 0.18
/** Links of the hovered or focused note to other groups are drawn in the color of the group at the far end. */
const REVEALED_EDGE_ALPHA = 0.5
/** What a link between two groups is drawn in: nothing. */
const HIDDEN_EDGE_COLOR = 'rgba(0, 0, 0, 0)'

/** Map mode shows note titles from one zoom step closer, so the group titles and shapes lead (the saved setting is untouched). */
export const MAP_TEXT_FADE_SHIFT = 1

function groupOf(communities: GraphCommunities, node: string): number {
  return communities.groupOf.get(node) ?? NO_GROUP
}

/** The color slot of a note's group, or NO_GROUP. */
function slotOf(communities: GraphCommunities, node: string): number {
  const group = groupOf(communities, node)
  return group === NO_GROUP ? NO_GROUP : communities.groups[group]?.slot ?? group
}

function hideEdge(graph: Graph, edge: string) {
  graph.mergeEdgeAttributes(edge, { color: HIDDEN_EDGE_COLOR, gapColor: HIDDEN_EDGE_COLOR })
}

/**
 * Map mode colors: notes take their group's color, links inside a group the same color faintly, and links
 * between two groups turn invisible (the overlay draws one curve per pair of groups instead). The links
 * stay in the graph, so focusing a note still reaches its neighbours in other groups. Runs after syncGraph,
 * which has just reset every color to the links-mode look.
 */
export function applyMapAppearance(graph: Graph, communities: GraphCommunities, palette: GraphPalette) {
  // No `attributes` hint on purpose: sigma then reprocesses fully, which it must for nodes and links syncGraph just added.
  graph.updateEachNodeAttributes((node, attributes) => ({ ...attributes, color: palette.groupColor(slotOf(communities, node)) }))
  graph.forEachEdge((edge, attributes, source, target) => {
    const from = groupOf(communities, source)
    const to = groupOf(communities, target)
    if (from === NO_GROUP || to === NO_GROUP) return
    if (from !== to) {
      hideEdge(graph, edge)
      return
    }
    const color = withAlpha(palette.groupColor(slotOf(communities, source)), GROUP_EDGE_ALPHA)
    graph.mergeEdgeAttributes(edge, { color, gapColor: attributes.kind === 'relationship' ? color : HIDDEN_EDGE_COLOR })
  })
}

/** A link between two different named groups, which Map mode hides. */
function crossesGroups(communities: GraphCommunities, source: string, target: string): boolean {
  const from = groupOf(communities, source)
  const to = groupOf(communities, target)
  return from !== NO_GROUP && to !== NO_GROUP && from !== to
}

/** Gives the note's links to other groups the far end's color and returns them. */
function revealCrossGroupEdges(graph: Graph, communities: GraphCommunities, node: string): Set<string> {
  const revealed = new Set<string>()
  graph.forEachEdge(node, (edge, attributes, source, target) => {
    if (!crossesGroups(communities, source, target)) return
    const color = withAlpha(String(graph.getNodeAttribute(graph.opposite(node, edge), 'color')), REVEALED_EDGE_ALPHA)
    graph.mergeEdgeAttributes(edge, { color, gapColor: attributes.kind === 'relationship' ? color : HIDDEN_EDGE_COLOR })
    revealed.add(edge)
  })
  return revealed
}

/**
 * While a note is hovered or focused, its links to other groups get a color back (the far end's group
 * color), so the emphasis shows who it links to; the links it showed before go back to hidden. Takes the
 * links shown last time and returns the ones shown now. Only the links touching the two notes are visited.
 */
export function revealEdgesAt(graph: Graph, communities: GraphCommunities, node: string | null, shown: ReadonlySet<string>): Set<string> {
  const now = node && graph.hasNode(node) ? revealCrossGroupEdges(graph, communities, node) : new Set<string>()
  for (const edge of shown) if (!now.has(edge) && graph.hasEdge(edge)) hideEdge(graph, edge)
  return now
}
