import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import { detectCommunities, NO_GROUP } from './graphCommunities'
import type { GraphEdgeModel, GraphNodeModel, VisibleGraph } from './graphModel'
import { buildTimeline } from './graphTimelineModel'

function node(id: string, filename = `${id}.md`): GraphNodeModel {
  return { id, entry: makeEntry({ path: id, filename, title: `Note ${id}` }), typeKey: '', degree: 0, size: 5 }
}

function edge(source: string, target: string): GraphEdgeModel {
  const [from, to] = source < target ? [source, target] : [target, source]
  return { id: `${from}\n${to}`, source: from, target: to, kind: 'wikilink', labels: [], direction: 'forward' }
}

function clique(prefix: string, size: number) {
  const ids = Array.from({ length: size }, (_, index) => `${prefix}${index}`)
  return { ids, edges: ids.flatMap((left, index) => ids.slice(index + 1).map((right) => edge(left, right))) }
}

/** Two topic groups: `a` (8 notes) and `b` (6 notes), a bridge between them. */
const A = clique('a', 8)
const B = clique('b', 6)
const TOPICS: VisibleGraph = { nodes: [...A.ids, ...B.ids].map((id) => node(id)), edges: [...A.edges, ...B.edges, edge('a0', 'b0')] }

interface DatedNote {
  file: string
  links: string[]
}

function timelineOf(dated: DatedNote[], groupNames: Parameters<typeof buildTimeline>[0]['groupNames'] = []) {
  const all: VisibleGraph = {
    nodes: [...TOPICS.nodes, ...dated.map(({ file }) => node(file, `${file}.md`))],
    edges: [...TOPICS.edges, ...dated.flatMap(({ file, links }) => links.map((link) => edge(file, link)))],
  }
  return buildTimeline({ all, communities: detectCommunities(TOPICS), groupNames })
}

const laneTitleOf = (model: ReturnType<typeof timelineOf>, file: string) => model.lanes[model.dots.find((dot) => dot.id === file)?.lane ?? -1]?.title

describe('buildTimeline', () => {
  it('puts each dated note in the lane of the group it links to most', () => {
    const model = timelineOf([
      { file: '2026-09-01', links: ['a0', 'a1', 'b0'] },
      { file: '2026-09-02', links: ['b0', 'b1'] },
    ])
    expect(laneTitleOf(model, '2026-09-01')).toBe('Note a0')
    expect(laneTitleOf(model, '2026-09-02')).toBe('Note b0')
  })

  it('gives a tie to the bigger group', () => {
    const model = timelineOf([{ file: '2026-09-03', links: ['a0', 'b0'] }])
    expect(model.lanes).toHaveLength(1)
    expect(model.lanes[0]?.title).toBe('Note a0')
  })

  it('collects notes with no link into a group in a last lane with no group, however many there are', () => {
    const model = timelineOf([
      { file: '2026-09-01', links: [] },
      { file: '2026-09-02', links: ['2026-09-01'] },
      { file: '2026-09-03', links: [] },
      { file: '2026-09-04', links: ['b1'] },
    ])
    expect(model.lanes.map((lane) => lane.group)).toEqual([expect.any(Number), NO_GROUP])
    expect(model.lanes.at(-1)?.count).toBe(3)
  })

  it('orders lanes by how many dated notes they hold and leaves out empty ones', () => {
    const model = timelineOf([
      { file: '2026-09-01', links: ['a0'] },
      { file: '2026-09-02', links: ['b0', 'b1'] },
      { file: '2026-09-03', links: ['b2'] },
    ])
    expect(model.lanes.map((lane) => [lane.title, lane.count])).toEqual([['Note b0', 2], ['Note a0', 1]])
    expect(timelineOf([{ file: '2026-09-01', links: ['a0'] }]).lanes).toHaveLength(1)
  })

  it('titles a lane with the name saved for its group and keeps the Map color slot', () => {
    const named = timelineOf([{ file: '2026-09-01', links: ['a0'] }], [{ name: 'Work', members: A.ids }])
    expect(named.lanes[0]?.title).toBe('Work')
    expect(named.lanes[0]?.slot).toBe(detectCommunities(TOPICS).groups[0]?.slot)
  })

  it('reads each date and spans the first to the last dated note', () => {
    const model = timelineOf([
      { file: '2026-W46', links: ['a0'] },
      { file: '2026-08-11-grok-bot', links: ['a0'] },
      { file: '2026-09', links: ['a0'] },
    ])
    const byId = Object.fromEntries(model.dots.map((dot) => [dot.id, [new Date(dot.time).toISOString().slice(0, 10), dot.kind]]))
    expect(byId).toEqual({ '2026-W46': ['2026-11-09', 'week'], '2026-08-11-grok-bot': ['2026-08-11', 'titled'], '2026-09': ['2026-09-01', 'month'] })
    expect([model.start, model.end]).toEqual([Date.parse('2026-08-11T00:00:00Z'), Date.parse('2026-11-09T00:00:00Z')])
  })

  it('ignores notes that are not dated and links between dated notes', () => {
    const model = timelineOf([{ file: '2026-09-01', links: ['2026-09-02'] }, { file: '2026-09-02', links: [] }])
    expect(model.dots.map((dot) => dot.id).sort()).toEqual(['2026-09-01', '2026-09-02'])
    expect(timelineOf([])).toEqual({ lanes: [], dots: [], start: 0, end: 0, trim: null })
  })
})
