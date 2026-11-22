import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import { clustersFor, detectCommunities, MIN_GROUP_SIZE, NO_GROUP, structureKey } from './graphCommunities'
import type { GraphEdgeModel, GraphNodeModel, VisibleGraph } from './graphModel'

function node(id: string): GraphNodeModel {
  return { id, entry: makeEntry({ path: id, filename: `${id}.md`, title: `Note ${id}` }), typeKey: '', degree: 0, size: 5 }
}

function edge(source: string, target: string): GraphEdgeModel {
  const [from, to] = source < target ? [source, target] : [target, source]
  return { id: `${from}\n${to}`, source: from, target: to, kind: 'wikilink', labels: [], direction: 'forward' }
}

/** A clique of `size` notes named `${prefix}0`, `${prefix}1`, and so on. */
function clique(prefix: string, size: number) {
  const ids = Array.from({ length: size }, (_, index) => `${prefix}${index}`)
  const edges = ids.flatMap((left, index) => ids.slice(index + 1).map((right) => edge(left, right)))
  return { ids, edges }
}

function fixture(order: 'forward' | 'reverse' = 'forward'): VisibleGraph {
  const a = clique('a', 8)
  const b = clique('b', 6)
  const c = clique('c', 6)
  const pair = clique('p', 2)
  const edges = [
    ...a.edges,
    ...b.edges,
    ...c.edges,
    ...pair.edges,
    edge('a0', 'b0'),
    edge('a1', 'b1'),
    edge('a2', 'b2'),
    edge('b3', 'c3'),
    edge('p0', 'a5'),
  ]
  const ids = [...a.ids, ...b.ids, ...c.ids, ...pair.ids, 'orphan']
  const nodes = (order === 'forward' ? ids : [...ids].reverse()).map(node)
  return { nodes, edges: order === 'forward' ? edges : [...edges].reverse() }
}

