import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_GRAPH_SETTINGS } from '../../../collections/graphSettings'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import GraphCanvas from './GraphCanvas'
import { lastRenderer, layout, resetGraphCanvasDoubles } from './graphCanvasDoubles'
import { pressStage, renderCanvas } from './graphCanvasTestSupport'
import { detectCommunities } from './graphCommunities'
import type { GraphEdgeModel, GraphNodeModel, VisibleGraph } from './graphModel'
import { withAlpha } from './graphPalette'

vi.mock('../../../lib/telemetry', async () => (await import('./graphCanvasDoubles')).telemetryModule)
vi.mock('./graphLayoutClient', async () => (await import('./graphCanvasDoubles')).layoutClientModule)
vi.mock('./graphCamera', async () => (await import('./graphCanvasDoubles')).cameraModule)
vi.mock('./graphRenderer', async () => (await import('./graphCanvasDoubles')).rendererModule)
vi.mock('./graphCommunities', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./graphCommunities')>()
  return { ...actual, detectCommunities: vi.fn(actual.detectCommunities) }
})

const labelThresholds = vi.hoisted(() => [] as number[])
vi.mock('./GraphLabels', () => ({
  GraphLabels: ({ textFadeThreshold }: { textFadeThreshold: number }) => {
    labelThresholds.push(textFadeThreshold)
    return null
  },
}))

function note(id: string, title: string): GraphNodeModel {
  return { id, entry: makeEntry({ path: id, filename: `${id}.md`, title, isA: 'Project' }), typeKey: 'Project', degree: 0, size: 5 }
}

function link(source: string, target: string): GraphEdgeModel {
  return { id: `${source}\n${target}`, source, target, kind: 'wikilink', labels: [], direction: 'forward' }
}

/** Two groups of six notes each, joined by a link between a1 and b1, which makes them the best-connected: Alpha and Beta. */
function twoGroups(crossLinks = 1): VisibleGraph {
  const alpha = Array.from({ length: 6 }, (_, index) => `a${index}`)
  const beta = Array.from({ length: 6 }, (_, index) => `b${index}`)
  const clique = (ids: string[]) => ids.flatMap((left, index) => ids.slice(index + 1).map((right) => link(left, right)))
  return {
    nodes: [...alpha, ...beta].map((id) => note(id, id === 'a1' ? 'Alpha' : id === 'b1' ? 'Beta' : `Note ${id}`)),
    edges: [...clique(alpha), ...clique(beta), ...Array.from({ length: crossLinks }, (_, index) => link(`a${index + 1}`, `b${index + 1}`))],
  }
}

const mapSettings = { ...DEFAULT_GRAPH_SETTINGS, mode: 'map' as const }

/** JSDOM resolves no CSS variables, so each `var(--x)` the palette probes gets a color of its own. */
function distinctColorsPerVariable() {
  const seen: string[] = []
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const requested = (element as HTMLElement).style.color
    if (!seen.includes(requested)) seen.push(requested)
    return { color: `rgb(${seen.indexOf(requested) * 20}, 100, 50)` } as CSSStyleDeclaration
  })
}

const drawing = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  quadraticCurveTo: vi.fn(),
  setLineDash: vi.fn(),
  fill: vi.fn(),
  stroke: vi.fn(),
}

