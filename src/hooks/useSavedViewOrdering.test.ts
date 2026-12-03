import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SidebarSelection, ViewFile } from '../types'
import { useSavedViewOrdering } from './useSavedViewOrdering'

const mockInvokeFn = vi.fn()
let nativeTransport = false

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mockInvokeFn(...args),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: () => nativeTransport,
  mockInvoke: (...args: unknown[]) => mockInvokeFn(...args),
}))

function makeView(filename: string, name: string, order: number): ViewFile {
  return {
    filename,
    revision: name.toLowerCase(),
    definition: {
      name,
      icon: null,
      color: null,
      order,
      sort: null,
      filters: { all: [] },
    },
  }
}

function renderOrdering(selection: SidebarSelection = { kind: 'view', filename: 'beta.yml' }) {
  const reloadViews = vi.fn().mockResolvedValue([])
  const loadModifiedFiles = vi.fn().mockResolvedValue(undefined)
  const onToast = vi.fn()
  const views = [
    makeView('alpha.yml', 'Alpha', 0),
    makeView('beta.yml', 'Beta', 1),
    makeView('gamma.yml', 'Gamma', 2),
  ]
  const hook = renderHook(() => useSavedViewOrdering({
    views,
    selection,
    vaultPath: '/vault',
    reloadViews,
    loadModifiedFiles,
    onToast,
  }))

  return { ...hook, reloadViews, loadModifiedFiles, onToast }
}

describe('useSavedViewOrdering', () => {
  beforeEach(() => {
    nativeTransport = false
    mockInvokeFn.mockReset()
    mockInvokeFn.mockResolvedValue(null)
  })

  it('persists a dense order when moving a saved view', async () => {
    const { result, reloadViews, loadModifiedFiles, onToast } = renderOrdering()

    await act(async () => {
      await result.current.onMoveView('beta.yml', 'up')
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('save_view_cmd', {
      vaultPath: '/vault',
      filename: 'beta.yml',
      definition: expect.objectContaining({ name: 'Beta', order: 0 }),
    })
    expect(mockInvokeFn).toHaveBeenCalledWith('save_view_cmd', {
      vaultPath: '/vault',
      filename: 'alpha.yml',
      definition: expect.objectContaining({ name: 'Alpha', order: 1 }),
    })
    expect(reloadViews).toHaveBeenCalledOnce()
    expect(loadModifiedFiles).toHaveBeenCalledOnce()
    expect(onToast).toHaveBeenCalledWith('Views reordered')
  })

  it('writes guarded order patches serially and reloads after a partial failure', async () => {
    nativeTransport = true
    const { result, reloadViews, loadModifiedFiles, onToast } = renderOrdering()
    let finishFirstWrite!: () => void
    mockInvokeFn.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirstWrite = resolve }))
    mockInvokeFn.mockRejectedValueOnce('stale')

    const reorder = result.current.onMoveView('beta.yml', 'up')
    void Promise.resolve(reorder).catch(() => {})
    expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    expect(mockInvokeFn).toHaveBeenNthCalledWith(1, 'save_view_cmd', {
      vaultPath: '/vault',
      filename: 'beta.yml',
      mutation: { kind: 'edit', expectedRevision: 'beta', patch: { order: 0 } },
    })
    finishFirstWrite()
    await reorder

    expect(mockInvokeFn).toHaveBeenNthCalledWith(2, 'save_view_cmd', {
      vaultPath: '/vault',
      filename: 'alpha.yml',
      mutation: { kind: 'edit', expectedRevision: 'alpha', patch: { order: 1 } },
    })
    expect(reloadViews).toHaveBeenCalledOnce()
    expect(loadModifiedFiles).toHaveBeenCalledOnce()
    expect(onToast).not.toHaveBeenCalledWith('Views reordered')
  })

  it('exposes command state for the selected saved view', () => {
    const { result } = renderOrdering()

    expect(result.current.selectedViewName).toBe('Beta')
    expect(result.current.selectedViewFilename).toBe('beta.yml')
    expect(result.current.canMoveSelectedViewUp).toBe(true)
    expect(result.current.canMoveSelectedViewDown).toBe(true)
  })

  it('ignores invalid drag orders without writing view files', async () => {
    const { result, reloadViews } = renderOrdering()

    await act(async () => {
      await result.current.onReorderViews(['alpha.yml', 'alpha.yml', 'gamma.yml'])
    })

    expect(mockInvokeFn).not.toHaveBeenCalled()
    expect(reloadViews).not.toHaveBeenCalled()
  })

  it('never writes a read-only .base View while reordering', async () => {
    const views = [makeView('alpha.yml', 'Alpha', 0), makeView('projects.base', 'projects', 1)]
    const { result } = renderHook(() => useSavedViewOrdering({
      views,
      selection: { kind: 'view', filename: 'alpha.yml' },
      vaultPath: '/vault',
      reloadViews: vi.fn().mockResolvedValue([]),
      loadModifiedFiles: vi.fn().mockResolvedValue(undefined),
      onToast: vi.fn(),
    }))

    await act(async () => {
      await result.current.onReorderViews(['projects.base', 'alpha.yml'])
    })

    expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    expect(mockInvokeFn).toHaveBeenCalledWith('save_view_cmd', expect.objectContaining({ filename: 'alpha.yml' }))
  })
})