describe('detectCommunities', () => {
  it('finds the dense groups, biggest first, and leaves small ones out', () => {
    const { groups, groupOf } = detectCommunities(fixture())
    expect(groups.map((group) => group.size)).toEqual([8, 6, 6])
    expect(groups.every((group) => group.size >= MIN_GROUP_SIZE)).toBe(true)
    expect(new Set(['a0', 'a7'].map((id) => groupOf.get(id))).size).toBe(1)
    expect(groupOf.get('a0')).toBe(0)
    expect(groupOf.get('p0')).toBe(NO_GROUP)
    expect(groupOf.get('p1')).toBe(NO_GROUP)
    expect(groupOf.get('orphan')).toBe(NO_GROUP)
  })

  it('names a group after its best-connected note', () => {
    const { groups } = detectCommunities(fixture())
    const first = groups.at(0)
    // a0, a1, a2 and a5 each carry one extra link; a0 comes first on the tie.
    expect(first?.hubId).toBe('a0')
    expect(first?.title).toBe('Note a0')
  })

  it('is deterministic: the same notes give the same groups, whatever order they come in', () => {
    const forward = detectCommunities(fixture('forward'))
    const again = detectCommunities(fixture('forward'))
    const reversed = detectCommunities(fixture('reverse'))
    const assignment = (communities: typeof forward) => [...communities.groupOf.entries()].sort(([left], [right]) => (left < right ? -1 : 1))
    expect(assignment(again)).toEqual(assignment(forward))
    expect(assignment(reversed)).toEqual(assignment(forward))
  })

  it('adds up the links between two groups and ignores links to unnamed notes', () => {
    const { bundles, groupOf } = detectCommunities(fixture())
    const key = (left: string, right: string) => [groupOf.get(left), groupOf.get(right)].sort().join('-')
    const weights = new Map(bundles.map((bundle) => [`${bundle.a}-${bundle.b}`, bundle.weight]))
    expect(weights.get(key('a0', 'b0'))).toBe(3)
    expect(weights.get(key('b3', 'c3'))).toBe(1)
    expect(bundles).toHaveLength(2)
  })

  it('gives every group a finite anchor, kept apart from the others', () => {
    const { anchors, groups } = detectCommunities(fixture())
    expect([...anchors.keys()]).toEqual(groups.map((group) => group.index))
    const positions = [...anchors.values()]
    expect(positions.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
    for (const [index, left] of positions.entries()) {
      for (const right of positions.slice(index + 1)) expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeGreaterThan(100)
    }
  })

  it('copes with a graph that has no links', () => {
    const communities = detectCommunities({ nodes: [node('x'), node('y')], edges: [] })
    expect(communities.groups).toEqual([])
    expect(communities.bundles).toEqual([])
    expect(communities.groupOf.get('x')).toBe(NO_GROUP)
  })
})

describe('clustersFor', () => {
  it('lists the group of each note in the order asked, and the anchors by group', () => {
    const communities = detectCommunities(fixture())
    const clusters = clustersFor(['orphan', 'a0', 'b0'], communities)
    expect(clusters.groups).toEqual([NO_GROUP, communities.groupOf.get('a0'), communities.groupOf.get('b0')])
    expect(clusters.anchors).toHaveLength(communities.groups.length * 2)
    expect(clusters.anchors.slice(0, 2)).toEqual([communities.anchors.get(0)?.x, communities.anchors.get(0)?.y])
  })
})

/** The fixture with three more notes in group b, which makes it (9) bigger than group a (8). */
function bGrows(): VisibleGraph {
  const base = fixture()
  const extra = ['b6', 'b7', 'b8']
  const joined = extra.flatMap((id) => ['b0', 'b1', 'b2', 'b3', 'b4', 'b5'].map((other) => edge(id, other)))
  return { nodes: [...base.nodes, ...extra.map(node)], edges: [...base.edges, ...joined, edge('b6', 'b7'), edge('b6', 'b8'), edge('b7', 'b8')] }
}

describe('detectCommunities with the previous result', () => {
  const slotOf = (communities: ReturnType<typeof detectCommunities>, id: string) => communities.groups[communities.groupOf.get(id) ?? NO_GROUP]?.slot
  const anchorOf = (communities: ReturnType<typeof detectCommunities>, id: string) => communities.anchors.get(communities.groupOf.get(id) ?? NO_GROUP) ?? { x: Number.NaN, y: Number.NaN }

  it('numbers the color slots by size the first time', () => {
    const first = detectCommunities(fixture())
    expect(first.groups.map((group) => group.slot)).toEqual(first.groups.map((group) => group.index))
  })

  it('keeps every group on its color slot and near its anchor when a note changes the size order', () => {
    const before = detectCommunities(fixture())
    const after = detectCommunities(bGrows(), before)
    expect(after.groupOf.get('b0')).toBe(0)
    expect(after.groupOf.get('a0')).toBe(1)
    for (const id of ['a0', 'b0', 'c0']) {
      expect(slotOf(after, id)).toBe(slotOf(before, id))
      const moved = Math.hypot(anchorOf(after, id).x - anchorOf(before, id).x, anchorOf(after, id).y - anchorOf(before, id).y)
      expect(moved).toBeLessThan(60)
    }
    const fresh = detectCommunities(bGrows())
    expect(slotOf(fresh, 'b0')).not.toBe(slotOf(before, 'b0'))
  })

  it('gives a group that matches nothing the first slot nobody holds', () => {
    const before = detectCommunities(fixture())
    const other = ['z0', 'z1', 'z2', 'z3', 'z4', 'z5']
    const next = { nodes: [...fixture().nodes, ...other.map(node)], edges: [...fixture().edges, ...other.flatMap((left, index) => other.slice(index + 1).map((right) => edge(left, right)))] }
    const after = detectCommunities(next, before)
    expect(slotOf(after, 'z0')).toBe(3)
    expect(after.groups.map((group) => group.slot).sort()).toEqual([0, 1, 2, 3])
  })

  it('does not pass a color to a group that only took a note or two from another', () => {
    const before = detectCommunities(fixture())
    const group = ['s0', 's1', 's2', 's3', 's4', 's5', 'b0', 'b1']
    const links = group.flatMap((left, index) => group.slice(index + 1).map((right) => edge(left, right)))
    const after = detectCommunities({ nodes: group.map(node), edges: links }, before)
    expect(after.groups).toHaveLength(1)
    expect(before.groups[before.groupOf.get('b0') ?? 0]?.slot).toBe(1)
    expect(after.groups.at(0)?.slot).toBe(0)
  })
})

describe('structureKey', () => {
  it('is the same for the same notes and links in any order, and with a link listed both ways', () => {
    const reversedLink = { ...edge('a0', 'a1'), source: 'a1', target: 'a0', id: 'a1\na0' }
    const plain = fixture('forward')
    const shuffled = { nodes: fixture('reverse').nodes, edges: [...fixture('reverse').edges, reversedLink] }
    expect(structureKey(shuffled)).toBe(structureKey(plain))
  })

  it('ignores titles and other note fields, which Louvain never reads', () => {
    const plain = fixture()
    const renamed = { ...plain, nodes: plain.nodes.map((entry) => ({ ...entry, entry: { ...entry.entry, title: `${entry.entry.title} (edited)` }, size: 9 })) }
    expect(structureKey(renamed)).toBe(structureKey(plain))
  })

  it('changes with a note or a link', () => {
    const plain = fixture()
    expect(structureKey({ ...plain, nodes: [...plain.nodes, node('new')] })).not.toBe(structureKey(plain))
    expect(structureKey({ ...plain, edges: [...plain.edges, edge('a3', 'c3')] })).not.toBe(structureKey(plain))
    expect(structureKey({ ...plain, edges: plain.edges.slice(1) })).not.toBe(structureKey(plain))
  })
})
