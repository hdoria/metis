import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { CreateViewDialog } from '../components/CreateViewDialog'
import filterOriginMutation from '../../tests/fixtures/saved-views/filter-origin-edit.json'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ViewFile } from '../types'
import { availableViewFields, useAppViewActions } from './useAppViewActions'
import { createHash } from 'node:crypto'
import type { VaultEntry } from '../types'
import { useNoteActions } from './useNoteActions'
import { createDeferred, makeEntry } from './useTabManagement.test-utils'
import { inDocumentWriteLane } from '../utils/documentWriteLane'
import { useDialogs } from './useDialogs'

const nativeInvoke = vi.fn()
const legacyInvoke = vi.fn()
let nativeTransport = true
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => nativeInvoke(...args) }))
vi.mock('../mock-tauri', () => ({ isTauri: () => nativeTransport, mockInvoke: (...args: unknown[]) => legacyInvoke(...args) }))

const VIEW: ViewFile = {
  filename: 'projects.yml',
  revision: 'original',
  definition: {
    name: 'Projects',
    icon: null,
    color: null,
    sort: 'modified:desc',
    filters: { all: [] },
  },
}

function renderViewActions(views: ViewFile[], drainEditor = vi.fn().mockResolvedValue(false), hasEditorDraft?: (path: string) => boolean) {
  const vault = {
    markVaultUnavailable: vi.fn(),
    reloadFolders: vi.fn(),
    reloadVault: vi.fn().mockResolvedValue(undefined),
    reloadViews: vi.fn().mockResolvedValue(undefined),
    views,
  }

  const setToastMessage = vi.fn()
  const handleSetSelection = vi.fn()
  const hook = renderHook((props: { path: string; views: ViewFile[] }) => {
    const dialogs = useDialogs()
    const notes = useNoteActions({
      vaultPath: props.path, entries: [], addEntry: vi.fn(), removeEntry: vi.fn(),
      setToastMessage, updateEntry: vi.fn(), drainEditor, hasEditorDraft,
    })
    return { notes, cancelEdit: dialogs.closeCreateView, ...useAppViewActions({
      editingView: dialogs.editingView,
      graphDefaultWorkspacePath: '/default',
      handleSetSelection,
      multiWorkspaceEnabled: true,
      notes,
      onOpenEditView: dialogs.openEditView,
      resolvedPath: props.path,
      selection: { kind: 'view', filename: VIEW.filename },
      setToastMessage,
      vault: { ...vault, views: props.views },
      visibleEntries: [],
    }) }
  }, { initialProps: { path: '/original', views } })
  return { ...hook, handleSetSelection, setToastMessage, vault }
}

describe('availableViewFields', () => {
  it('offers archived as a built-in saved-view field', () => {
    expect(availableViewFields([])).toContain('archived')
  })
})

