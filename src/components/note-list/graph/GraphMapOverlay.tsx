import './GraphMapOverlay.css'
import type Graph from 'graphology'
import { useEffect, useRef } from 'react'
import type { GraphGroupName } from '../../../collections/collectionTypes'
import { type AppLocale, translate } from '../../../lib/i18n'
import type { GraphCommunities } from './graphCommunities'
import { GraphGroupTitleName } from './GraphGroupTitleName'
import { curveControl, type Point } from './graphMapGeometry'
import { type GroupShape, GroupShapes } from './graphMapShapes'
import type { VisibleGraph } from './graphModel'
import { withAlpha } from './graphPalette'
import type { GraphRenderer } from './graphRenderer'
import { useGroupNames } from './useGroupNames'

interface GraphMapOverlayProps {
  renderer: GraphRenderer
  graph: Graph
  communities: GraphCommunities
  visible: VisibleGraph
  locale: AppLocale
  /** The names the owner gave to groups, and how to save new ones. */
  groupNames: GraphGroupName[]
  onGroupNamesChange: (names: GraphGroupName[]) => void
}

const HULL_FILL_ALPHA = 0.07
const HULL_STROKE_ALPHA = 0.25
const BUNDLE_ALPHA = 0.55
const BUNDLE_CURVATURE = 0.25
/** Pairs of groups with fewer links than this are left out of the map; they would only add noise. */
const MIN_BUNDLE_WEIGHT = 5
const TITLE_GAP_PX = 6
const OFFSCREEN_MARGIN_PX = 300

/** A group's shape in screen pixels, for one frame. */
interface PlacedGroup {
  color: string
  hull: Point[]
  center: Point
  hub: Point | null
  /** The highest point of the outline on screen. */
  top: number
}

function toViewport(renderer: GraphRenderer, [x, y]: Point): Point {
  const placed = renderer.graphToViewport({ x, y })
  return [placed.x, placed.y]
}

/** Sigma's camera is affine, so only the outline corners, the centre and the hub need converting each frame. */
function placeGroup(renderer: GraphRenderer, graph: Graph, shape: GroupShape): PlacedGroup {
  const hull = shape.hull.map((corner) => toViewport(renderer, corner))
  let top = Number.POSITIVE_INFINITY
  for (const [, y] of hull) if (y < top) top = y
  const color = graph.hasNode(shape.group.hubId) ? String(graph.getNodeAttribute(shape.group.hubId, 'color')) : ''
  return { color, hull, center: toViewport(renderer, shape.center), hub: shape.hub ? toViewport(renderer, shape.hub) : null, top }
}

function drawHull(context: CanvasRenderingContext2D, { color, hull }: PlacedGroup) {
  if (hull.length < 3) return
  context.beginPath()
  hull.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)))
  context.closePath()
  context.fillStyle = withAlpha(color, HULL_FILL_ALPHA)
  context.strokeStyle = withAlpha(color, HULL_STROKE_ALPHA)
  context.lineWidth = 1
  context.setLineDash([3, 4])
  context.fill()
  context.stroke()
}

/** One curve per pair of groups, thicker the more links it stands for, in the color of the bigger group. */
function drawBundles(context: CanvasRenderingContext2D, placed: ReadonlyMap<number, PlacedGroup>, communities: GraphCommunities) {
  context.setLineDash([])
  for (const bundle of communities.bundles) {
    const ends = bundleEnds(placed, bundle)
    if (ends) drawBundle(context, ends, bundle.weight)
  }
}

interface BundleEnds {
  from: Point
  to: Point
  color: string
}

/** Where a bundle starts and ends on screen, or null when it is too thin to draw or a group has no hub. */
function bundleEnds(placed: ReadonlyMap<number, PlacedGroup>, { a, b, weight }: GraphCommunities['bundles'][number]): BundleEnds | null {
  const from = placed.get(a)
  const to = placed.get(b)
  if (weight < MIN_BUNDLE_WEIGHT || !from?.hub || !to?.hub) return null
  return { from: from.hub, to: to.hub, color: from.color }
}

