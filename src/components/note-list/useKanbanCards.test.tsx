import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import type { CardSnapshot, InspectKanbanCardsRequest } from '../../collections/kanbanTypes'
import type { VaultEntry, ViewFile, WorkspaceIdentity } from '../../types'
import { updateOwnerDisplayModeOverride } from '../../hooks/useVaultConfig'
import { buildNoteListProps, makeEntry } from '../../test-utils/noteListTestUtils'
import { useNoteListModel, type NoteListProps } from './useNoteListModel'
import { useKanbanCards, type KanbanCardsOptions } from './useKanbanCards'

vi.mock('@tauri-apps/api/core', async original => ({ ...await original<object>(), invoke: vi.fn() }))
const ownerA = '/disposable/link-a/'
const ownerB = '/disposable/b'
function entry(path: string, root = ownerA): VaultEntry {
  const workspace: WorkspaceIdentity = { path: root, id: root, label: root, alias: root, shortLabel: root,
    color: null, icon: null, mounted: true, available: true, defaultForNewNotes: false }
  return makeEntry({ path, workspace, title: 'Same', filename: 'Same.md' })
}
function view(rootPath = ownerA): ViewFile {
  return { filename: 'same.yml', rootPath, revision: 'v1',
    definition: { name: 'Work', icon: null, color: null, filters: { all: [] }, sort: null,
      presentation: { type: 'list', kanban: { property: 'status', columnOrder: ['Retained'] } } } }
}
function options(filtered = [entry('Same.md'), entry('Same.md', ownerB)]): KanbanCardsOptions {
  return { view: view(), enabled: true, filtered, searched: filtered, vaultPath: '/fallback', contentGeneration: 1 }
}
function snapshots(request: InspectKanbanCardsRequest): CardSnapshot[] {
  return request.paths.map(path => ({ path, vaultPath: request.vaultPath, sourceKey: request.property,
    revision: 'bytes', source: { kind: 'text', value: request.vaultPath + request.property },
    eligible: true, reason: null, candidateTextKeys: ['Stage'], displayModeOverride: null }))
}
function observeRequests(inspect = snapshots) {
  const requests: InspectKanbanCardsRequest[] = []
  vi.mocked(invoke).mockImplementation(async (command, args) => {
    expect(command).toBe('inspect_kanban_cards')
    const request = args as unknown as InspectKanbanCardsRequest
    requests.push(request)
    return inspect(request)
  })
  return requests
}
beforeEach(() => { vi.resetAllMocks(); localStorage.clear() })

it('inspects the selected list View before enabling, roots homonyms, caps batches and excludes non-Markdown', async () => {
  const requests = observeRequests()
  updateOwnerDisplayModeOverride(ownerA, { property: 'Status', mode: 'status' })
  const filtered = [...options().filtered, ...Array.from({ length: 65 }, (_, i) => entry(i + '.md')),
    { ...entry('image.png'), fileKind: 'binary' as const }]
  const { result } = renderHook(() => useKanbanCards(options(filtered)))
  expect(result.current.inspectionSettled).toBe(false)
  expect(result.current.inspectionComplete).toBe(false)
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  expect(result.current.inspectionSettled).toBe(true)
  expect(requests.map(r => r.paths.length).sort((a,b) => a-b)).toEqual([1, 2, 64])
  for (const request of requests) {
    expect(request.displayModeOverrides).toEqual(request.vaultPath === ownerA ? { Status: 'status' } : {})
    expect(request.paths).not.toContain('image.png')
  }
  expect(result.current.property).toBe('status')
  expect(result.current.candidateKeys).toEqual(['status', 'Stage'])
  expect(result.current.editableOrder).toEqual(['Retained', ownerA+'status', ownerB+'status', null])
  const homonyms = result.current.columns.flatMap(column => column.cards).filter(card => card.entry.path === 'Same.md')
  expect(homonyms.map(c => c.snapshot?.vaultPath)).toEqual([ownerA, ownerB])
})

it('regroups search and sort without IPC, and refreshes only on changed membership or confirmed generation', async () => {
  const requests = observeRequests()
  const initial = options([entry('one.md'), entry('two.md')])
  const { result, rerender } = renderHook(useKanbanCards, { initialProps: initial })
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  rerender({ ...initial, filtered: [...initial.filtered].reverse(), searched: [entry('two.md')] })
  expect(result.current.columns.flatMap(c => c.cards.map(card => card.entry.path))).toEqual(['two.md'])
  expect(requests).toHaveLength(1)
  rerender({ ...initial, contentGeneration: 2 })
  await waitFor(() => expect(requests).toHaveLength(2))
  rerender({ ...initial, contentGeneration: 2, filtered: [entry('two.md')], searched: [entry('two.md')] })
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  expect(requests.at(-1)?.paths).toEqual(['two.md'])
})

