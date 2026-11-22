import { describe, expect, it } from 'vitest'
import { detectCommunities, type GraphTopology, topologyOf } from './graphCommunities'
import { CommunityTracker } from './graphCommunityTracker'
import type { GraphEdgeModel, GraphNodeModel } from './graphModel'
import { makeEntry } from '../../../test-utils/noteListTestUtils'

function note(id: string, title = `Note ${id}`): GraphNodeModel {
  return { id, entry: makeEntry({ path: id, filename: `${id}.md`, title }), typeKey: '', degree: 0, size: 5 }
}

function link(source: string, target: string): GraphEdgeModel {
  return { id: `${source}\n${target}`, source, target, kind: 'wikilink', labels: [], direction: 'forward' }
}

/** Two groups of five notes joined by one link, with the notes listed in the order given. */
function twoGroups(order: 'forward' | 'reverse' = 'forward') {
  const ids = ['a', 'b'].flatMap((prefix) => [0, 1, 2, 3, 4].map((index) => `${prefix}${index}`))
  const edges = ['a', 'b'].flatMap((prefix) => [0, 1, 2, 3, 4].flatMap((left) => [0, 1, 2, 3, 4].filter((right) => right > left).map((right) => link(`${prefix}${left}`, `${prefix}${right}`))))
  return { nodes: (order === 'forward' ? ids : [...ids].reverse()).map((id) => note(id)), edges: [...edges, link('a1', 'b1')] }
}

describe('CommunityTracker', () => {
  it('detects the first time, and reuses the result while the notes and links stay the same', () => {
    const tracker = new CommunityTracker()
    const first = tracker.track(topologyOf(twoGroups()))
    expect(first.detected).toBe(true)
    expect(first.communities.groups).toHaveLength(2)
    const again = tracker.track(topologyOf({ ...twoGroups('reverse'), nodes: twoGroups('reverse').nodes.map((entry) => ({ ...entry, entry: { ...entry.entry, title: 'Renamed' } })) }))
    expect(again).toEqual({ communities: first.communities, detected: false })
  })

  it('detects again, matching the last result, when a note or a link changes', () => {
    const tracker = new CommunityTracker()
    const { communities: before } = tracker.track(topologyOf(twoGroups()))
    const grown = twoGroups()
    grown.nodes.push(note('a5'))
    for (const other of ['a0', 'a1', 'a2', 'a3', 'a4']) grown.edges.push(link('a5', other))
    const after = tracker.track(topologyOf(grown))
    expect(after.detected).toBe(true)
    expect(after.communities.groups.map((group) => group.slot).sort()).toEqual(before.groups.map((group) => group.slot).sort())
  })

  it('gives the groups detectCommunities gives, from a layout-shaped topology in any note order', () => {
    const visible = twoGroups()
    const topology: GraphTopology = topologyOf(twoGroups('reverse'))
    const { communities } = new CommunityTracker().track(topology)
    expect(communities.groups).toEqual(detectCommunities(visible).groups)
    expect(communities.groupOf).toEqual(detectCommunities(visible).groupOf)
  })

  it('returns a result that survives the structured clone a worker message goes through', () => {
    const { communities } = new CommunityTracker().track(topologyOf(twoGroups()))
    expect(structuredClone(communities)).toEqual(communities)
  })
})
