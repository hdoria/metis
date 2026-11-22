import Graph from 'graphology'
import { afterEach, describe, expect, it } from 'vitest'
import type { GraphCommunities } from './graphCommunities'
import { GroupShapes } from './graphMapShapes'

const IDS = ['a', 'b', 'c', 'd']

function build() {
  const graph = new Graph({ type: 'undirected', multi: false })
  IDS.forEach((id, index) => graph.addNode(id, { x: index * 10, y: (index % 2) * 10, fade: 1 }))
  const communities: GraphCommunities = {
    groupOf: new Map(IDS.map((id) => [id, 0])),
    groups: [{ index: 0, slot: 0, nodeIds: IDS, hubId: 'a', title: 'A', size: IDS.length }],
    bundles: [],
    anchors: new Map([[0, { x: 0, y: 0 }]]),
  }
  return { graph, shapes: new GroupShapes(graph, communities) }
}

describe('GroupShapes', () => {
  let shapes: GroupShapes | null = null
  afterEach(() => shapes?.dispose())

  it('outlines a group in graph coordinates, around its centre, with the hub where it is', () => {
    const built = build()
    shapes = built.shapes
    const [shape] = shapes.get()
    expect(shape?.center).toEqual([15, 5])
    expect(shape?.hub).toEqual([0, 0])
    expect(shape?.hull.length).toBeGreaterThanOrEqual(3)
    expect(Math.min(...(shape?.hull.map(([x]) => x) ?? []))).toBeLessThan(0)
  })

  it('reuses the shapes until notes move, are added or are dropped', () => {
    const built = build()
    shapes = built.shapes
    const first = shapes.get()
    expect(shapes.get()).toBe(first)

    built.graph.updateEachNodeAttributes((_node, attributes) => ({ ...attributes, fade: 0.1 }), { attributes: ['fade'] })
    built.graph.mergeNodeAttributes('b', { fade: 0.5, label: 'B', x: 10, y: 10 })
    expect(shapes.get()).toBe(first)

    built.graph.updateEachNodeAttributes((_node, attributes) => ({ ...attributes, x: Number(attributes.x) + 5 }), { attributes: ['x', 'y'] })
    const moved = shapes.get()
    expect(moved).not.toBe(first)
    expect(moved[0]?.center).toEqual([20, 5])

    built.graph.setNodeAttribute('d', 'x', 100)
    expect(shapes.get()).not.toBe(moved)

    const again = shapes.get()
    built.graph.addNode('e', { x: 1, y: 1 })
    expect(shapes.get()).not.toBe(again)
    const last = shapes.get()
    built.graph.dropNode('e')
    expect(shapes.get()).not.toBe(last)
  })

  it('rebuilds on request, for a drag that sigma wrote without a graph event', () => {
    const built = build()
    shapes = built.shapes
    const first = shapes.get()
    shapes.invalidateShapes()
    expect(shapes.get()).not.toBe(first)
  })

  it('skips a group whose notes are all gone', () => {
    const built = build()
    shapes = built.shapes
    for (const id of IDS) built.graph.dropNode(id)
    expect(shapes.get()).toEqual([])
  })
})
