import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_GRAPH_SETTINGS } from '../../../collections/graphSettings'
import GraphCanvas from './GraphCanvas'
import { lastRenderer, resetGraphCanvasDoubles } from './graphCanvasDoubles'
import { ada, label, launch, loner, placeNodes, renderCanvas } from './graphCanvasTestSupport'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import type { GraphNodeModel, VisibleGraph } from './graphModel'

vi.mock('../../../lib/telemetry', async () => (await import('./graphCanvasDoubles')).telemetryModule)
vi.mock('./graphLayoutClient', async () => (await import('./graphCanvasDoubles')).layoutClientModule)
vi.mock('./graphCamera', async () => (await import('./graphCanvasDoubles')).cameraModule)
vi.mock('./graphRenderer', async () => (await import('./graphCanvasDoubles')).rendererModule)

describe('GraphCanvas labels', () => {
  beforeEach(resetGraphCanvasDoubles)

  it('labels every note with its icon and title, marks the open note, and hides labels when off', () => {
    const { rerender, props } = renderCanvas({ selectedNotePath: ada.path })
    expect(screen.getAllByTestId('graph-label').map((chip) => chip.textContent)).toEqual(['🙂Ada', 'Launch', 'Loner'])
    expect(screen.getAllByTestId('graph-label-icon')).toHaveLength(3)
    expect(label('Ada')).toHaveAttribute('data-selected', 'true')
    const { graph } = lastRenderer()
    expect(graph.getNodeAttribute(ada.path, 'highlighted')).toBe(true)
    vi.mocked(lastRenderer().refresh).mockClear()
    rerender(<GraphCanvas {...props} selectedNotePath={launch.path} />)
    expect(lastRenderer().refresh).toHaveBeenCalledTimes(1)
    expect(graph.getNodeAttribute(ada.path, 'highlighted')).toBe(false)
    expect(graph.getNodeAttribute(launch.path, 'highlighted')).toBe(true)
    rerender(<GraphCanvas {...props} selectedNotePath={launch.path} settings={{ ...DEFAULT_GRAPH_SETTINGS, showLabels: false }} />)
    expect(screen.queryByTestId('graph-labels')).not.toBeInTheDocument()
  })

  it('draws a new ring at once and again on the next animation frame', async () => {
    const { rerender, props } = renderCanvas({ selectedNotePath: ada.path })
    const renderer = lastRenderer()
    vi.mocked(renderer.refresh).mockClear()
    rerender(<GraphCanvas {...props} selectedNotePath={launch.path} />)
    expect(renderer.refresh).toHaveBeenCalledTimes(1)
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    expect(renderer.scheduleRender).toHaveBeenCalled()
  })

  it('places labels under their node after each frame', () => {
    renderCanvas()
    placeNodes({ [launch.path]: { x: 100, y: 50 }, [ada.path]: { x: 300, y: 50 }, [loner.path]: { x: 500, y: 50 } })
    expect(label('Launch')).toHaveProperty('style.transform', 'translate(100px, 61px)')
  })

  it('drops unforced labels when zoomed out past the fade threshold, keeping the open note', () => {
    renderCanvas({ selectedNotePath: ada.path, settings: { ...DEFAULT_GRAPH_SETTINGS, mode: 'map' } })
    lastRenderer().camera.ratio = 40
    placeNodes({ [launch.path]: { x: 100, y: 50 }, [ada.path]: { x: 300, y: 50 }, [loner.path]: { x: 500, y: 50 } })
    expect(label('Launch').style.display).toBe('none')
    expect(label('Ada').style.display).toBe('')
    expect(label('Ada').style.opacity).toBe('1')
  })

  it('hides a lower-ranked label that would cover a higher-ranked one', () => {
    renderCanvas()
    for (const chip of screen.getAllByTestId('graph-label')) chip.dataset.width = '80'
    placeNodes({ [launch.path]: { x: 100, y: 50 }, [ada.path]: { x: 110, y: 52 }, [loner.path]: { x: 600, y: 300 } })
    expect([label('Launch').style.display, label('Ada').style.display].sort()).toEqual(['', 'none'])
  })

  describe('landmarks', () => {
    const count = 30
    const notes: GraphNodeModel[] = Array.from({ length: count }, (_, index) => {
      const entry = makeEntry({ path: `/v/n${index}.md`, title: `Note ${String(index).padStart(2, '0')}` })
      return { id: entry.path, entry, typeKey: '', degree: count - index, size: 5 }
    })
    const spread = Object.fromEntries(notes.map(({ id }, index) => [id, { x: 40 + (index % 10) * 120, y: 40 + Math.floor(index / 10) * 120 }]))
    const visibleNotes: VisibleGraph = { nodes: notes, edges: [] }

    function zoomedOut(mode: 'links' | 'map') {
      renderCanvas({ visible: visibleNotes, settings: { ...DEFAULT_GRAPH_SETTINGS, mode } })
      lastRenderer().camera.ratio = 40
      placeNodes(spread)
    }

    it('keeps the best-connected labels at every zoom in All links, and fades the rest', () => {
      zoomedOut('links')
      expect(label('Note 00').style.display).toBe('')
      expect(label('Note 00').style.opacity).toBe('1')
      expect(label('Note 24').style.display).toBe('')
      expect(label('Note 25').style.display).toBe('none')
      expect(label('Note 29').style.display).toBe('none')
    })

    it('has no landmarks in Map mode', () => {
      zoomedOut('map')
      expect(label('Note 00').style.display).toBe('none')
    })
  })
})