describe('desktop saved view actions', () => {
  beforeEach(() => {
    nativeTransport = true
    nativeInvoke.mockReset().mockResolvedValue(undefined)
    legacyInvoke.mockReset().mockResolvedValue(undefined)
  })

  it('opens without writing and saves the dialog against its original vault and revision', async () => {
    const { result, rerender } = renderViewActions([VIEW])
    act(() => result.current.handleEditView(VIEW.filename))
    expect(nativeInvoke).not.toHaveBeenCalled()
    rerender({ path: '/other', views: [{ ...VIEW, revision: 'reloaded' }] })
    nativeInvoke.mockRejectedValueOnce('stale')

    await act(async () => {
      expect(await result.current.handleCreateOrUpdateView({ ...VIEW.definition, name: 'Renamed', sort: null })).toBe(false)
    })
    expect(nativeInvoke).toHaveBeenCalledExactlyOnceWith('save_view_cmd', {
      vaultPath: '/original', filename: VIEW.filename,
      mutation: { kind: 'edit', expectedRevision: 'original', patch: { name: 'Renamed' } },
    })
  })

  it('leaves the current vault selection alone when saving a view in the previous vault', async () => {
    const { handleSetSelection, result, rerender } = renderViewActions([VIEW])
    act(() => result.current.handleEditView(VIEW.filename))
    rerender({ path: '/other', views: [VIEW] })
    await act(async () => {
      expect(await result.current.handleCreateOrUpdateView({ ...VIEW.definition, name: 'Renamed' })).toBe(true)
    })
    expect(nativeInvoke).toHaveBeenCalledWith('save_view_cmd', expect.objectContaining({ vaultPath: '/original' }))
    expect(handleSetSelection).not.toHaveBeenCalled()
  })

  it('keeps new vault selection untouched when switching while an edit is saving', async () => {
    const { handleSetSelection, result, rerender } = renderViewActions([VIEW])
    act(() => result.current.handleEditView(VIEW.filename))
    let finishSave!: () => void
    nativeInvoke.mockImplementationOnce(() => new Promise<void>((resolve) => { finishSave = resolve }))

    const saving = result.current.handleCreateOrUpdateView({ ...VIEW.definition, name: 'Renamed' })
    await waitFor(() => expect(nativeInvoke).toHaveBeenCalled())
    rerender({ path: '/other', views: [VIEW] })
    finishSave()
    expect(await saving).toBe(true)
    expect(handleSetSelection).not.toHaveBeenCalled()
  })

  it('sends changed filter values with their original row indices and omits an untouched rounded integer', async () => {
    const filters = JSON.parse(`{"all":[
      {"field":"id","op":"equals","value":9007199254740993},
      {"field":"status","op":"equals","value":"Todo"},
      {"field":"status","op":"equals","value":"Done"}
    ]}`) as ViewFile['definition']['filters']
    const observed = { ...VIEW, revision: filterOriginMutation.expectedRevision, definition: { ...VIEW.definition, filters } }
    const { result } = renderViewActions([observed])
    act(() => result.current.handleEditView(VIEW.filename))
    render(createElement(CreateViewDialog, {
      open: true, onClose: vi.fn(), onCreate: result.current.handleCreateOrUpdateView,
      availableFields: ['id', 'status'], editingView: observed.definition,
    }))
    const [integer, first, second] = screen.getAllByTestId('filter-value-input')
    expect(integer).toHaveValue('9007199254740992')
    fireEvent.change(first, { target: { value: 'Done' } })
    fireEvent.change(second, { target: { value: 'Todo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledOnce())
    const request: unknown = JSON.parse(JSON.stringify(nativeInvoke.mock.calls[0]))
    expect(request).toEqual(['save_view_cmd', {
      vaultPath: '/original', filename: VIEW.filename, mutation: filterOriginMutation,
    }])
  })

  it('keeps nested origins through mode changes, removal and additions in the dialog', async () => {
    const observed: ViewFile = { ...VIEW, definition: { ...VIEW.definition, filters: { all: [
      { field: 'status', op: 'equals', value: 'Remove' },
      { any: [{ field: 'status', op: 'equals', value: 'Keep' }] },
    ] } } }
    const { result } = renderViewActions([observed])
    act(() => result.current.handleEditView(VIEW.filename))
    render(createElement(CreateViewDialog, {
      open: true, onClose: vi.fn(), onCreate: result.current.handleCreateOrUpdateView,
      availableFields: ['status'], editingView: observed.definition,
    }))
    fireEvent.click(screen.getByRole('button', { name: 'AND', exact: true }))
    fireEvent.click(screen.getAllByRole('button', { name: 'OR', exact: true })[1])
    fireEvent.click(screen.getAllByTitle('Remove filter')[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Add filter' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Add group' })[1])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(nativeInvoke).toHaveBeenCalledOnce())
    const request: unknown = JSON.parse(JSON.stringify(nativeInvoke.mock.calls[0]))
    const newCondition = { field: 'status', op: 'equals', value: '' }
    expect(request).toEqual(['save_view_cmd', {
      vaultPath: '/original', filename: VIEW.filename,
      mutation: { kind: 'edit', expectedRevision: 'original', patch: { filters: { mode: 'any', children: [
        { kind: 'existing', index: 1, edit: { kind: 'group', patch: { mode: 'all', children: [
          { kind: 'existing', index: 0 },
          { kind: 'new', node: newCondition },
        ] } } },
        { kind: 'new', node: { all: [newCondition] } },
      ] } } },
    }])
  })

  it('keeps the browser edit payload as a plain definition', async () => {
    nativeTransport = false
    const nested = { any: [{ field: 'status', op: 'equals' as const, value: 'Before' }], futureGroup: true }
    const observed = { ...VIEW, definition: { ...VIEW.definition, filters: { all: [nested] } } }
    const { result } = renderViewActions([observed])
    act(() => result.current.handleEditView(VIEW.filename))
    render(createElement(CreateViewDialog, {
      open: true, onClose: vi.fn(), onCreate: result.current.handleCreateOrUpdateView,
      availableFields: ['status'], editingView: observed.definition,
    }))
    fireEvent.change(screen.getByTestId('filter-value-input'), { target: { value: 'After' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(legacyInvoke).toHaveBeenCalledOnce())
    const [, args] = legacyInvoke.mock.calls[0]
    expect(args).toEqual({
      vaultPath: '/original', filename: VIEW.filename,
      definition: { ...VIEW.definition, filters: { all: [{ ...nested, any: [{ field: 'status', op: 'equals', value: 'After' }] }] } },
    })
    expect(Object.getOwnPropertySymbols(args.definition.filters)).toEqual([])
    expect(nativeInvoke).not.toHaveBeenCalled()
  })

  it('uses the rename snapshot after the watcher supplies a newer revision', async () => {
    const observed = { ...VIEW, sourceVaultPath: '/original' }
    const { result, rerender, setToastMessage } = renderViewActions([observed])
    rerender({ path: '/original', views: [{ ...observed, revision: 'refreshed' }] })
    nativeInvoke.mockRejectedValueOnce('stale')
    act(() => result.current.handleSidebarUpdateViewDefinition(observed, { name: 'My draft' }))
    await waitFor(() => expect(setToastMessage).toHaveBeenCalledWith('Could not save view: stale'))
    expect(nativeInvoke).toHaveBeenCalledExactlyOnceWith('save_view_cmd', {
      vaultPath: '/original', filename: VIEW.filename,
      mutation: { kind: 'edit', expectedRevision: 'original', patch: { name: 'My draft' } },
    })
  })

  it('uses the mounted homonym’s revision and owning path for sorting and deletion', async () => {
    const observed = { ...VIEW, rootPath: '/mounted-alias', sourceVaultPath: '/mounted-real', revision: 'mounted' }
    const { result } = renderViewActions([VIEW, observed])
    await act(async () => {
      await result.current.handleUpdateViewDefinition(VIEW.filename, { sort: 'title:asc' }, observed.rootPath)
      await result.current.handleDeleteView(VIEW.filename, observed.rootPath)
    })
    expect(nativeInvoke).toHaveBeenNthCalledWith(1, 'save_view_cmd', {
      vaultPath: '/mounted-real', filename: VIEW.filename,
      mutation: { kind: 'edit', expectedRevision: 'mounted', patch: { sort: 'title:asc' } },
    })
    expect(nativeInvoke).toHaveBeenNthCalledWith(2, 'delete_view_cmd', {
      vaultPath: '/mounted-real', filename: VIEW.filename, expectedRevision: 'mounted',
    })
  })

  it('cancels the open View edit before draining or writing', () => {
    const drain = vi.fn().mockResolvedValue(false)
    const { result } = renderViewActions([VIEW], drain)
    act(() => result.current.handleEditView(VIEW.filename))
    act(() => result.current.cancelEdit())
    expect(drain).not.toHaveBeenCalled()
    expect(nativeInvoke).not.toHaveBeenCalled()
    expect(legacyInvoke).not.toHaveBeenCalled()
  })

  it('leaves a refused layout change available for another explicit action', async () => {
    const { result } = renderViewActions([VIEW])
    nativeInvoke.mockRejectedValueOnce('busy')
    vi.useFakeTimers()
    try {
      await expect(result.current.updatePresentation(VIEW, { type: 'kanban' })).rejects.toBe('busy')
      await vi.advanceTimersByTimeAsync(20_000)
      expect(nativeInvoke.mock.calls.map(([command]) => command)).toEqual(['save_view_cmd'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('drains the raw alias, adopts the layout receipt and rejects intent after a YAML edit', async () => {
    const raw = 'name: Projects\nfilters: {all: []}\n'
    const path = '/original/linked.md'
    const revision = (s: string) => createHash('sha256').update(s).digest('hex')
    const observed = { ...VIEW, revision: revision(raw) }
    const drain = vi.fn().mockResolvedValue(false)
    const { result } = renderViewActions([observed], drain)
    const entry = { path, filename: 'linked.md', title: 'View', fileKind: 'text' } as VaultEntry
    await act(() => result.current.notes.openTabWithContent(entry, raw))
    const content = raw + 'presentation: {type: kanban}\n'
    nativeInvoke.mockImplementation(async command => command === 'is_saved_view_file'
      ? true : { content, revision: revision(content) })
    await act(() => result.current.updatePresentation(observed, { type: 'kanban' }))
    expect(drain).toHaveBeenCalledWith(path)
    expect(result.current.notes.tabs[0]).toMatchObject({ content, base: { content, revision: revision(content) } })
    const base = result.current.notes.tabs[0].base!
    drain.mockImplementationOnce(async () => { base.content += '# raw edit'; return true })
    nativeInvoke.mockClear()
    await expect(result.current.updatePresentation({ ...observed, revision: revision(content) }, { type: 'list' })).rejects.toThrow('stale')
    expect(nativeInvoke.mock.calls.map(call => call[0])).toEqual(['is_saved_view_file'])
  })

  it.each([false, true])('classifies an owned Markdown tab and honors a refused leaf save (alias %s)', async matches => {
    const path = '/original/topic.md'
    const drain = vi.fn(async p => { if (p === path) throw 'ineligible'; return false })
    const { result } = renderViewActions([VIEW], drain)
    const entry = { path, filename: 'topic.md', title: 'Topic', fileKind: 'markdown' } as VaultEntry
    await act(() => result.current.notes.openTabWithContent(entry, 'original'))
    nativeInvoke.mockImplementation(async command => command === 'is_saved_view_file'
      ? matches : { content: 'layout', revision: 'saved' })
    await act(async () => {
      const change = result.current.updatePresentation(VIEW, { type: 'list' })
      if (matches) await expect(change).rejects.toBe('ineligible')
      else await change
    })
    expect(nativeInvoke).toHaveBeenCalledWith('is_saved_view_file', { path, vaultPath: '/original', filename: VIEW.filename })
    expect(nativeInvoke.mock.calls.some(([cmd]) => cmd === 'save_view_cmd')).toBe(!matches)
    expect(result.current.notes.tabs[0].content).toBe('original')
  })

  it.each([
    ['known', false, true], ['known', true, true], ['candidate', true, true], ['candidate', false, false], ['baseless', true, true],
  ] as const)('observes a %s predecessor during delayed identification (matched %s, busy %s)', async (lane, match, blocked) => {
    const bytes = 'name: Projects'
    const observed = { ...VIEW, revision: createHash('sha256').update(bytes).digest('hex') }
    const path = lane === 'baseless' ? '/original/candidate.txt' : '/original/candidate.md'
    const known = '/original/views/' + VIEW.filename
    const { result } = renderViewActions([observed])
    await act(() => result.current.notes.openTabWithContent(makeEntry({ path }), bytes))
    const hold = createDeferred<void>()
    const previous = inDocumentWriteLane(lane === 'known' ? known : path, async () => {
      await hold.promise
      throw 'busy'
    }).catch(error => error)
    const classify = createDeferred<boolean>()
    nativeInvoke.mockImplementationOnce(() => classify.promise).mockResolvedValueOnce({ content: 'saved', revision: 'ack' })
    const layout = result.current.updatePresentation(observed, { type: 'list' })
    expect(nativeInvoke.mock.calls.map(([cmd]) => cmd)).toEqual(['is_saved_view_file'])
    hold.resolve()
    expect(await previous).toBe('busy')
    classify.resolve(match)
    await act(async () => {
      if (blocked) await expect(layout).rejects.toBe('busy')
      else await layout
    })
    expect(nativeInvoke.mock.calls.filter(([cmd]) => cmd === 'save_view_cmd')).toHaveLength(blocked ? 0 : 1)
  })

  function mountedTextEntry(path: string, owner: string) {
    return makeEntry({ path, fileKind: 'text', workspace: {
      id: owner, label: owner, alias: owner, path: owner, shortLabel: owner,
      icon: null, color: null, available: true, mounted: true, defaultForNewNotes: false,
    } })
  }

  it('classifies a baseless text tab under its own mounted root before a layout write', async () => {
    const { result } = renderViewActions([VIEW])
    const entry = mountedTextEntry('/A/readme.txt', '/A')
    await act(() => result.current.notes.openTabWithContent(entry, 'ordinary'))
    expect(result.current.notes.openTab()?.base).toBeUndefined()
    nativeInvoke.mockImplementation(async (cmd, args) => {
      if (cmd === 'save_view_cmd') return { content: 'saved', revision: 'ack' }
      if (args.candidateVaultPath === '/A') return false
      throw 'ineligible'
    })
    await act(() => result.current.updatePresentation(VIEW, { type: 'list' }))
    expect(nativeInvoke).toHaveBeenCalledWith('is_saved_view_file', {
      path: entry.path, vaultPath: '/original', filename: VIEW.filename, candidateVaultPath: '/A',
    })
    expect(nativeInvoke.mock.calls.map(([cmd]) => cmd)).toEqual(['is_saved_view_file', 'save_view_cmd'])
  })

  it('keeps a captured native owner when another active vault has a homonymous raw View', async () => {
    const observed = { ...VIEW, sourceVaultPath: '/mounted' }
    const { result } = renderViewActions([observed])
    const path = '/original/views/' + observed.filename
    await act(() => result.current.notes.openTabWithContent(mountedTextEntry(path, '/original'), 'other View'))
    nativeInvoke.mockResolvedValueOnce(false).mockResolvedValueOnce({ content: 'saved', revision: 'ack' })
    await act(() => result.current.updatePresentation(observed, { type: 'list' }))
    expect(nativeInvoke.mock.calls[0]).toEqual(['is_saved_view_file', {
      path, vaultPath: '/mounted', filename: observed.filename, candidateVaultPath: '/original',
    }])
    expect(result.current.notes.openTab()?.content).toBe('other View')
  })

  it('rechecks a different owner spelling through native identity for a matching raw alias', async () => {
    const path = '/other-spelling/alias.md'
    const { result } = renderViewActions([VIEW], vi.fn().mockRejectedValue('busy'))
    await act(() => result.current.notes.openTabWithContent(mountedTextEntry(path, '/other-spelling'), 'old'))
    nativeInvoke.mockResolvedValueOnce(true)
    await expect(result.current.updatePresentation(VIEW, { type: 'list' })).rejects.toBe('busy')
    expect(nativeInvoke.mock.calls).toEqual([['is_saved_view_file', {
      path, vaultPath: '/original', filename: VIEW.filename, candidateVaultPath: '/other-spelling',
    }]])
  })

  it.each(['path', 'owner', 'presence', 'reopen'])('rejects a changed baseless tab %s while classification is pending', async change => {
    const path = '/original/old.txt'
    const nextPath = change === 'path' ? '/original/new-alias.txt' : path
    const { result } = renderViewActions([VIEW], vi.fn().mockResolvedValue(false), p => p === nextPath)
    await act(() => result.current.notes.openTabWithContent(mountedTextEntry(path, '/original'), 'old'))
    const classify = createDeferred<boolean>()
    nativeInvoke.mockImplementationOnce(() => classify.promise).mockResolvedValue({ content: 'layout', revision: 'ack' })
    const layout = result.current.updatePresentation(VIEW, { type: 'list' })
    expect(nativeInvoke.mock.calls.map(([cmd]) => cmd)).toEqual(['is_saved_view_file'])
    if (change === 'presence') act(() => result.current.notes.setTabs([]))
    else await act(() => result.current.notes.openTabWithContent(mountedTextEntry(nextPath, change === 'owner' ? '/other' : '/original'), 'dirty'))
    classify.resolve(false)
    await expect(layout).rejects.toThrow('stale')
    expect(nativeInvoke.mock.calls.map(([cmd]) => cmd)).toEqual(['is_saved_view_file'])
  })

  it('updates the layout in the observed view root with only the requested fields', async () => {
    nativeInvoke.mockResolvedValue({ content: 'presentation: {type: list}', revision: 'published' })
    const observed = { ...VIEW, rootPath: '/mounted' }
    const { result, vault } = renderViewActions([observed])
    await act(async () => {
      await result.current.updatePresentation(observed, { type: 'list' })
    })
    expect(nativeInvoke).toHaveBeenCalledExactlyOnceWith('save_view_cmd', {
      vaultPath: '/mounted', filename: VIEW.filename,
      mutation: { kind: 'presentation', expectedRevision: 'original', patch: { type: 'list' } },
    })
    expect(vault.reloadViews).toHaveBeenCalledOnce()
  })
})
