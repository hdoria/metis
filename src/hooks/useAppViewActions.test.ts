import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { CreateViewDialog } from '../components/CreateViewDialog'
import filterOriginMutation from '../../tests/fixtures/saved-views/filter-origin-edit.json'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ViewFile } from '../types'
import { availableViewFields, useAppViewActions } from './useAppViewActions'
import { useNoteActions } from './useNoteActions'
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

function renderViewActions(views: ViewFile[]) {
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
      setToastMessage, updateEntry: vi.fn(),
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

  it('cancels the open View edit without writing', () => {
    const { result } = renderViewActions([VIEW])
    act(() => result.current.handleEditView(VIEW.filename))
    act(() => result.current.cancelEdit())
    expect(nativeInvoke).not.toHaveBeenCalled()
    expect(legacyInvoke).not.toHaveBeenCalled()
  })

  it('chains rapid layout writes from one snapshot through each receipt revision', async () => {
    let published = 0
    nativeInvoke.mockImplementation(async () => ({ content: 'presentation: {type: kanban}', revision: `published-${++published}` }))
    const { result } = renderViewActions([VIEW])
    const collapse = (columns: string[]) => ({ presentation: { type: 'kanban' as const, groupBy: 'status', collapsedColumns: columns } })
    await act(async () => {
      await Promise.all([
        result.current.handleUpdateViewDefinition(VIEW.filename, collapse(['Done'])),
        result.current.handleUpdateViewDefinition(VIEW.filename, collapse(['Done', 'Doing'])),
      ])
    })
    const revisions = nativeInvoke.mock.calls.map(([, args]) => (args as { mutation: { expectedRevision: string } }).mutation.expectedRevision)
    expect(revisions).toEqual(['original', 'published-1'])
  })

  it('saves a layout through the guarded edit in the observed view root', async () => {
    nativeInvoke.mockResolvedValue({ content: 'presentation: {type: kanban}', revision: 'published' })
    const observed = { ...VIEW, rootPath: '/mounted' }
    const { result, vault } = renderViewActions([observed])
    const presentation = { type: 'kanban' as const, groupBy: 'status', columnOrder: ['Doing', 'Done'] }
    await act(async () => {
      await result.current.handleUpdateViewDefinition(VIEW.filename, { presentation }, '/mounted')
    })
    expect(nativeInvoke).toHaveBeenCalledExactlyOnceWith('save_view_cmd', {
      vaultPath: '/mounted', filename: VIEW.filename,
      mutation: { kind: 'edit', expectedRevision: 'original', patch: { presentation } },
    })
    expect(vault.reloadViews).toHaveBeenCalledOnce()
  })
})
