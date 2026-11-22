import Graph from 'graphology'
import louvain from 'graphology-communities-louvain'
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force'
import type { VisibleGraph } from './graphModel'
import type { GraphClusters } from './graphSimulation'

/** A group is a Louvain community of at least this many notes; smaller ones stay gray, with no outline. */
export const MIN_GROUP_SIZE = 5
/** `groupOf` for a note that is in no named group. */
export const NO_GROUP = -1

export interface GraphGroup {
  /** Position in the size order, 0 being the biggest group. It changes when another group overtakes this one. */
  index: number
  /** The color slot: kept from the matching group of the previous detection, so a group keeps its color as sizes change. */
  slot: number
  nodeIds: string[]
  /** The best-connected note, which names the group. */
  hubId: string
  title: string
  size: number
}

/** The links between two groups, added up. */
export interface GraphBundle {
  a: number
  b: number
  weight: number
}

export interface GraphCommunities {
  groupOf: Map<string, number>
  groups: GraphGroup[]
  bundles: GraphBundle[]
  anchors: Map<number, { x: number; y: number }>
}

/** Fixed seed: an unseeded run split the same vault into 16 to 20 groups, and the colors changed on every open. */
const LOUVAIN_SEED = 0x4d657469

/** mulberry32: a small seeded generator, enough for Louvain's tie-breaking. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** The notes of a graph in any order and its links as pairs of positions in `ids`, the shape a layout snapshot has. */
export interface GraphTopology {
  ids: readonly string[]
  /** The title of each note, in `ids` order; names a group after its hub. */
  titles: readonly string[]
  /** Flat pairs of positions in `ids`. */
  edges: readonly number[]
}

export function topologyOf(visible: VisibleGraph): GraphTopology {
  const position = new Map(visible.nodes.map((node, index) => [node.id, index]))
  const edges: number[] = []
  for (const { source, target } of visible.edges) edges.push(position.get(source) ?? -1, position.get(target) ?? -1)
  return { ids: visible.nodes.map((node) => node.id), titles: visible.nodes.map((node) => node.entry.title), edges }
}

/** Notes and links in a canonical order, so the same notes give the same groups whatever order they were listed in. */
export interface CanonicalGraph {
  ids: string[]
  /** The title of each note, in `ids` order. */
  titles: string[]
  /** Sorted, de-duplicated links as `from * ids.length + to` over the ranks of the sorted ids. */
  pairs: number[]
}

export function canonicalOf({ ids, titles, edges }: GraphTopology): CanonicalGraph {
  const order = ids.map((_id, position) => position).sort((left, right) => ((ids[left] ?? '') < (ids[right] ?? '') ? -1 : 1))
  const rank = new Array<number>(ids.length)
  order.forEach((position, sorted) => {
    rank[position] = sorted
  })
  const all: number[] = []
  for (let at = 0; at < edges.length; at += 2) {
    const from = rank[edges[at] ?? -1]
    const to = rank[edges[at + 1] ?? -1]
    if (from === undefined || to === undefined || from === to) continue
    all.push(Math.min(from, to) * ids.length + Math.max(from, to))
  }
  all.sort((left, right) => left - right)
  const pairs = all.filter((pair, position) => pair !== all[position - 1])
  return { ids: order.map((position) => ids[position] ?? ''), titles: order.map((position) => titles[position] ?? ''), pairs }
}

function louvainGraph({ ids, pairs }: CanonicalGraph): Graph {
  const graph = new Graph({ type: 'undirected', multi: false })
  for (const id of ids) graph.addNode(id)
  for (const pair of pairs) graph.addEdge(ids[Math.floor(pair / ids.length)] ?? '', ids[pair % ids.length] ?? '')
  return graph
}

/** Folds a number into a two-lane 32-bit hash (the cyrb53 step), about 53 bits in all. */
function foldHash(lanes: [number, number], value: number) {
  lanes[0] = Math.imul(lanes[0] ^ value, 2654435761)
  lanes[1] = Math.imul(lanes[1] ^ value, 1597334677)
}

/**
 * A key for what Louvain reads: which notes exist and which pairs are linked. Titles, types and settings
 * are not in it, so saving a note or moving a slider leaves it alone and the groups stay as they were.
 */
export function structureKey(visible: VisibleGraph): string {
  return keyOf(canonicalOf(topologyOf(visible)))
}

/** The key of a graph already in canonical order. */
export function keyOf({ ids, pairs }: CanonicalGraph): string {
  const lanes: [number, number] = [0xdeadbeef, 0x41c6ce57]
  for (const id of ids) {
    for (let position = 0; position < id.length; position += 1) foldHash(lanes, id.charCodeAt(position))
    foldHash(lanes, -1)
  }
  for (const pair of pairs) foldHash(lanes, pair)
  const digest = (Math.imul(lanes[1] ^ (lanes[1] >>> 15), 2246822507) >>> 0).toString(16) + (Math.imul(lanes[0] ^ (lanes[0] >>> 13), 3266489909) >>> 0).toString(16)
  return `${ids.length}:${pairs.length}:${digest}`
}