describe('GraphCanvas map mode', () => {
  beforeEach(() => {
    resetGraphCanvasDoubles()
    vi.mocked(detectCommunities).mockClear()
    labelThresholds.length = 0
    for (const method of Object.values(drawing)) if (vi.isMockFunction(method)) method.mockClear()
    distinctColorsPerVariable()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(drawing as unknown as CanvasRenderingContext2D)
  })
  afterEach(() => vi.restoreAllMocks())

  it('keeps links mode exactly as it was: no groups, no overlay, no communities for the layout', () => {
    renderCanvas({ visible: twoGroups() })
    expect(layout.load).toHaveBeenCalledWith(1)
    expect(screen.queryByTestId('graph-map-hulls')).not.toBeInTheDocument()
  })

  it('lays the layout out by group, colors notes by group and hides the links between groups', () => {
    renderCanvas({ visible: twoGroups(), settings: mapSettings })
    const { graph } = lastRenderer()
    const [alpha, communities] = layout.load.mock.calls.at(-1) as [number, { groups: unknown[] }]
    expect(alpha).toBe(1)
    expect(communities.groups).toHaveLength(2)
    expect(graph.getNodeAttribute('a2', 'color')).toBe(graph.getNodeAttribute('a3', 'color'))
    expect(graph.getNodeAttribute('a2', 'color')).not.toBe(graph.getNodeAttribute('b2', 'color'))
    expect(graph.getEdgeAttribute('a1\nb1', 'color')).toBe('rgba(0, 0, 0, 0)')
    expect(graph.getEdgeAttribute('a2\na3', 'color')).toMatch(/, 0\.18\)$/)
  })

  it('ignores the user color groups in map mode', () => {
    renderCanvas({ visible: twoGroups(), settings: { ...mapSettings, colorGroups: [{ id: 'all', query: 'type:Project', color: 'red' }] } })
    const { graph } = lastRenderer()
    expect(graph.getNodeAttribute('a2', 'color')).not.toBe(graph.getNodeAttribute('b2', 'color'))
  })

  it('draws a title with the note count for every group, named after its best-connected note', () => {
    renderCanvas({ visible: twoGroups(), settings: mapSettings })
    const titles = screen.getAllByTestId('graph-map-title')
    expect(titles).toHaveLength(2)
    expect(titles.map((title) => title.textContent).sort()).toEqual(['Alpha6 notes', 'Beta6 notes'])
    expect(screen.getByTestId('graph-map-hulls')).toBeInTheDocument()
    act(() => lastRenderer().emit('afterRender'))
    expect(screen.getAllByTestId('graph-map-title').every((title) => title.style.transform.includes('translate'))).toBe(true)
  })

  it('outlines each group and draws one curve for a pair of groups with five or more links', () => {
    const { unmount } = renderCanvas({ visible: twoGroups(1), settings: mapSettings })
    act(() => lastRenderer().emit('afterRender'))
    expect(drawing.fill).toHaveBeenCalledTimes(2)
    expect(drawing.quadraticCurveTo).not.toHaveBeenCalled()
    unmount()
    renderCanvas({ visible: twoGroups(5), settings: mapSettings })
    act(() => lastRenderer().emit('afterRender'))
    expect(drawing.quadraticCurveTo).toHaveBeenCalledTimes(1)
  })

  it('reloads the layout with a full run when the mode flips, and back to the plain layout', () => {
    const visible = twoGroups()
    const { rerender, props } = renderCanvas({ visible })
    layout.load.mockClear()
    rerender(<GraphCanvas {...props} settings={mapSettings} />)
    expect(layout.load).toHaveBeenCalledTimes(1)
    expect(layout.load).toHaveBeenLastCalledWith(1, expect.objectContaining({ groups: expect.any(Array) }))
    expect(screen.getAllByTestId('graph-map-title')).toHaveLength(2)

    layout.load.mockClear()
    rerender(<GraphCanvas {...props} settings={DEFAULT_GRAPH_SETTINGS} />)
    expect(layout.load).toHaveBeenCalledTimes(1)
    expect(layout.load).toHaveBeenLastCalledWith(1)
    expect(screen.queryByTestId('graph-map-title')).not.toBeInTheDocument()
    expect(lastRenderer().graph.getEdgeAttribute('a1\nb1', 'color')).not.toBe('rgba(0, 0, 0, 0)')
  })

  it('does not detect again or reload the layout when the same notes and links come back as new objects', () => {
    const { rerender, props } = renderCanvas({ visible: twoGroups(), settings: mapSettings })
    const detected = vi.mocked(detectCommunities)
    expect(detected).toHaveBeenCalledTimes(1)
    layout.load.mockClear()
    rerender(<GraphCanvas {...props} visible={twoGroups()} />)
    rerender(<GraphCanvas {...props} visible={twoGroups()} settings={{ ...mapSettings, linkDistance: 200 }} />)
    expect(detected).toHaveBeenCalledTimes(1)
    expect(layout.load).not.toHaveBeenCalled()
  })

  it('detects again, matching the previous groups, when a note arrives', () => {
    const { rerender, props } = renderCanvas({ visible: twoGroups(), settings: mapSettings })
    const detected = vi.mocked(detectCommunities)
    const [firstGroups] = layout.load.mock.calls.at(-1)?.slice(1) as [{ groups: { slot: number }[] }]
    const grown = twoGroups()
    grown.nodes.push(note('a6', 'Note a6'))
    for (const other of ['a0', 'a1', 'a2', 'a3', 'a4', 'a5']) grown.edges.push(link('a6', other))
    layout.load.mockClear()
    rerender(<GraphCanvas {...props} visible={grown} />)
    expect(detected).toHaveBeenCalledTimes(2)
    expect(detected.mock.calls.at(-1)?.[1]).not.toBeNull()
    const [alpha, communities] = layout.load.mock.calls.at(-1) as [number, { groups: { slot: number; size: number }[] }]
    expect(alpha).toBe(0.3)
    expect(communities.groups.map((group) => group.slot).sort()).toEqual(firstGroups.groups.map((group) => group.slot).sort())
  })

  it('shows the links of a hovered note to other groups while it is hovered, and hides them again', async () => {
    renderCanvas({ visible: twoGroups(2), settings: mapSettings })
    const { graph } = lastRenderer()
    const hidden = 'rgba(0, 0, 0, 0)'
    expect(graph.getEdgeAttribute('a1\nb1', 'color')).toBe(hidden)
    act(() => lastRenderer().emit('enterNode', { node: 'a1' }))
    const revealed = graph.getEdgeAttribute('a1\nb1', 'color') as string
    expect(revealed).not.toBe(hidden)
    expect(revealed).toBe(withAlpha(graph.getNodeAttribute('b1', 'color') as string, 0.5))
    expect(graph.getEdgeAttribute('a2\nb2', 'color')).toBe(hidden)
    act(() => lastRenderer().emit('leaveNode'))
    await waitFor(() => expect(graph.getEdgeAttribute('a1\nb1', 'color')).toBe(hidden))
    expect(graph.getEdgeAttribute('a1\nb1', 'gapColor')).toBe(hidden)
  })

  it('shows the links of the focused note to other groups until the focus ends', async () => {
    const { rerender, props } = renderCanvas({ visible: twoGroups(2), settings: mapSettings, panelOpen: true, selectedNotePath: 'a1' })
    const { graph } = lastRenderer()
    pressStage({ sigmaEvent: 'downNode', node: 'a1', release: { clientX: 10, clientY: 10 } })
    expect(screen.getByTestId('graph-canvas')).toHaveAttribute('data-focused-node', 'a1')
    expect(graph.getEdgeAttribute('a1\nb1', 'color')).not.toBe('rgba(0, 0, 0, 0)')
    expect(graph.getEdgeAttribute('a2\nb2', 'color')).toBe('rgba(0, 0, 0, 0)')
    rerender(<GraphCanvas {...props} visible={twoGroups(2)} />)
    expect(graph.getEdgeAttribute('a1\nb1', 'color')).not.toBe('rgba(0, 0, 0, 0)')
    rerender(<GraphCanvas {...props} visible={twoGroups(2)} panelOpen={false} />)
    await waitFor(() => expect(graph.getEdgeAttribute('a1\nb1', 'color')).toBe('rgba(0, 0, 0, 0)'))
  })

  it('shows note titles from one zoom step closer in map mode without changing the saved setting', () => {
    const { rerender, props } = renderCanvas({ visible: twoGroups() })
    const links = labelThresholds.at(-1) ?? Number.NaN
    expect(links).toBe(DEFAULT_GRAPH_SETTINGS.textFadeThreshold)
    rerender(<GraphCanvas {...props} settings={mapSettings} />)
    expect(labelThresholds.at(-1)).toBe(links + 1)
    expect(mapSettings.textFadeThreshold).toBe(links)
    rerender(<GraphCanvas {...props} settings={DEFAULT_GRAPH_SETTINGS} />)
    expect(labelThresholds.at(-1)).toBe(links)
  })

  it('goes back to the colors and links of All links after Map: user color groups and link colors come back', () => {
    const colorGroups = [{ id: 'projects', query: 'type:Project', color: 'red' }]
    const visible = twoGroups(2)
    const { rerender, props } = renderCanvas({ visible, settings: { ...DEFAULT_GRAPH_SETTINGS, colorGroups } })
    const { graph } = lastRenderer()
    const snapshot = () => ({
      nodes: graph.mapNodes((id, attributes) => [id, attributes.color]),
      edges: graph.mapEdges((id, attributes) => [id, attributes.color, attributes.gapColor]),
    })
    const before = snapshot()
    rerender(<GraphCanvas {...props} settings={{ ...DEFAULT_GRAPH_SETTINGS, colorGroups, mode: 'map' }} />)
    expect(snapshot()).not.toEqual(before)
    rerender(<GraphCanvas {...props} settings={{ ...DEFAULT_GRAPH_SETTINGS, colorGroups }} />)
    expect(snapshot()).toEqual(before)
  })

  it('draws the outlines from the same shapes on camera-only frames, and rebuilds them when notes move', () => {
    renderCanvas({ visible: twoGroups(), settings: mapSettings })
    const renderer = lastRenderer()
    const read = vi.spyOn(renderer.graph, 'getNodeAttributes')
    const scale = { value: 1 }
    renderer.graphToViewport = ({ x, y }) => ({ x: x * scale.value, y: y * scale.value })
    drawing.moveTo.mockClear()
    act(() => renderer.emit('afterRender'))
    const firstCorner = drawing.moveTo.mock.calls.at(0) as number[]
    read.mockClear()
    scale.value = 2
    drawing.moveTo.mockClear()
    act(() => renderer.emit('afterRender'))
    expect(read).not.toHaveBeenCalled()
    expect(drawing.moveTo.mock.calls.at(0)).toEqual([firstCorner[0] * 2, firstCorner[1] * 2])

    renderer.graph.updateEachNodeAttributes((_node, attributes) => ({ ...attributes, x: Number(attributes.x) + 50 }), { attributes: ['x', 'y'] })
    act(() => renderer.emit('afterRender'))
    expect(read).toHaveBeenCalled()
  })

  describe('renaming a group', () => {
    const renameButton = (name: string) => screen.getByLabelText(`Rename group: ${name}`)
    const type = (value: string) => {
      const input = screen.getByTestId('graph-map-title-input') as HTMLInputElement
      fireEvent.change(input, { target: { value } })
      return input
    }

    it('saves the typed name with the best-connected notes of the group on Enter', () => {
      const { props } = renderCanvas({ visible: twoGroups(), settings: mapSettings })
      fireEvent.click(renameButton('Alpha'))
      expect(screen.getByTestId('graph-map-title-input')).toHaveFocus()
      fireEvent.keyDown(type('AI courses'), { key: 'Enter' })
      expect(props.onGroupNamesChange).toHaveBeenCalledTimes(1)
      const [[saved]] = vi.mocked(props.onGroupNamesChange).mock.calls
      expect(saved).toEqual([{ name: 'AI courses', members: expect.arrayContaining(['a1', 'a2']) }])
      expect(saved?.[0]?.members).toHaveLength(6)
      expect(screen.queryByTestId('graph-map-title-input')).not.toBeInTheDocument()
    })

    it('cancels on Escape, and on blur without a change', () => {
      const { props } = renderCanvas({ visible: twoGroups(), settings: mapSettings })
      fireEvent.click(renameButton('Alpha'))
      fireEvent.keyDown(type('Nope'), { key: 'Escape' })
      fireEvent.click(renameButton('Alpha'))
      fireEvent.blur(screen.getByTestId('graph-map-title-input'))
      expect(props.onGroupNamesChange).not.toHaveBeenCalled()
      expect(renameButton('Alpha')).toBeInTheDocument()
    })

    it('saves an empty name as an empty rename, which restores the automatic one', () => {
      const members = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5']
      const { props } = renderCanvas({ visible: twoGroups(), settings: { ...mapSettings, groupNames: [{ name: 'Mine', members }] } })
      fireEvent.click(renameButton('Mine'))
      fireEvent.keyDown(type('  '), { key: 'Enter' })
      expect(props.onGroupNamesChange).toHaveBeenCalledWith([])
    })

    it('keeps the click and the keys to itself: the focus stays, no note opens, no background click', () => {
      const { props } = renderCanvas({ visible: twoGroups(), settings: mapSettings, selectedNotePath: 'a2', panelOpen: true })
      pressStage({ sigmaEvent: 'downNode', node: 'a2', release: { clientX: 10, clientY: 10 } })
      expect(screen.getByTestId('graph-canvas')).toHaveAttribute('data-focused-node', 'a2')
      expect(props.onOpen).toHaveBeenCalledTimes(1)
      fireEvent.pointerDown(renameButton('Alpha'))
      fireEvent.click(renameButton('Alpha'))
      const input = screen.getByTestId('graph-map-title-input')
      fireEvent.pointerDown(input)
      fireEvent.click(input)
      fireEvent.keyDown(input, { key: '-' })
      fireEvent.keyDown(input, { key: 'Escape' })
      expect(props.onBackgroundClick).not.toHaveBeenCalled()
      expect(props.onOpen).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('graph-canvas')).toHaveAttribute('data-focused-node', 'a2')
    })

    it('shows a saved name that matches a group, and renaming reruns neither the detection nor the layout', () => {
      const { rerender, props } = renderCanvas({ visible: twoGroups(), settings: mapSettings })
      const detections = vi.mocked(detectCommunities).mock.calls.length
      const loads = layout.load.mock.calls.length
      const members = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5']
      rerender(<GraphCanvas {...props} visible={twoGroups()} settings={{ ...mapSettings, groupNames: [{ name: 'Beta renamed', members }] }} />)
      expect(screen.getAllByTestId('graph-map-title').map((title) => title.textContent).sort()).toEqual(['Alpha6 notes', 'Beta renamed6 notes'])
      expect(vi.mocked(detectCommunities).mock.calls.length).toBe(detections)
      expect(layout.load.mock.calls.length).toBe(loads)
    })
  })
})
