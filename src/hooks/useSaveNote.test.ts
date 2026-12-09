import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { createHash } from 'node:crypto'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri'
import { inDocumentWriteLane } from '../utils/documentWriteLane'
import { useSaveNote, type NativeSaveAttempt } from './useSaveNote'
import { cacheNoteContent, clearNoteContentCache, getCachedNoteContentEntry } from './noteContentCache'
import { takeSettledHeadingRename } from './headingRenameLinks'

const mockInvokeFn = vi.fn<(cmd: string, args?: Record<string, unknown>) => Promise<null>>(() => Promise.resolve(null))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: (cmd: string, args?: Record<string, unknown>) => mockInvokeFn(cmd, args),
  updateMockContent: vi.fn(),
}))

describe('useSaveNote', () => {
  let updateContent: (path: string, content: string) => void

  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(false)
    updateContent = vi.fn<(path: string, content: string) => void>()
    mockInvokeFn.mockClear()
    clearNoteContentCache()
  })

  it('saves content immediately via Tauri command', async () => {
    const { result } = renderHook(() => useSaveNote(updateContent))

    await act(async () => {
      await result.current.saveNote('/test/note.md', '---\ntitle: Test\n---\n\n# Test\n\nContent')
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
      path: '/test/note.md',
      content: '---\ntitle: Test\n---\n\n# Test\n\nContent',
    })
    expect(updateContent).toHaveBeenCalledWith('/test/note.md', '---\ntitle: Test\n---\n\n# Test\n\nContent')
  })

  it('keeps a detached renderer on its own base when the first renderer saves', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const path = '/vault/views/personal.yml'
    let disk = 'name: Personal'
    const first = { content: disk, vaultPath: '/vault' }
    const detached = { content: disk, vaultPath: '/vault' }
    const acknowledged = vi.fn()
    vi.mocked(invoke).mockImplementation(async (cmd, payload) => {
      if (cmd === 'is_saved_view_file') return true
      const { expectedRevision, content } = payload as { expectedRevision: string; content: string }
      if (expectedRevision !== createHash('sha256').update(disk).digest('hex')) throw new Error('stale')
      disk = content
    })
    const one = renderHook(() => useSaveNote(updateContent))
    const two = renderHook(() => useSaveNote(acknowledged))
    await act(() => one.result.current.saveNote(path, 'name: Shared', first))
    await expect(two.result.current.saveNote(path, 'name: Earlier draft', detached)).rejects.toThrow('stale')
    expect(disk).toBe('name: Shared')
    expect(detached.content).toBe('name: Personal')
    expect(acknowledged).not.toHaveBeenCalled()
  })

  it('holds an ordinary native save behind a guarded mutation on the normalized path', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockReset().mockResolvedValue(undefined)
    const confirmed = vi.fn()
    const { result } = renderHook(() => useSaveNote(updateContent, confirmed))
    let release!: () => void
    const mutation = inDocumentWriteLane('/tmp/v/a.md', () => new Promise<void>(r => { release = r }))
    const save = result.current.saveNote('/private/tmp/v/a.md', 'new', { content: 'old' })
    await Promise.resolve()
    expect(invoke).not.toHaveBeenCalled()
    expect(confirmed).not.toHaveBeenCalled()
    release()
    await Promise.all([mutation, save])
    expect(confirmed).toHaveBeenCalledWith('/private/tmp/v/a.md', 'new')
  })

  it('reports native busy to an explicit caller without retrying or confirming the draft', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockReset().mockRejectedValueOnce('busy')
    const path = '/vault/note.md'
    const base = { content: 'original', revision: 'revision', vaultPath: '/vault' }
    const confirmed = vi.fn()
    const { result } = renderHook(() => useSaveNote(updateContent, confirmed))
    vi.useFakeTimers()
    try {
      await expect(result.current.saveNote(path, 'draft', base)).rejects.toBe('busy')
      await vi.advanceTimersByTimeAsync(20_000)
      expect(invoke).toHaveBeenCalledTimes(1)
      expect(base).toEqual({ content: 'original', revision: 'revision', vaultPath: '/vault' })
      expect(confirmed).not.toHaveBeenCalled()
      expect(getCachedNoteContentEntry(path)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves the submitted View revision on retry after a directory alias retargets', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const alias = '/vault/alias/projects.yml'
    const base = { content: 'name: Projects', revision: 'confirmed-revision', vaultPath: '/vault' }
    const confirmed = vi.fn()
    const { result } = renderHook(() => useSaveNote(updateContent, confirmed))
    const onBusy = vi.fn<NativeSaveAttempt['onBusy']>()
    let isView = true
    const native = vi.mocked(invoke).mockReset().mockImplementation(async (command, args) => {
      if (command === 'is_saved_view_file') return isView
      if (isView) throw 'busy'
      if ((args as { expectedRevision?: string }).expectedRevision !== undefined) throw 'ineligible'
    })
    const draft = { path: alias, content: 'name: Draft', base }
    await expect(result.current.saveNoteAttempt({ ...draft, attempt: { onBusy } })).rejects.toBe('busy')
    isView = false
    const retry = onBusy.mock.calls[0][0]
    await expect(result.current.saveNoteAttempt({ ...draft, attempt: { onBusy, retry } })).rejects.toBe('ineligible')
    expect(native).toHaveBeenLastCalledWith('save_note_content', {
      path: alias, content: 'name: Draft', expectedRevision: 'confirmed-revision', vaultPath: '/vault',
    })
    expect(base.revision).toBe('confirmed-revision')
    expect(confirmed).not.toHaveBeenCalled()
    expect(getCachedNoteContentEntry(alias)).toBeNull()
  })

  it('updates in-memory state after saving', async () => {
    const { result } = renderHook(() => useSaveNote(updateContent))

    await act(async () => {
      await result.current.saveNote('/test/a.md', 'content A')
      await result.current.saveNote('/test/b.md', 'content B')
    })

    expect(updateContent).toHaveBeenCalledTimes(2)
    expect(updateContent).toHaveBeenCalledWith('/test/a.md', 'content A')
    expect(updateContent).toHaveBeenCalledWith('/test/b.md', 'content B')
  })

  it('refreshes the note-open cache so tab swaps keep the just-saved content', async () => {
    const { result } = renderHook(() => useSaveNote(updateContent))

    await act(async () => {
      await result.current.saveNote('/test/swap.md', '# Draft saved before swapping tabs')
    })

    expect(getCachedNoteContentEntry('/test/swap.md')?.value).toBe('# Draft saved before swapping tabs')
  })

  it('records the content from before the first save so a settled heading rename can be found', async () => {
    cacheNoteContent('/test/plan.md', '# Plan\n\n## Setup\n')
    const { result } = renderHook(() => useSaveNote(updateContent))

    await act(async () => {
      await result.current.saveNote('/test/plan.md', '# Plan\n\n## Ins\n')
      await result.current.saveNote('/test/plan.md', '# Plan\n\n## Installation\n')
    })

    expect(takeSettledHeadingRename('/test/plan.md')).toEqual({ path: '/test/plan.md', from: 'Setup', to: 'Installation' })
  })

  it('propagates save errors to the caller', async () => {
    mockInvokeFn.mockRejectedValueOnce(new Error('File is read-only'))
    const { result } = renderHook(() => useSaveNote(updateContent))

    await expect(
      act(async () => {
        await result.current.saveNote('/test/readonly.md', 'content')
      })
    ).rejects.toThrow('File is read-only')

    expect(updateContent).not.toHaveBeenCalled()
  })
})