function bestConnected(graph: Graph, ids: readonly string[]): string {
  return ids.reduce((best, id) => (graph.degree(id) > graph.degree(best) ? id : best), ids[0] ?? '')
}

type FoundGroup = Omit<GraphGroup, 'slot'>

function namedGroups(graph: Graph, canonical: CanonicalGraph): FoundGroup[] {
  const members = new Map<number, string[]>()
  const communities = louvain(graph, { resolution: 1, rng: seededRandom(LOUVAIN_SEED) })
  for (const id of graph.nodes()) {
    const list = members.get(communities[id] ?? 0)
    if (list) list.push(id)
    else members.set(communities[id] ?? 0, [id])
  }
  const titles = new Map(canonical.ids.map((id, position) => [id, canonical.titles[position] ?? id]))
  return [...members.values()]
    .filter((list) => list.length >= MIN_GROUP_SIZE)
    .map((nodeIds) => ({ nodeIds, hubId: bestConnected(graph, nodeIds) }))
    .sort((left, right) => right.nodeIds.length - left.nodeIds.length || (left.hubId < right.hubId ? -1 : 1))
    .map(({ nodeIds, hubId }, index) => ({ index, nodeIds, hubId, title: titles.get(hubId) ?? hubId, size: nodeIds.length }))
}

/** The two named groups a link joins, smaller index first, or null for a link inside one group or to a loose note. */
function groupPair(groupOf: ReadonlyMap<string, number>, source: string, target: string): [number, number] | null {
  const from = groupOf.get(source) ?? NO_GROUP
  const to = groupOf.get(target) ?? NO_GROUP
  if (from === NO_GROUP || to === NO_GROUP || from === to) return null
  return from < to ? [from, to] : [to, from]
}

function bundlesOf(graph: Graph, groupOf: ReadonlyMap<string, number>): GraphBundle[] {
  const weights = new Map<string, GraphBundle>()
  graph.forEachEdge((_edge, _attributes, source, target) => {
    const pair = groupPair(groupOf, source, target)
    if (!pair) return
    const key = `${pair[0]}-${pair[1]}`
    const bundle = weights.get(key) ?? { a: pair[0], b: pair[1], weight: 0 }
    bundle.weight += 1
    weights.set(key, bundle)
  })
  return [...weights.values()]
}

type AnchorNode = SimulationNodeDatum & { index: number; radius: number }
type BundleLink = SimulationLinkDatum<AnchorNode> & { weight: number }

type Anchor = { x: number; y: number }

const ANCHOR_TICKS = 300
/** A layout seeded from the previous anchors starts calm, so groups that stay the same barely move. */
const SEEDED_ANCHOR_ALPHA = 0.3
const anchorRadius = (size: number) => 30 + Math.sqrt(size) * 22

/**
 * Lays the groups out as heavy nodes joined by their bundles (the notes are not in this simulation), so
 * groups that link a lot sit close and groups that don't keep apart. Dozens of nodes, run synchronously.
 * `seeds` are starting positions by group index, taken from the matching groups of the previous detection.
 */
function anchorsOf(groups: readonly FoundGroup[], bundles: readonly GraphBundle[], seeds: ReadonlyMap<number, Anchor>): Map<number, Anchor> {
  const nodes: AnchorNode[] = groups.map((group) => ({ index: group.index, radius: anchorRadius(group.size), x: seeds.get(group.index)?.x, y: seeds.get(group.index)?.y }))
  const links: BundleLink[] = bundles.map((bundle) => ({ source: bundle.a, target: bundle.b, weight: bundle.weight }))
  forceSimulation(nodes)
    .stop()
    .alpha(seeds.size > 0 ? SEEDED_ANCHOR_ALPHA : 1)
    .force('link', forceLink<AnchorNode, BundleLink>(links).distance(250).strength((link) => Math.min(0.6, link.weight / 40)))
    .force('charge', forceManyBody<AnchorNode>().strength((node) => -node.radius * 25))
    .force('collide', forceCollide<AnchorNode>((node) => node.radius + 40))
    .force('x', forceX<AnchorNode>(0).strength(0.04))
    .force('y', forceY<AnchorNode>(0).strength(0.04))
    .tick(ANCHOR_TICKS)
  return new Map(nodes.map((node) => [node.index, { x: node.x ?? 0, y: node.y ?? 0 }]))
}

interface Overlap {
  current: number
  before: number
  count: number
}

