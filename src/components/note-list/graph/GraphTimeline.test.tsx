import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_GRAPH_SETTINGS } from '../../../collections/graphSettings'
import type { GraphLayoutBindings } from '../../../collections/layoutRegistry'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import GraphTimeline from './GraphTimeline'
import { buildGraphData } from './graphModel'

const TOPIC_NAMES = ['alpha', 'beta', 'gamma', 'delta', 'omega']

/** Five notes that link to each other (one Map group), plus the dated notes given. */
function vault(dated: Array<{ file: string; title: string; links: string[] }>) {
  const topics = TOPIC_NAMES.map((name) =>
    makeEntry({ path: `/vault/${name}.md`, filename: `${name}.md`, title: name, outgoingLinks: TOPIC_NAMES.filter((other) => other !== name) }),
  )
  const notes = dated.map(({ file, title, links }) => makeEntry({ path: `/vault/${file}.md`, filename: `${file}.md`, title, outgoingLinks: links }))
  return [...topics, ...notes]
}

const JOURNAL = [
  { file: '2026-09-16', title: 'Daily one', links: ['alpha'] },
  { file: '2026-10-02-kickoff', title: 'Kickoff session', links: ['beta'] },
  { file: '2026-W44', title: 'Week 44', links: [] },
]

function setup(entries = vault(JOURNAL), selectedNotePath: string | null = null, panelOpen = false) {
  const data = buildGraphData(entries, entries)
  const graph: GraphLayoutBindings = {
    settings: DEFAULT_GRAPH_SETTINGS,
    data,
    panelOpen,
    onSettingsChange: vi.fn(),
    onSettingsPreview: vi.fn(),
    onBackgroundClick: vi.fn(),
    onUseList: vi.fn(),
  }
  const onOpen = vi.fn()
  render(<GraphTimeline data={data} settings={DEFAULT_GRAPH_SETTINGS} graph={graph} selectedNotePath={selectedNotePath} locale="en" onOpen={onOpen} />)
  return { graph, onOpen, entries }
}

const dots = () => document.querySelectorAll('[data-note-path]')

