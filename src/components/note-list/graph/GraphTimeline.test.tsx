import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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

function setup(entries = vault(JOURNAL), selectedNotePath: string | null = null) {
  const data = buildGraphData(entries, entries)
  const graph: GraphLayoutBindings = {
    settings: DEFAULT_GRAPH_SETTINGS,
    data,
    panelOpen: false,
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
})
