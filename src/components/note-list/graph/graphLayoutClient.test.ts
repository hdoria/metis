import Graph from 'graphology'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GraphCommunities } from './graphCommunities'
import { applyPositions, createLayoutController, snapshotGraph } from './graphLayoutClient'

const forces = { centerForce: 0.5, repelForce: 10, linkForce: 1, linkDistance: 80 }

function triangle(): Graph {
  const graph = new Graph({ type: 'undirected' })
  graph.addNode('a', { x: 0, y: 0 })
  graph.addNode('b', { x: 1, y: 0 })
  graph.addNode('c', { x: 0, y: 1 })
  graph.addEdge('a', 'b')
  graph.addEdge('b', 'c')
  return graph
}

/** Two five-note groups, joined by one link. */
function twoCliques(): Graph {
  const graph = new Graph({ type: 'undirected' })
  const ids = ['a', 'b'].flatMap((prefix) => [0, 1, 2, 3, 4].map((index) => `${prefix}${index}`))
  ids.forEach((id, position) => graph.addNode(id, { label: `Note ${id}`, x: position, y: 0 }))
  for (const prefix of ['a', 'b']) {
    for (let left = 0; left < 5; left += 1) for (let right = left + 1; right < 5; right += 1) graph.addEdge(`${prefix}${left}`, `${prefix}${right}`)
  }
  graph.addEdge('a1', 'b1')
  return graph
}

describe('graph layout client', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('snapshots ids, positions and edges by index', () => {
    expect(snapshotGraph(triangle())).toEqual({ ids: ['a', 'b', 'c'], positions: [0, 0, 1, 0, 0, 1], edges: [0, 1, 1, 2] })
  })

  it('applies positions, skipping the held node and notes that left', () => {
    const graph = triangle()
    applyPositions(graph, { ids: ['a', 'b', 'gone'], positions: [10, 20, 30, 40, 50, 60], resting: false }, 'b')
    expect(graph.getNodeAttributes('a')).toMatchObject({ x: 10, y: 20 })
    expect(graph.getNodeAttributes('b')).toMatchObject({ x: 1, y: 0 })
  })

  it('runs the live layout without a worker and reports the frame it comes to rest', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const graph = triangle()
    const onFrame = vi.fn()
    const controller = createLayoutController(graph, forces, onFrame)
    controller.load(1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(onFrame).toHaveBeenLastCalledWith(true)
    expect(Math.hypot(graph.getNodeAttribute('a', 'x') - graph.getNodeAttribute('b', 'x'), graph.getNodeAttribute('a', 'y') - graph.getNodeAttribute('b', 'y'))).toBeGreaterThan(30)
    graph.mergeNodeAttributes('a', { x: 500, y: 500 })
    controller.hold('a', 500, 500)
    await vi.advanceTimersByTimeAsync(500)
    expect(graph.getNodeAttributes('a')).toMatchObject({ x: 500, y: 500 })
    expect(onFrame).toHaveBeenLastCalledWith(false)
    controller.release('a')
    controller.setForces({ ...forces, linkDistance: 150 })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(onFrame).toHaveBeenLastCalledWith(true)
    controller.dispose()
  })

  it('detects the groups where the layout runs, reports each detection once, and pulls the groups apart', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const graph = twoCliques()
    const onCommunities = vi.fn()
    const controller = createLayoutController(graph, forces, undefined, onCommunities)
    controller.load(1, { map: true })
    expect(onCommunities).toHaveBeenCalledTimes(1)
    const [communities] = onCommunities.mock.calls[0] as [GraphCommunities]
    expect(communities.groups.map((group) => group.title).sort()).toEqual(['Note a1', 'Note b1'])
    await vi.advanceTimersByTimeAsync(10_000)
    const centre = (prefix: string) => [0, 1, 2, 3, 4].reduce((total, index) => total + Number(graph.getNodeAttribute(`${prefix}${index}`, 'x')), 0) / 5
    expect(Math.abs(centre('a') - centre('b'))).toBeGreaterThan(150)
    controller.load(0.3, { map: true })
    controller.load(1)
    controller.load(1, { map: true })
    expect(onCommunities).toHaveBeenCalledTimes(1)
    graph.addNode('lonely', { label: 'Lonely', x: 0, y: 0 })
    controller.load(0.3, { map: true })
    expect(onCommunities).toHaveBeenCalledTimes(2)
    controller.dispose()
  })
})
