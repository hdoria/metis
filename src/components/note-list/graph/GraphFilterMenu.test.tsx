import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_GRAPH_SETTINGS } from '../../../collections/graphSettings'
import { GraphFilterMenu } from './GraphFilterMenu'
import { openMenu } from './graphCollectionFixtures'

function renderMenu(mode: 'map' | 'links' | 'timeline') {
  render(
    <GraphFilterMenu settings={{ ...DEFAULT_GRAPH_SETTINGS, mode }} relationshipKeys={[]} typeKeys={[]} typeEntryMap={{}} datedCount={4} locale="en" onChange={vi.fn()} />,
  )
  openMenu('graph-filter-menu-button')
}

describe('GraphFilterMenu', () => {
  it('offers the dated-notes row in the Map', async () => {
    renderMenu('map')
    expect(await screen.findByTestId('graph-filter-orphans')).toBeInTheDocument()
    expect(screen.getByTestId('graph-filter-dated-notes')).toBeInTheDocument()
  })

  it('leaves the dated-notes row out of Timeline, which always shows them', async () => {
    renderMenu('timeline')
    expect(await screen.findByTestId('graph-filter-orphans')).toBeInTheDocument()
    expect(screen.queryByTestId('graph-filter-dated-notes')).not.toBeInTheDocument()
  })
})