function drawBundle(context: CanvasRenderingContext2D, { from, to, color }: BundleEnds, weight: number) {
  const control = curveControl(from, to, BUNDLE_CURVATURE)
  context.beginPath()
  context.moveTo(from[0], from[1])
  context.quadraticCurveTo(control[0], control[1], to[0], to[1])
  context.strokeStyle = withAlpha(color, BUNDLE_ALPHA)
  context.lineWidth = Math.min(6, 0.6 + Math.sqrt(weight) * 0.35)
  context.stroke()
}

type Viewport = { width: number; height: number }

const within = (value: number, size: number) => value > -OFFSCREEN_MARGIN_PX && value < size + OFFSCREEN_MARGIN_PX

/** A title stays shown while its anchor is on screen or within a margin around it. */
function isNearViewport([x, y]: Point, viewport: Viewport): boolean {
  return within(x, viewport.width) && within(y, viewport.height)
}

function placeTitle(title: HTMLElement | undefined, group: PlacedGroup | undefined, viewport: { width: number; height: number }) {
  if (!title) return
  if (!group) {
    title.style.visibility = 'hidden'
    return
  }
  const [x] = group.center
  title.style.visibility = isNearViewport([x, group.top], viewport) ? 'visible' : 'hidden'
  title.style.color = group.color
  title.style.transform = `translate(${x}px, ${group.top - TITLE_GAP_PX}px) translate(-50%, -100%)`
}

function fitCanvas(canvas: HTMLCanvasElement, viewport: { width: number; height: number }): CanvasRenderingContext2D | null {
  const ratio = window.devicePixelRatio || 1
  const width = Math.round(viewport.width * ratio)
  const height = Math.round(viewport.height * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d')
  if (!context) return null
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, viewport.width, viewport.height)
  return context
}

/**
 * The Map mode layer: an outline behind every group, one curve per pair of linked groups, and a title with
 * the note count above each group. The outlines are drawn on a 2D canvas under the WebGL canvas and the
 * titles are HTML above it, both placed after every sigma frame (no React render per frame), like the
 * labels. The outlines are computed in graph coordinates when notes move; each frame only converts their
 * corners to the screen. The layer ignores the pointer so wheel zoom and drag reach the canvas; only a
 * group's name takes it, to be renamed.
 */
export function GraphMapOverlay({ renderer, graph, communities, visible, locale, groupNames, onGroupNamesChange }: GraphMapOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titlesRef = useRef<HTMLDivElement>(null)
  const { titles, rename } = useGroupNames({ communities, visible, saved: groupNames, onChange: onGroupNamesChange })

  useEffect(() => {
    const shapes = new GroupShapes(graph, communities)
    const draw = () => {
      const canvas = canvasRef.current
      const titleLayer = titlesRef.current
      if (!canvas || !titleLayer) return
      const viewport = renderer.getDimensions()
      const context = fitCanvas(canvas, viewport)
      const placed = new Map<number, PlacedGroup>()
      for (const shape of shapes.get()) placed.set(shape.group.index, placeGroup(renderer, graph, shape))
      if (context) {
        for (const group of placed.values()) drawHull(context, group)
        drawBundles(context, placed, communities)
      }
      communities.groups.forEach((group, position) => placeTitle(titleLayer.children.item(position) as HTMLElement | undefined, placed.get(group.index), viewport))
    }
    draw()
    renderer.on('afterRender', draw)
    const moved = () => shapes.invalidateShapes()
    renderer.on('nodeDrag', moved)
    return () => {
      renderer.off('afterRender', draw)
      renderer.off('nodeDrag', moved)
      shapes.dispose()
    }
  }, [communities, graph, renderer])

  return (
    <>
      <canvas ref={canvasRef} className="graph-map-hulls" aria-hidden="true" data-testid="graph-map-hulls" />
      <div ref={titlesRef} className="graph-map-titles" data-testid="graph-map-titles">
        {communities.groups.map((group, position) => (
          <div key={group.index} className="graph-map-title" data-testid="graph-map-title">
            <GraphGroupTitleName name={titles[position] ?? group.title} locale={locale} onRename={({ name }) => rename({ position, name })} />
            <span className="graph-map-title__count">{translate(locale, 'graph.map.noteCount', { count: group.size })}</span>
          </div>
        ))}
      </div>
    </>
  )
}
