import { expect, it } from 'vitest'
import type { ViewFile } from '../types'
import { effectiveSavedViewMode, presentationFromViewDefinition } from './presentationConfig'

const desktop = { guardedSavedViewKanban: true, narrow: false }
function view(presentation?: unknown): ViewFile {
  return { filename: 'work.yml', definition: {
    name: 'Work', icon: null, color: null, filters: { all: [] },
    sort: 'title:asc', listPropertiesDisplay: ['Owner'], presentation,
  } }
}

it.each([
  undefined, 'future', { type: 'grid' }, { type: 'kanban', kanban: [] },
  { type: 'kanban', kanban: { property: 7 } },
  { type: 'kanban', kanban: { columnOrder: ['new', false] } },
])('opens unknown or malformed data as List without changing the View', (raw) => {
  const saved = view(raw)
  const before = JSON.stringify(saved)
  expect(effectiveSavedViewMode(saved, desktop)).toBe('list')
  expect(JSON.stringify(saved)).toBe(before)
})

it('keeps list settings in both presentations and defaults the grouping key to status', () => {
  expect(presentationFromViewDefinition(view({ type: 'kanban' }).definition)).toEqual({
    type: 'kanban', sort: 'title:asc', properties: ['Owner'], kanban: { property: 'status', columnOrder: [] },
  })
  const kanban = { property: 'Stage', columnOrder: ['not started', null] }
  for (const type of ['kanban', 'list']) {
    expect(presentationFromViewDefinition(view({ type, kanban, sort: 'created:asc', properties: ['Team'] }).definition))
      .toEqual({ type, sort: 'created:asc', properties: ['Team'], kanban })
  }
})

it('passively falls back for compact panels and unconfirmed runtimes', () => {
  const saved = view({ type: 'kanban' })
  expect(effectiveSavedViewMode(saved, { ...desktop, narrow: true })).toBe('list')
  expect(effectiveSavedViewMode(saved, { ...desktop, guardedSavedViewKanban: false })).toBe('list')
  expect(effectiveSavedViewMode(null, desktop)).toBe('list')
  expect(effectiveSavedViewMode(saved, desktop)).toBe('kanban')
})
