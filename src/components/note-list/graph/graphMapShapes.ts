import type Graph from 'graphology'
import type { GraphCommunities, GraphGroup } from './graphCommunities'
import { centroid, convexHull, expandFrom, type Point } from './graphMapGeometry'

/** How far the outline of a group stands off its notes (0.08 is 8% further out from the centre). */
const HULL_GROWTH = 0.08

/** The outline, centre and hub of one group in graph coordinates. */
export interface GroupShape {
  group: GraphGroup
  hull: Point[]
  center: Point
  hub: Point | null
}

function shapeOf(graph: Graph, group: GraphGroup): GroupShape | null {
  const points: Point[] = []
  for (const id of group.nodeIds) {
    if (!graph.hasNode(id)) continue
    const { x, y } = graph.getNodeAttributes(id) as { x: number; y: number }
    points.push([x, y])
  }
  if (points.length === 0 || !graph.hasNode(group.hubId)) return null
  const { x, y } = graph.getNodeAttributes(group.hubId) as { x: number; y: number }
  const center = centroid(points)
  return { group, hull: expandFrom(convexHull(points), center, HULL_GROWTH), center, hub: [x, y] }
}

/**
 * The shapes of the groups in graph coordinates. Sigma's camera is an affine map, so a hull, a centre or a
 * hub only changes when notes move, not when the view pans or zooms: the shapes are rebuilt after notes
 * move, are added or are dropped, and a camera-only frame reuses them.
 */
export class GroupShapes {
  private shapes: GroupShape[] = []
  private stale = true
  private readonly graph: Graph
  private readonly communities: GraphCommunities
  private readonly invalidate = () => {
    this.stale = true
  }
  private readonly onNodeChange = (payload: { type: string; name?: string | number }) => {
    if (payload.type === 'set' && (payload.name === 'x' || payload.name === 'y')) this.stale = true
  }
  private readonly onEachNodeChange = (payload: { hints?: { attributes?: (string | number)[] } }) => {
    const attributes = payload.hints?.attributes
    if (!attributes || attributes.includes('x') || attributes.includes('y')) this.stale = true
  }

  constructor(graph: Graph, communities: GraphCommunities) {
    this.graph = graph
    this.communities = communities
    graph.on('eachNodeAttributesUpdated', this.onEachNodeChange)
    graph.on('nodeAttributesUpdated', this.onNodeChange)
    graph.on('nodeAdded', this.invalidate)
    graph.on('nodeDropped', this.invalidate)
    graph.on('cleared', this.invalidate)
  }

  /** Call when a note was moved by hand (sigma's drag writes the position, then emits `nodeDrag`). */
  invalidateShapes() {
    this.stale = true
  }

  get(): readonly GroupShape[] {
    if (this.stale) {
      this.shapes = this.communities.groups.flatMap((group) => shapeOf(this.graph, group) ?? [])
      this.stale = false
    }
    return this.shapes
  }

  dispose() {
    this.graph.off('eachNodeAttributesUpdated', this.onEachNodeChange)
    this.graph.off('nodeAttributesUpdated', this.onNodeChange)
    this.graph.off('nodeAdded', this.invalidate)
    this.graph.off('nodeDropped', this.invalidate)
    this.graph.off('cleared', this.invalidate)
  }
}
