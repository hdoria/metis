import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ViewFile } from '../types'
import { availableViewFields, useAppViewActions } from './useAppViewActions'
import { useDialogs } from './useDialogs'

const nativeInvoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => nativeInvoke(...args) }))
vi.mock('../mock-tauri', () => ({ isTauri: () => true, mockInvoke: vi.fn() }))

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
  const notes = { createTypeEntrySilent: vi.fn(), handleCreateType: vi.fn(), handleUpdateFrontmatter: vi.fn() }
  const setToastMessage = vi.fn()
  const handleSetSelection = vi.fn()
  const hook = renderHook((props: { path: string; views: ViewFile[] }) => {
    const dialogs = useDialogs()
    return useAppViewActions({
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
    })
  }, { initialProps: { path: '/original', views } })
  return { ...hook, handleSetSelection, setToastMessage, vault }
}

describe('availableViewFields', () => {
  it('offers archived as a built-in saved-view field', () => {
    expect(availableViewFields([])).toContain('archived')
  })
})

describe('desktop saved view actions', () => {
  beforeEach(() => nativeInvoke.mockReset().mockResolvedValue(undefined))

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

  it('updates the layout in the observed view root with only the requested fields', async () => {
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