describe('GraphTimeline', () => {
  it('draws the dated notes, none of the others, in a lane per topic with a last lane for notes with no topic', () => {
    setup()
    expect(screen.getByTestId('graph-timeline')).toHaveAttribute('data-dot-count', '3')
    expect([...dots()].map((dot) => dot.getAttribute('data-note-path')).sort()).toEqual(['/vault/2026-09-16.md', '/vault/2026-10-02-kickoff.md', '/vault/2026-W44.md'])
    expect([...dots()].map((dot) => dot.getAttribute('data-kind')).sort()).toEqual(['day', 'titled', 'week'])
    expect(screen.getAllByTestId('graph-timeline-lane').map((lane) => lane.textContent)).toEqual(['alpha2', 'No topic1'])
  })

  it('opens a clicked note like a graph node, and closes the panel on a click anywhere else', () => {
    const { graph, onOpen, entries } = setup()
    const dot = document.querySelector('[data-note-path="/vault/2026-10-02-kickoff.md"]') as SVGElement
    fireEvent.click(dot)
    expect(onOpen).toHaveBeenCalledWith(entries.find((entry) => entry.title === 'Kickoff session'), expect.anything())
    expect(graph.onBackgroundClick).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('graph-timeline-lanes'))
    expect(graph.onBackgroundClick).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('region'), { key: 'Escape' })
    expect(graph.onBackgroundClick).toHaveBeenCalledTimes(2)
  })

  it('shows the title, date and lane of the hovered note, and hides them when the pointer leaves', () => {
    setup()
    fireEvent.pointerOver(document.querySelector('[data-note-path="/vault/2026-09-16.md"]') as SVGElement)
    expect(screen.getByTestId('graph-timeline-tooltip')).toHaveTextContent('Daily one')
    expect(screen.getByTestId('graph-timeline-tooltip')).toHaveTextContent('Sep 16, 2026 · alpha')
    fireEvent.pointerLeave(screen.getByTestId('graph-timeline-lanes'))
    expect(screen.queryByTestId('graph-timeline-tooltip')).not.toBeInTheDocument()
  })

  it('words a week by its Monday and marks the open note', () => {
    setup(vault(JOURNAL), '/vault/2026-W44.md')
    fireEvent.pointerOver(document.querySelector('[data-note-path="/vault/2026-W44.md"]') as SVGElement)
    expect(screen.getByTestId('graph-timeline-tooltip')).toHaveTextContent('Week of Oct 26, 2026 · No topic')
    expect(document.querySelectorAll('[data-selected="true"]')).toHaveLength(1)
  })

  it('is a focusable region, so the arrow keys scroll it', () => {
    setup()
    expect(screen.getByRole('region', { name: 'Timeline of 3 dated notes' })).toHaveAttribute('tabindex', '0')
  })

  it('explains an empty timeline instead of drawing nothing', () => {
    setup(vault([]))
    expect(screen.getByTestId('graph-timeline-empty')).toHaveTextContent('No dated notes here')
    expect(screen.queryByTestId('graph-timeline')).not.toBeInTheDocument()
  })

  it('leaves out the dated notes that a filter hides', () => {
    const entries = vault(JOURNAL)
    const data = buildGraphData(entries, entries)
    const graph = { settings: DEFAULT_GRAPH_SETTINGS, data } as GraphLayoutBindings
    render(<GraphTimeline data={data} settings={{ ...DEFAULT_GRAPH_SETTINGS, search: 'kickoff' }} graph={graph} selectedNotePath={null} locale="en" onOpen={vi.fn()} />)
    expect([...dots()].map((dot) => dot.getAttribute('data-note-path'))).toEqual(['/vault/2026-10-02-kickoff.md'])
  })

  describe('with an old stray note', () => {
    const JULY = Array.from({ length: 31 }, (_, index) => ({ file: `2026-07-${String(index + 1).padStart(2, '0')}`, title: `Day ${index + 1}`, links: ['alpha'] }))
    const withOutlier = () => vault([{ file: '2026-03-10', title: 'Stray', links: ['alpha'] }, ...JULY])

    it('starts the axis after the gap, says how many notes are left out, and brings them back on a click', () => {
      setup(withOutlier())
      expect(screen.getByTestId('graph-timeline')).toHaveAttribute('data-dot-count', '31')
      expect(document.querySelector('[data-note-path="/vault/2026-03-10.md"]')).toBeNull()
      expect(screen.getByTestId('graph-timeline-earlier')).toHaveTextContent('← 1 earlier note')

      fireEvent.click(screen.getByTestId('graph-timeline-earlier'))
      expect(screen.getByTestId('graph-timeline')).toHaveAttribute('data-dot-count', '32')
      expect(document.querySelector('[data-note-path="/vault/2026-03-10.md"]')).not.toBeNull()
      expect(screen.queryByTestId('graph-timeline-earlier')).not.toBeInTheDocument()
    })

    it('shows no marker for a continuous history', () => {
      setup()
      expect(screen.queryByTestId('graph-timeline-earlier')).not.toBeInTheDocument()
    })
  })

  describe('revealing the open note', () => {
    afterEach(() => vi.restoreAllMocks())

    function coverRightSide(visibleWidth: number) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: visibleWidth, right: visibleWidth, top: 0, bottom: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) })
      const scrollTo = vi.fn()
      Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo
      return scrollTo
    }

    it('scrolls a dot under the panel into the uncovered part, smoothly', () => {
      const scrollTo = coverRightSide(500)
      setup(vault(JOURNAL), '/vault/2026-W44.md', true)
      expect(scrollTo).toHaveBeenCalledWith({ left: 446, behavior: 'smooth' })
    })

    it('jumps instead when the system asks for reduced motion', () => {
      const scrollTo = coverRightSide(500)
      vi.stubGlobal('matchMedia', () => ({ matches: true }))
      setup(vault(JOURNAL), '/vault/2026-W44.md', true)
      vi.unstubAllGlobals()
      expect(scrollTo).toHaveBeenCalledWith({ left: 446, behavior: 'auto' })
    })

    it('leaves room after a chart that fits, so there is something to scroll into', () => {
      coverRightSide(500)
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
      setup(vault(JOURNAL), '/vault/2026-W44.md', true)
      expect(screen.getByRole('region').style.getPropertyValue('--graph-timeline-inset')).toBe('448px')
    })

    it('leaves the scroll alone while no panel is open', () => {
      const scrollTo = coverRightSide(500)
      setup(vault(JOURNAL), '/vault/2026-W44.md', false)
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })
})