it('re-inspects changed owner maps, including storage clear, ignoring identical and unrelated notices', async () => {
  const requests = observeRequests(request => snapshots(request).map(card => {
    if (request.displayModeOverrides.status !== 'date') return card
    return { ...card, eligible: false, reason: 'ineligible', source: { kind: 'incompatible' }, displayModeOverride: 'date' }
  }))
  const initial = options()
  const { result } = renderHook(() => useKanbanCards(initial))
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  act(() => { updateOwnerDisplayModeOverride(ownerA, { property: 'status', mode: 'date' }) })
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  expect(result.current.columns.at(-1)?.key).toEqual({ kind: 'incompatible' })
  expect(result.current.columns.at(-1)?.cards[0].snapshot).toMatchObject({ eligible: false, vaultPath: ownerA })
  expect(requests).toHaveLength(3)
  expect(requests[2]).toMatchObject({ vaultPath: ownerA, displayModeOverrides: { status: 'date' } })
  act(() => { updateOwnerDisplayModeOverride(ownerA, { property: 'status', mode: 'date' }) })
  act(() => { updateOwnerDisplayModeOverride('/other', { property: 'Stage', mode: 'text' }) })
  expect(requests).toHaveLength(3)
  act(() => {
    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
  })
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  expect(requests).toHaveLength(4)
  expect(requests[3]).toMatchObject({ vaultPath: ownerA, displayModeOverrides: {} })
})

it('discards late answers after property and homonymous View changes, and stages a fresh property order', async () => {
  const answer: (() => void)[] = []
  vi.mocked(invoke).mockImplementation((_command, args) => new Promise(resolve => {
    answer.push(() => resolve(snapshots(args as unknown as InspectKanbanCardsRequest)))
  }))
  const initial = options([entry('Same.md')])
  const { result, rerender } = renderHook(useKanbanCards, { initialProps: initial })
  rerender({ ...initial, property: 'Stage' })
  rerender({ ...initial, view: view(ownerB), property: 'Stage' })
  expect(answer).toHaveLength(3)
  await act(async () => { answer[1](); answer[0]() })
  expect(result.current.inspectionComplete).toBe(false)
  expect(result.current.inspectionSettled).toBe(false)
  expect(result.current.columns.flatMap(c => c.cards)[0].snapshot).toBeNull()
  await act(async () => answer[2]())
  expect(result.current.inspectionComplete).toBe(true)
  expect(result.current.editableOrder).toEqual([ownerA+'Stage', null])
  expect(initial.view?.definition.presentation).toMatchObject({ type: 'list', kanban: { property: 'status' } })
})

it('keeps uninspected cards reachable on IPC or owner policy failure and blocks a partial order save', async () => {
  const initial = options()
  localStorage.setItem('metis:vault-config:' + ownerB, 'bad policy')
  vi.mocked(invoke).mockRejectedValue(new Error('unavailable'))
  const { result } = renderHook(() => useKanbanCards(initial))
  await act(async () => {})
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(result.current.inspectionComplete).toBe(false)
  expect(result.current.inspectionSettled).toBe(true)
  expect(result.current.columns.at(-1)?.cards.map(c => c.snapshot)).toEqual([null, null])
})

it('requires an enabled, current saved View and accepts empty membership as complete', async () => {
  const initial = options([])
  const { result, rerender } = renderHook(useKanbanCards, { initialProps: { ...initial, enabled: false } })
  expect(result.current.inspectionComplete).toBe(false)
  rerender({ ...options(), view: null })
  expect(result.current.inspectionComplete).toBe(false)
  rerender(initial)
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  expect(result.current.editableOrder).toEqual(['Retained', null])
  expect(invoke).not.toHaveBeenCalled()
})

it('stops dispatching queued batches for a deselected View', async () => {
  const initial = options(Array.from({ length: 65 }, (_, i) => entry(i + '.md')))
  let finish!: () => void
  vi.mocked(invoke).mockImplementation((_cmd, args) => new Promise(resolve => {
    finish = () => resolve(snapshots(args as unknown as InspectKanbanCardsRequest))
  }))
  const { rerender } = renderHook(useKanbanCards, { initialProps: initial })
  rerender({ ...initial, view: null })
  await act(async () => finish())
  expect(invoke).toHaveBeenCalledTimes(1)
})

