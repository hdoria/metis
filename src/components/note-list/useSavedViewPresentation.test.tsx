import { act, renderHook, waitFor } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { beforeEach, expect, it, vi } from 'vitest'
import type { CardSnapshot, InspectKanbanCardsRequest } from '../../collections/kanbanTypes'
import { makeEntry } from '../../test-utils/noteListTestUtils'
import { useSavedViewPresentation, type SavedViewPresentationOptions } from './useSavedViewPresentation'

vi.mock('@tauri-apps/api/core', async actual => ({ ...await actual<object>(), invoke: vi.fn() }))

function options(): SavedViewPresentationOptions {
  const note = makeEntry({ path: 'card.md' })
  return { collectionReady: true, view: { filename: 'board.yml', revision: 'v1', definition: {
    name: 'Work', icon: null, color: null, sort: null, filters: { all: [] },
    presentation: { type: 'kanban', kanban: { property: 'status', columnOrder: ['Open'] } },
  } }, vaultPath: '/one', filtered: [note], searched: [note], contentGeneration: 1,
  surface: { guardedSavedViewKanban: true, backend: 'tauri', narrow: false, updatePresentation: vi.fn().mockResolvedValue(undefined) } }
}

function snapshot(request: InspectKanbanCardsRequest): CardSnapshot {
  return { path: request.paths[0], vaultPath: request.vaultPath, sourceKey: request.property, revision: 'note-v1',
    eligible: true, reason: null, displayModeOverride: null, candidateTextKeys: ['Stage'],
    source: { kind: 'text', value: request.property === 'Stage' ? 'Review' : 'Open' } }
}

function inspections() {
  const resolveStage: ((complete?: boolean) => void)[] = []
  vi.mocked(invoke).mockImplementation(async (_command, args) => {
    const request = args as unknown as InspectKanbanCardsRequest
    if (request.property === 'status') return [snapshot(request)]
    return new Promise(resolve => resolveStage.push((complete = true) => resolve(complete ? [snapshot(request)] : [])))
  })
  return resolveStage
}

beforeEach(() => { vi.resetAllMocks(); localStorage.clear() })

it('holds the observed board until the complete prospective order can be handed to its original View', async () => {
  const responses = inspections()
  const initial = options()
  const { result, rerender } = renderHook(useSavedViewPresentation, { initialProps: initial })
  await waitFor(() => expect(result.current.observed.inspectionComplete).toBe(true))
  let completion!: Promise<void>
  act(() => { completion = result.current.onPropertyChange('Stage') })
  expect(result.current.observed.property).toBe('status')
  expect(result.current.observed.editableOrder).toEqual(['Open', null])
  rerender({ ...initial, contentGeneration: 2, searched: [] })
  await act(async () => responses[0]())
  expect(initial.surface?.updatePresentation).not.toHaveBeenCalled()
  await act(async () => responses[1]())
  await completion
  expect(initial.surface?.updatePresentation).toHaveBeenCalledExactlyOnceWith(initial.view, { property: 'Stage', columnOrder: ['Review', null] })
  expect(result.current.observed.property).toBe('status')
})

it('releases a terminal partial inspection and permits a fresh explicit choice', async () => {
  const responses = inspections()
  const initial = options()
  const { result } = renderHook(useSavedViewPresentation, { initialProps: initial })
  let completion!: Promise<void>
  act(() => { completion = result.current.onPropertyChange('Stage') })
  const rejected = expect(completion).rejects.toThrow('unavailable')
  await act(async () => responses[0](false))
  await rejected
  expect(initial.surface?.updatePresentation).not.toHaveBeenCalled()
  act(() => { completion = result.current.onPropertyChange('Stage') })
  await act(async () => responses[1]())
  await completion
  expect(initial.surface?.updatePresentation).toHaveBeenCalledOnce()
})

it.each([
  ['deselection', (o: SavedViewPresentationOptions) => ({ ...o, view: null })],
  ['configured fallback owner', (o: SavedViewPresentationOptions) => ({ ...o, vaultPath: '/two' })],
  ['native owner', (o: SavedViewPresentationOptions) => ({ ...o, view: { ...o.view!, sourceVaultPath: '/two' } })],
  ['revision', (o: SavedViewPresentationOptions) => ({ ...o, view: { ...o.view!, revision: 'v2' } })],
  ['narrow window', (o: SavedViewPresentationOptions) => ({ ...o, surface: { ...o.surface!, narrow: true } })],
  ['backend', (o: SavedViewPresentationOptions) => ({ ...o, surface: { ...o.surface!, backend: 'remote' as const, guardedSavedViewKanban: false } })],
] as const)('discards the preflight on %s changes, including a return to origin', async (_label, change) => {
  const responses = inspections()
  const initial = options()
  const { result, rerender } = renderHook(useSavedViewPresentation, { initialProps: initial })
  let completion!: Promise<void>
  act(() => { completion = result.current.onPropertyChange('Stage') })
  const rejected = expect(completion).rejects.toThrow('stale')
  rerender(change(initial))
  rerender(initial)
  await act(async () => responses[0]())
  await rejected
  expect(initial.surface?.updatePresentation).not.toHaveBeenCalled()
})

it('rejects full-order handoff when collection loading resumes and keeps the type-only List action available', async () => {
  const responses = inspections()
  const ready = { ...options(), collectionReady: true }
  const { result, rerender } = renderHook(useSavedViewPresentation, { initialProps: ready })
  await waitFor(() => expect(result.current.observed.inspectionComplete).toBe(true))
  let changing!: Promise<void>
  act(() => { changing = result.current.onPropertyChange('Stage') })
  const refused = expect(changing).rejects.toThrow()
  rerender({ ...ready, collectionReady: false })
  await act(async () => responses[0]())
  await refused
  await expect(result.current.onReorder([null, 'Open'])).rejects.toThrow()
  expect(ready.surface?.updatePresentation).not.toHaveBeenCalled()
  await result.current.onModeChange('list')
  expect(ready.surface?.updatePresentation).toHaveBeenCalledExactlyOnceWith(ready.view, { type: 'list' })
  rerender(ready)
  act(() => { changing = result.current.onPropertyChange('Stage') })
  await act(async () => responses[1]())
  await changing
  expect(ready.surface?.updatePresentation).toHaveBeenLastCalledWith(ready.view, { property: 'Stage', columnOrder: ['Review', null] })
})