/** How many notes each new group shares with each previous group, largest overlap first. */
function overlapsWith(groups: readonly FoundGroup[], previous: GraphCommunities): Overlap[] {
  const counts = new Map<string, Overlap>()
  for (const group of groups) {
    for (const id of group.nodeIds) {
      const before = previous.groupOf.get(id) ?? NO_GROUP
      if (before === NO_GROUP) continue
      const key = `${group.index}:${before}`
      const overlap = counts.get(key) ?? { current: group.index, before, count: 0 }
      overlap.count += 1
      counts.set(key, overlap)
    }
  }
  return [...counts.values()].sort((left, right) => right.count - left.count || left.current - right.current || left.before - right.before)
}

/** An overlap counts as the same group only when it covers at least half of the smaller of the two. */
function isContinuation(overlap: Overlap, groups: readonly FoundGroup[], previous: GraphCommunities): boolean {
  const smaller = Math.min(groups[overlap.current]?.size ?? 0, previous.groups[overlap.before]?.size ?? 0)
  return overlap.count * 2 >= smaller
}

/**
 * Pairs each new group with the previous group it shares the most notes with, largest overlap first, each
 * group used once. Two groups only pair when the overlap is at least half of the smaller one, so a group
 * that took a few notes from another does not inherit its color. Returns new group index to previous index.
 */
function matchPrevious(groups: readonly FoundGroup[], previous: GraphCommunities | null): Map<number, number> {
  const matches = new Map<number, number>()
  if (!previous) return matches
  const taken = new Set<number>()
  for (const overlap of overlapsWith(groups, previous)) {
    const free = !matches.has(overlap.current) && !taken.has(overlap.before)
    if (!free || !isContinuation(overlap, groups, previous)) continue
    matches.set(overlap.current, overlap.before)
    taken.add(overlap.before)
  }
  return matches
}

/** A matched group keeps the color slot of its previous group; a new one takes the first slot nobody holds. */
function slotsFor(groups: readonly FoundGroup[], matches: ReadonlyMap<number, number>, previous: GraphCommunities | null): number[] {
  const slots = groups.map((group) => {
    const before = matches.get(group.index)
    return before === undefined ? undefined : previous?.groups[before]?.slot
  })
  const used = new Set(slots.filter((slot): slot is number => slot !== undefined))
  let free = 0
  return slots.map((slot) => {
    if (slot !== undefined) return slot
    while (used.has(free)) free += 1
    used.add(free)
    return free
  })
}

/**
 * Splits the visible notes into communities (Louvain, fixed seed, so the same notes always give the same
 * groups). Communities of at least MIN_GROUP_SIZE notes become named groups, biggest first. With the
 * `previous` result, groups that continue it keep their color slot and start their anchors where they were.
 */
export function detectCommunities(visible: VisibleGraph, previous: GraphCommunities | null = null): GraphCommunities {
  return detectIn(canonicalOf(topologyOf(visible)), previous)
}

/** `detectCommunities` for a graph already in canonical order; the layout worker calls it with a layout snapshot. */
export function detectIn(canonical: CanonicalGraph, previous: GraphCommunities | null = null): GraphCommunities {
  const graph = louvainGraph(canonical)
  const found = namedGroups(graph, canonical)
  const matches = matchPrevious(found, previous)
  const slots = slotsFor(found, matches, previous)
  const groups: GraphGroup[] = found.map((group, position) => ({ ...group, slot: slots[position] ?? group.index }))
  const groupOf = groupOfNotes(canonical.ids, groups)
  const bundles = bundlesOf(graph, groupOf)
  return { groupOf, groups, bundles, anchors: anchorsOf(found, bundles, seedsFrom(matches, previous)) }
}

/** Every note's group index, NO_GROUP for notes outside the named groups. */
function groupOfNotes(ids: readonly string[], groups: readonly GraphGroup[]): Map<string, number> {
  const groupOf = new Map<string, number>(ids.map((id) => [id, NO_GROUP]))
  for (const group of groups) for (const id of group.nodeIds) groupOf.set(id, group.index)
  return groupOf
}

/** Matched groups start their anchor where the previous group's anchor was, so the map barely moves. */
function seedsFrom(matches: ReadonlyMap<number, number>, previous: GraphCommunities | null): Map<number, Anchor> {
  const seeds = new Map<number, Anchor>()
  for (const [current, before] of matches) {
    const anchor = previous?.anchors.get(before)
    if (anchor) seeds.set(current, anchor)
  }
  return seeds
}

/** The communities in the shape the layout simulation reads: a group per note (in `ids` order) and x, y per group. */
export function clustersFor(ids: readonly string[], communities: GraphCommunities): GraphClusters {
  const anchors: number[] = []
  for (const group of communities.groups) {
    const anchor = communities.anchors.get(group.index)
    anchors.push(anchor?.x ?? 0, anchor?.y ?? 0)
  }
  return { groups: ids.map((id) => communities.groupOf.get(id) ?? NO_GROUP), anchors }
}