it('rejects a missing or misdirected snapshot as incomplete even after the batch settles', async () => {
  const initial = options()
  vi.mocked(invoke).mockImplementation(async (_command, args) =>
    snapshots(args as unknown as InspectKanbanCardsRequest).map(card => ({ ...card, vaultPath: '/canonical-not-ui-root' })))
  const { result } = renderHook(useKanbanCards, { initialProps: initial })
  await act(async () => {})
  expect(result.current.inspectionComplete).toBe(false)
  expect(result.current.inspectionSettled).toBe(true)
  expect(result.current.columns.at(-1)?.cards.map(c => c.snapshot)).toEqual([null, null])
})

it('uses the List model for View identity, filter membership, displayed order and search', async () => {
  const selected = view(ownerB)
  selected.definition.filters = { all: [{ field: 'status', op: 'equals', value: 'Open' }] }
  selected.definition.sort = 'title:asc'
  const notes = ['Zulu', 'Alpha', 'Closed'].map(title => ({
    ...entry(title + '.md'), title, status: title === 'Closed' ? 'Done' : 'Open',
  }))
  const { props } = buildNoteListProps({ entries: notes, views: [view(ownerA), selected], selection: {
    kind: 'view', filename: selected.filename, rootPath: ownerB,
  } })
  const requests = observeRequests()
  const { result, rerender } = renderHook(({ list, generation }: { list: NoteListProps; generation: number }) => {
    const model = useNoteListModel(list)
    const board = useKanbanCards({ enabled: true, view: model.selectedView, filtered: model.filtered,
      searched: model.searched, vaultPath: ownerA, contentGeneration: generation })
    return { board, model }
  }, { initialProps: { list: props, generation: 0 } })
  await waitFor(() => expect(result.current.board.inspectionComplete).toBe(true))
  expect(result.current.model.selectedView).toBe(selected)
  expect(result.current.board.columns.flatMap(c => c.cards.map(card => card.entry.title))).toEqual(['Alpha', 'Zulu'])
  act(() => result.current.model.setSearch('alpha'))
  expect(result.current.model.filtered).toHaveLength(2)
  expect(result.current.board.columns.flatMap(c => c.cards.map(card => card.entry.title))).toEqual(['Alpha'])
  expect(requests).toHaveLength(1)
  const confirmed = notes.map(note => note.title === 'Alpha' ? { ...note, status: 'Done' } : note)
  rerender({ list: { ...props, entries: confirmed }, generation: 1 })
  await waitFor(() => expect(result.current.board.inspectionComplete).toBe(true))
  expect(result.current.board.columns.flatMap(c => c.cards)).toEqual([])
  expect(requests.at(-1)?.paths).toEqual(['Zulu.md'])
})

it('retains the saved Status order for both spellings and resets it for another property', async () => {
  const saved = view()
  const presentation = { type: 'kanban', kanban: { property: 'Status', columnOrder: ['Retained'] } }
  saved.definition.presentation = presentation
  const initial = { ...options([]), view: saved }
  const { result, rerender } = renderHook(useKanbanCards, { initialProps: initial })
  await act(async () => {})
  const reported = () => [result.current.property, result.current.editableOrder, result.current.inspectionComplete]
  const loaded = reported()
  rerender({ ...initial, property: 'status' })
  const sameProperty = reported()
  rerender({ ...initial, property: 'Status' })
  const sameAlias = reported()
  await act(async () => rerender({ ...initial, property: 'Stage' }))

  expect([loaded, sameProperty, sameAlias, reported()]).toEqual([
    ['status', ['Retained', null], true],
    ['status', ['Retained', null], true],
    ['status', ['Retained', null], true],
    ['Stage', [null], true],
  ])
  expect(result.current.candidateKeys).toEqual(['status'])
  expect(saved.definition.presentation).toEqual({ type: 'kanban', kanban: { property: 'Status', columnOrder: ['Retained'] } })
  expect(invoke).not.toHaveBeenCalled()
})

it('preserves the physical status key and its exact owner override in native evidence', async () => {
  updateOwnerDisplayModeOverride(ownerA, { property: 'Status', mode: 'status' })
  const requests = observeRequests(request => snapshots(request).map(card => ({
    ...card, sourceKey: 'Status', displayModeOverride: 'status', candidateTextKeys: ['Status', 'Stage', 'stage'],
  })))
  const initial = options([entry('note.md')])
  const { result, rerender } = renderHook(useKanbanCards, { initialProps: initial })
  await waitFor(() => expect(result.current.inspectionComplete).toBe(true))
  rerender({ ...initial, property: 'Status' })

  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({ property: 'status', displayModeOverrides: { Status: 'status' } })
  expect(result.current.columns.flatMap(c => c.cards)[0].snapshot).toMatchObject({
    sourceKey: 'Status', displayModeOverride: 'status',
  })
  expect(result.current.candidateKeys).toEqual(['status', 'Stage', 'stage'])
})
