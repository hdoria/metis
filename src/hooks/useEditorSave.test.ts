import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri'
import { AUTO_SAVE_DEBOUNCE_MS, useEditorSave } from './useEditorSave'
import { persistContent } from './useSaveNote'

const mockInvokeFn = vi.fn<(cmd: string, args?: Record<string, unknown>) => Promise<null>>(() => Promise.resolve(null))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: (cmd: string, args?: Record<string, unknown>) => mockInvokeFn(cmd, args),
  updateMockContent: vi.fn(),
}))

describe('useEditorSave', () => {
  let updateVaultContent: Mock
  let setTabs: Mock
  let setToastMessage: Mock

  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(false)
    updateVaultContent = vi.fn()
    setTabs = vi.fn()
    setToastMessage = vi.fn()
    mockInvokeFn.mockReset()
    mockInvokeFn.mockResolvedValue(null)
  })

  function renderSaveHook() {
    return renderHook(() => useEditorSave({ updateVaultContent, setTabs, setToastMessage }))
  }

  it('handleSave shows "Nothing to save" when no pending content', async () => {
    const { result } = renderSaveHook()

    await act(async () => {
      await result.current.handleSave()
    })

    expect(setToastMessage).toHaveBeenCalledWith('Nothing to save')
    expect(mockInvokeFn).not.toHaveBeenCalled()
  })

  it('handleSave persists pending content and shows "Saved"', async () => {
    const { result } = renderSaveHook()

    // Buffer content via handleContentChange
    act(() => {
      result.current.handleContentChange('/test/note.md', '---\ntitle: Test\n---\n\n# Test\n\nEdited')
    })

    // Save via Cmd+S
    await act(async () => {
      await result.current.handleSave()
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
      path: '/test/note.md',
      content: '---\ntitle: Test\n---\n\n# Test\n\nEdited',
    })
    expect(setToastMessage).toHaveBeenCalledWith('Saved')

    // Second save should show "Nothing to save" (pending cleared)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(setToastMessage).toHaveBeenCalledWith('Nothing to save')
  })

  it('calls onBeforePersist before writing content to disk', async () => {
    const calls: string[] = []
    const onBeforePersist = vi.fn((path: string) => calls.push(`before:${path}`))
    mockInvokeFn.mockImplementationOnce(async () => {
      calls.push('write')
      return null
    })
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onBeforePersist })
    )

    act(() => {
      result.current.handleContentChange('/test/note.md', 'content')
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(onBeforePersist).toHaveBeenCalledWith('/test/note.md')
    expect(calls).toEqual(['before:/test/note.md', 'write'])
  })

  it('handleSave shows error toast on failure', async () => {
    mockInvokeFn.mockRejectedValueOnce(new Error('Disk full'))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange('/test/note.md', 'content')
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(setToastMessage).toHaveBeenCalledWith(expect.stringContaining('Save failed'))
    consoleSpy.mockRestore()
  })

  it('keeps failed Windows path saves pending with a recoverable error toast', async () => {
    const path = 'C:\\Users\\@raflymln\\notes\\untitled-note-1777236475.md'
    mockInvokeFn.mockRejectedValueOnce(
      new Error(`Failed to save ${path}: The filename, directory name, or volume label syntax is incorrect. (os error 123)`),
    )
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange(path, '# Draft\n\nUnsaved body')
    })

    let saved = true
    await act(async () => {
      saved = await result.current.handleSave()
    })

    expect(saved).toBe(false)
    expect(setToastMessage).toHaveBeenCalledWith(
      'Save failed: The note path is invalid on this platform. Rename the note or move it to a valid folder, then try again.',
    )
    expect(updateVaultContent).not.toHaveBeenCalled()

    await act(async () => {
      saved = await result.current.handleSave()
    })

    expect(saved).toBe(true)
    expect(mockInvokeFn).toHaveBeenLastCalledWith('save_note_content', {
      path,
      content: '# Draft\n\nUnsaved body',
    })
    expect(updateVaultContent).toHaveBeenCalledWith(path, '# Draft\n\nUnsaved body')
    consoleSpy.mockRestore()
  })

  it('savePendingForPath saves content only for the matching path', async () => {
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange('/test/note-a.md', 'content A')
    })

    // Try saving for a different path — should be a no-op
    await act(async () => {
      await result.current.savePendingForPath('/test/note-b.md')
    })
    expect(mockInvokeFn).not.toHaveBeenCalled()

    // Save for the correct path
    await act(async () => {
      await result.current.savePendingForPath('/test/note-a.md')
    })
    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
      path: '/test/note-a.md',
      content: 'content A',
    })
  })

  it('saves buffered editor content to the renamed path after a tab path change', async () => {
    const pathAliases = new Map([['/test/vault/draft.md', '/test/vault/draft.md']])
    const resolvePath = vi.fn((path: string) => pathAliases.get(path) ?? path)
    const onBeforePersist = vi.fn()
    const onNotePersisted = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({
        updateVaultContent,
        setTabs,
        setToastMessage,
        onBeforePersist,
        onNotePersisted,
        resolvePath,
        persistenceScope: '/test/vault',
      })
    )

    act(() => {
      result.current.handleContentChange('/test/vault/draft.md', '# Draft\n\nUnsaved rename edit')
    })
    pathAliases.set('/test/vault/draft.md', '/test/vault/renamed-draft.md')

    await act(async () => {
      await result.current.savePendingForPath('/test/vault/renamed-draft.md')
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
      path: '/test/vault/renamed-draft.md',
      content: '# Draft\n\nUnsaved rename edit',
    })
    expect(onBeforePersist).toHaveBeenCalledWith('/test/vault/renamed-draft.md')
    expect(updateVaultContent).toHaveBeenCalledWith('/test/vault/renamed-draft.md', '# Draft\n\nUnsaved rename edit')
    expect(onNotePersisted).toHaveBeenCalledWith('/test/vault/renamed-draft.md', '# Draft\n\nUnsaved rename edit')
  })

  it('coalesces overlapping savePendingForPath calls for the same buffered content', async () => {
    let resolveSave!: (value: null) => void
    mockInvokeFn.mockReturnValue(new Promise<null>((resolve) => { resolveSave = resolve }))
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange('/test/note-a.md', 'content A')
    })

    let firstSave!: Promise<boolean>
    let secondSave!: Promise<boolean>
    await act(async () => {
      firstSave = result.current.savePendingForPath('/test/note-a.md')
      secondSave = result.current.savePendingForPath('/test/note-a.md')
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(mockInvokeFn).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveSave(null)
      await expect(Promise.all([firstSave, secondSave])).resolves.toEqual([true, true])
    })
  })

  it('drains renderer work before IPC even after the pending draft changes path', async () => {
    let release!: (path: string) => void
    const resolvePathBeforeSave = () => new Promise<string>(r => { release = r })
    const onContentConfirmed = vi.fn()
    const { result } = renderHook(() => useEditorSave({
      updateVaultContent, setTabs, setToastMessage, onContentConfirmed, resolvePathBeforeSave,
    }))
    const path = '/vault/one.md'
    act(() => result.current.handleContentChange(path, 'one'))
    const first = result.current.savePendingForPath(path)
    act(() => result.current.handleContentChange('/vault/two.md', 'two'))
    const finished = vi.fn()
    const drain = result.current.drainForMutation(path).then(finished)
    await Promise.resolve()
    expect(finished).not.toHaveBeenCalled()
    release(path)
    await Promise.all([first, drain])
    expect(onContentConfirmed).toHaveBeenCalledExactlyOnceWith(path, 'one')
    expect(result.current.hasPendingForPath('/vault/two.md')).toBe(true)
  })

  it('propagates a failed predecessor when a newer same-path save is already queued', async () => {
    const { result } = renderSaveHook()
    const path = '/vault/card.md'
    let reject!: (reason: Error) => void
    mockInvokeFn.mockReturnValueOnce(new Promise<null>((_, no) => { reject = no }))
    act(() => result.current.handleContentChange(path, 'one'))
    const first = result.current.savePendingForPath(path).catch(() => false)
    act(() => result.current.handleContentChange(path, 'two'))
    const second = result.current.savePendingForPath(path)
    const drain = result.current.drainForMutation(path)
    reject(new Error('busy'))
    await expect(drain).rejects.toThrow('busy')
    await Promise.all([first, second])
  })

  it('drains an in-flight renderer save even if its target has since been renamed', async () => {
    const before = '/vault/before.md'
    const after = '/vault/after.md'
    let current = before
    let release!: (path: string) => void
    const resolvePathBeforeSave = () => new Promise<string>(r => { release = r })
    const { result } = renderHook(() => useEditorSave({
      updateVaultContent, setTabs, setToastMessage, resolvePathBeforeSave,
      resolvePath: path => path === before ? current : path,
    }))
    act(() => result.current.handleContentChange(before, 'draft'))
    const save = result.current.savePendingForPath(before)
    current = after
    act(() => result.current.handleContentChange('/vault/other.md', 'other'))
    const done = vi.fn()
    const drain = result.current.drainForMutation(after).then(done)
    await Promise.resolve()
    await Promise.resolve()
    expect(done).not.toHaveBeenCalled()
    release(after)
    await Promise.all([save, drain])
    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', { path: after, content: 'draft' })
  })

  it('retains the original draft on stale even after the displayed document refreshes', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockRejectedValue('stale')
    const path = '/vault/note.md'
    let displayed = { content: 'abc' }
    const onNotePersisted = vi.fn()
    const { result } = renderHook(() => useEditorSave({
      updateVaultContent, setTabs, setToastMessage, onNotePersisted, getDocumentBase: () => displayed,
    }))
    act(() => result.current.handleContentChange(path, 'my draft'))
    displayed = { content: 'changed elsewhere' }
    await expect(result.current.savePendingForPath(path)).rejects.toBe('stale')
    await expect(result.current.savePendingForPath(path)).rejects.toBe('stale')
    expect(vi.mocked(invoke).mock.calls.slice(-2).map(([, args]) => args)).toEqual(
      Array(2).fill({ path, content: 'my draft', expectedRevision: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }),
    )
    expect(onNotePersisted).not.toHaveBeenCalled()
    expect(updateVaultContent).not.toHaveBeenCalled()
  })

  it('retains a newer edit typed while an explicitly confirmed stale recovery is reading', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const path = '/vault/note.md'
    const base = { content: 'old', rejected: true }
    let finish!: (value: string) => void
    const read = new Promise<string>(resolve => { finish = resolve })
    vi.mocked(invoke).mockImplementation(async command => {
      if (command === 'get_note_content') return read
      throw new Error('stale')
    })
    const { result } = renderHook(() => useEditorSave({ updateVaultContent, setTabs, setToastMessage, getDocumentBase: () => base }))
    act(() => result.current.handleContentChange(path, 'first draft'))
    const confirm = await result.current.prepareDraftRecovery({ path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true })
    expect(confirm).not.toBeNull()
    const recovery = confirm!()
    act(() => result.current.handleContentChange(path, 'later draft'))
    finish('external')
    await expect(recovery).resolves.toBe(false)
    expect(result.current.hasPendingForPath(path)).toBe(true)
    await expect(result.current.savePendingForPath(path)).rejects.toThrow('stale')
  })

  it('orders distinct drafts even while the first path resolution is paused', async () => {
    let release!: (value: string) => void
    const firstResolution = new Promise<string>(resolve => { release = resolve })
    const path = '/vault/note.md'
    const resolvePathBeforeSave = vi.fn().mockReturnValueOnce(firstResolution).mockResolvedValue(path)
    const { result } = renderHook(() => useEditorSave({ updateVaultContent, setTabs, setToastMessage, resolvePathBeforeSave }))
    act(() => result.current.handleContentChange(path, 'first'))
    const first = result.current.savePendingForPath(path)
    act(() => result.current.handleContentChange(path, 'second'))
    const second = result.current.savePendingForPath(path)
    await act(async () => { await Promise.resolve() })
    release(path)
    await act(async () => { await Promise.all([first, second]) })
    expect(mockInvokeFn.mock.calls.map(([, args]) => args?.content)).toEqual(['first', 'second'])
  })

  it('finishes the latest draft before releasing a path-specific navigation flush', async () => {
    let release!: () => void
    const firstWrite = new Promise<void>(resolve => { release = resolve })
    mockInvokeFn.mockReturnValueOnce(firstWrite).mockResolvedValue(undefined)
    const { result } = renderSaveHook()
    const path = '/vault/note.md'
    act(() => result.current.handleContentChange(path, 'first'))
    const flush = result.current.savePendingForPath(path)
    await act(async () => { await Promise.resolve() })
    act(() => result.current.handleContentChange(path, 'second'))
    release()
    await act(async () => { await expect(flush).resolves.toBe(true) })
    expect(mockInvokeFn.mock.calls.map(([, args]) => args?.content)).toEqual(['first', 'second'])
  })

  it('calls onAfterSave callback after successful save', async () => {
    const cb = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onAfterSave: cb })
    )

    act(() => {
      result.current.handleContentChange('/test/note.md', 'new content')
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(cb).toHaveBeenCalled()
  })

  it('calls onAfterSave even when nothing is pending (e.g. after rename)', async () => {
    const onAfterSave = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onAfterSave })
    )

    // No content buffered — simulate Cmd+S after a rename that already flushed pending
    await act(async () => {
      await result.current.handleSave()
    })

    expect(setToastMessage).toHaveBeenCalledWith('Nothing to save')
    expect(onAfterSave).toHaveBeenCalledOnce()
  })

  it('does not call onAfterSave when save fails', async () => {
    mockInvokeFn.mockRejectedValueOnce(new Error('Disk full'))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cb = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onAfterSave: cb })
    )

    act(() => {
      result.current.handleContentChange('/test/note.md', 'content')
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(cb).not.toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('handleContentChange buffers the latest content', () => {
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange('/test/note.md', 'v1')
      result.current.handleContentChange('/test/note.md', 'v2')
    })

    // The ref should hold the latest value — verified via save
    // (We'll check via the next handleSave call)
  })

  it('handleContentChange syncs content to tab state immediately', () => {
    const { result } = renderSaveHook()

    act(() => {
      result.current.handleContentChange('/test/note.md', '---\ntitle: T\n---\n\n# T\n\nLive edits')
    })

    // setTabs must be called on every content change (not just on save)
    // so that consumers like the AI panel see current editor content
    expect(setTabs).toHaveBeenCalled()
    const updater = setTabs.mock.calls[0][0]
    const tabs = [{ entry: { path: '/test/note.md' }, content: 'stale' }]
    const updated = updater(tabs)
    expect(updated[0].content).toBe('---\ntitle: T\n---\n\n# T\n\nLive edits')
  })

  it('does not replace current tab state again when saving content already synced from editor changes', async () => {
    const { result } = renderSaveHook()
    const path = '/test/note.md'
    const content = '---\ntitle: T\n---\n\n# T\n\nLive edits'

    act(() => {
      result.current.handleContentChange(path, content)
    })

    const liveUpdater = setTabs.mock.calls.at(-1)?.[0]
    const initialTabs = [{ entry: { path }, content: 'stale' }]
    const currentTabs = liveUpdater(initialTabs)

    await act(async () => {
      await result.current.savePendingForPath(path)
    })

    const saveUpdater = setTabs.mock.calls.at(-1)?.[0]
    expect(saveUpdater(currentTabs)).toBe(currentTabs)
    expect(updateVaultContent).toHaveBeenCalledWith(path, content)
  })

  it('save updates tab content with edited body, not original (regression)', async () => {
    const { result } = renderSaveHook()

    // Simulate: user opens note, edits body, presses Cmd+S
    const original = '---\ntitle: My Note\n---\n\n# My Note\n\nOriginal body'
    const edited = '---\ntitle: My Note\n---\n\n# My Note\n\nEdited body with changes'

    act(() => {
      result.current.handleContentChange('/vault/note.md', edited)
    })

    await act(async () => {
      await result.current.handleSave()
    })

    // The save must persist the EDITED content, not the original
    expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
      path: '/vault/note.md',
      content: edited,
    })

    // Tab content must be updated with the saved (edited) content
    expect(setTabs).toHaveBeenCalled()
    const tabUpdater = setTabs.mock.calls[0][0]
    const fakeTabs = [{ entry: { path: '/vault/note.md' }, content: original }]
    const updatedTabs = tabUpdater(fakeTabs)
    expect(updatedTabs[0].content).toBe(edited)

    // Vault in-memory state must also reflect the edit
    expect(updateVaultContent).toHaveBeenCalledWith('/vault/note.md', edited)
  })

  it('calls onNotePersisted with path and content after saving pending content', async () => {
    const onNotePersisted = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onNotePersisted })
    )

    act(() => {
      result.current.handleContentChange('/vault/theme/default.md', '---\nbackground: "#FFD700"\n---\n')
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(onNotePersisted).toHaveBeenCalledWith(
      '/vault/theme/default.md',
      '---\nbackground: "#FFD700"\n---\n',
    )
  })

  it('calls onNotePersisted for unsaved fallback when no pending content', async () => {
    const onNotePersisted = vi.fn()
    const { result } = renderHook(() =>
      useEditorSave({ updateVaultContent, setTabs, setToastMessage, onNotePersisted })
    )

    // No handleContentChange — simulate Cmd+S on a newly created unsaved note
    await act(async () => {
      await result.current.handleSave({ path: '/vault/theme/default.md', content: '---\nbackground: "#FF0000"\n---\n' })
    })

    expect(onNotePersisted).toHaveBeenCalledWith(
      '/vault/theme/default.md',
      '---\nbackground: "#FF0000"\n---\n',
    )
  })

  describe('auto-save debounce', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('waits for a longer idle window so slower typing does not save mid-keystream', async () => {
      const lowEndTypingIntervalMs = 900
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'draft 1') })
      await act(async () => { vi.advanceTimersByTime(lowEndTypingIntervalMs) })
      expect(mockInvokeFn).not.toHaveBeenCalled()

      act(() => { result.current.handleContentChange('/test/note.md', 'draft 2') })
      await act(async () => { vi.advanceTimersByTime(lowEndTypingIntervalMs) })
      expect(mockInvokeFn).not.toHaveBeenCalled()

      await act(async () => {
        vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS - lowEndTypingIntervalMs)
      })

      expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
        path: '/test/note.md',
        content: 'draft 2',
      })
    })

    it('keeps newer pending content when an earlier slow auto-save resolves during typing', async () => {
      let resolveFirstSave!: () => void
      const firstSave = new Promise<void>((resolve) => { resolveFirstSave = resolve })
      mockInvokeFn
        .mockImplementationOnce(() => firstSave)
        .mockResolvedValue(undefined)
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'draft 1') })
      await act(async () => {
        vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS)
        await Promise.resolve()
      })
      expect(mockInvokeFn).toHaveBeenCalledTimes(1)

      act(() => { result.current.handleContentChange('/test/note.md', 'draft 2') })
      await act(async () => {
        resolveFirstSave()
        await firstSave
        await Promise.resolve()
      })

      expect(updateVaultContent).not.toHaveBeenCalledWith('/test/note.md', 'draft 1')

      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })

      expect(mockInvokeFn).toHaveBeenCalledTimes(2)
      expect(mockInvokeFn).toHaveBeenLastCalledWith('save_note_content', {
        path: '/test/note.md',
        content: 'draft 2',
      })
    })

    it('auto-saves after the idle debounce following the last content change', async () => {
      const onNotePersisted = vi.fn()
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage, onNotePersisted })
      )

      act(() => {
        result.current.handleContentChange('/test/note.md', 'auto-saved content')
      })

      // Not saved yet
      expect(mockInvokeFn).not.toHaveBeenCalled()

      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })

      expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
        path: '/test/note.md',
        content: 'auto-saved content',
      })
      expect(onNotePersisted).toHaveBeenCalledWith('/test/note.md', 'auto-saved content')
    })

    it('resets debounce timer on each content change', async () => {
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'v1') })

      const almostIdleMs = AUTO_SAVE_DEBOUNCE_MS - 100
      await act(async () => { vi.advanceTimersByTime(almostIdleMs) })
      expect(mockInvokeFn).not.toHaveBeenCalled()

      // New edit resets timer
      act(() => { result.current.handleContentChange('/test/note.md', 'v2') })

      await act(async () => { vi.advanceTimersByTime(almostIdleMs) })
      expect(mockInvokeFn).not.toHaveBeenCalled()

      await act(async () => { vi.advanceTimersByTime(100) })
      expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
        path: '/test/note.md',
        content: 'v2',
      })
    })

    it('auto-save does not show toast', async () => {
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'content') })
      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })

      expect(setToastMessage).not.toHaveBeenCalled()
    })

    it('auto-save reports invalid path failures and leaves content retryable', async () => {
      const path = 'C:\\Users\\@raflymln\\notes\\untitled-note-1777236475.md'
      mockInvokeFn.mockRejectedValueOnce(new Error('The filename, directory name, or volume label syntax is incorrect. (os error 123)'))
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange(path, 'draft from auto-save') })
      await act(async () => { await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS) })

      expect(setToastMessage).toHaveBeenCalledWith(
        'Save failed: The note path is invalid on this platform. Rename the note or move it to a valid folder, then try again.',
      )
      expect(updateVaultContent).not.toHaveBeenCalled()

      await act(async () => { await result.current.handleSave() })

      expect(mockInvokeFn).toHaveBeenLastCalledWith('save_note_content', {
        path,
        content: 'draft from auto-save',
      })
      expect(updateVaultContent).toHaveBeenCalledWith(path, 'draft from auto-save')
      consoleSpy.mockRestore()
    })

    it('Cmd+S cancels pending auto-save and saves immediately', async () => {
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'content') })

      // Cmd+S before debounce fires
      await act(async () => { await result.current.handleSave() })

      expect(mockInvokeFn).toHaveBeenCalledTimes(1)
      expect(setToastMessage).toHaveBeenCalledWith('Saved')

      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })
      expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    })

    it('auto-save calls onAfterSave', async () => {
      const onAfterSave = vi.fn()
      const { result } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage, onAfterSave })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'content') })
      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })

      expect(onAfterSave).toHaveBeenCalled()
    })

    it('clears auto-save timer on unmount', async () => {
      const { result, unmount } = renderHook(() =>
        useEditorSave({ updateVaultContent, setTabs, setToastMessage })
      )

      act(() => { result.current.handleContentChange('/test/note.md', 'content') })
      unmount()

      await act(async () => { vi.advanceTimersByTime(AUTO_SAVE_DEBOUNCE_MS) })
      // Should not save after unmount
      expect(mockInvokeFn).not.toHaveBeenCalled()
    })
  })

  describe('native autosave contention', () => {
    const path = '/vault/note.md'
    const originalRevision = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    let base: { content: string; revision: string; vaultPath: string; rejected?: boolean }
    let displayed: typeof base
    let onNotePersisted: Mock
    let onContentConfirmed: Mock
    let onAfterSave: Mock
    const native = vi.mocked(invoke)

    beforeEach(() => {
      vi.useFakeTimers()
      vi.mocked(isTauri).mockReturnValue(true)
      native.mockReset().mockResolvedValue(undefined)
      base = { content: 'abc', revision: originalRevision, vaultPath: '/vault' }
      displayed = base
      onNotePersisted = vi.fn()
      onContentConfirmed = vi.fn()
      onAfterSave = vi.fn()
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.useRealTimers()
      vi.mocked(console.error).mockRestore()
    })

    function renderNativeSave(config: Partial<Parameters<typeof useEditorSave>[0]> = {}) {
      return renderHook(({ scope }) => useEditorSave({
        updateVaultContent, setTabs, setToastMessage, onNotePersisted, onContentConfirmed,
        onAfterSave, getDocumentBase: () => displayed, persistenceScope: scope,
        ...config,
      }), { initialProps: { scope: '/vault' } })
    }

    function advance(ms: number) {
      return act(async () => { await vi.advanceTimersByTimeAsync(ms) })
    }

    it('retries after 250ms using the unchanged confirmed revision despite a watcher refresh', async () => {
      native.mockRejectedValueOnce('busy')
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      expect(result.current.hasPendingForPath(path)).toBe(true)
      expect(onContentConfirmed).not.toHaveBeenCalled()
      expect(base).toMatchObject({ content: 'abc', revision: originalRevision })
      displayed = { ...base, content: 'watcher content', revision: 'different revision' }
      await advance(249)
      expect(native).toHaveBeenCalledTimes(1)
      await advance(1)
      const request = { path, content: 'draft', expectedRevision: originalRevision, vaultPath: '/vault' }
      expect(native.mock.calls).toEqual(Array(2).fill(['save_note_content', request]))
      expect(onContentConfirmed).toHaveBeenCalledExactlyOnceWith(path, 'draft')
      expect(onNotePersisted).toHaveBeenCalledExactlyOnceWith(path, 'draft')
      expect(onAfterSave).toHaveBeenCalledTimes(1)
      expect(result.current.hasPendingForPath(path)).toBe(false)
      expect(setToastMessage).not.toHaveBeenCalled()
    })

    it('keeps a saved View draft when the same logical alias starts pointing to ordinary YAML', async () => {
      const alias = '/vault/alias/projects.yml'
      let pointsToSavedView = true
      let ordinaryYaml = 'name: ordinary yaml'
      native.mockImplementation(async (command, args) => {
        if (command === 'is_saved_view_file') return pointsToSavedView
        const request = args as { expectedRevision?: string; content: string }
        if (pointsToSavedView) throw 'busy'
        if (request.expectedRevision !== undefined) throw 'ineligible'
        ordinaryYaml = request.content
      })
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(alias, 'name: draft view'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      pointsToSavedView = false
      await advance(250)
      await advance(20_000)
      expect(ordinaryYaml).toBe('name: ordinary yaml')
      expect(result.current.hasPendingForPath(alias)).toBe(true)
      expect(onContentConfirmed).not.toHaveBeenCalled()
      expect(onNotePersisted).not.toHaveBeenCalled()
      const writeCalls = native.mock.calls.filter(([command]) => command === 'save_note_content')
      expect(writeCalls).toHaveLength(2)
      expect(writeCalls[0][1]).toMatchObject({ path: alias, expectedRevision: originalRevision })
      expect(writeCalls[1][1]).toEqual(writeCalls[0][1])
    })

    it('stops after all five delays, keeps the draft and shows one localized save-again message', async () => {
      native.mockRejectedValue('busy')
      const { result } = renderNativeSave({ locale: 'pt-BR' })
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      expect(native).toHaveBeenCalledTimes(1)
      for (const [index, delay] of [250, 500, 1_000, 2_000, 4_000].entries()) {
        await advance(delay - 1)
        expect(native).toHaveBeenCalledTimes(index + 1)
        expect(setToastMessage).not.toHaveBeenCalled()
        await advance(1)
        expect(native).toHaveBeenCalledTimes(index + 2)
      }
      await advance(20_000)
      expect(native).toHaveBeenCalledTimes(6)
      expect(base).toMatchObject({ content: 'abc', revision: originalRevision })
      expect(onNotePersisted).not.toHaveBeenCalled()
      expect(result.current.hasPendingForPath(path)).toBe(true)
      expect(setToastMessage).toHaveBeenCalledExactlyOnceWith('O cofre está ocupado. Aguarde um momento e salve novamente.')
      native.mockResolvedValueOnce(undefined)
      await act(async () => { expect(await result.current.handleSave()).toBe(true) })
      expect(native).toHaveBeenLastCalledWith('save_note_content', {
        path, content: 'draft', vaultPath: '/vault', expectedRevision: originalRevision,
      })
    })

    it.each(['stale', 'missing', 'git_conflict', 'read_only', 'ineligible', 'unavailable', 'io', 'file busy', new Error('busy')])(
      'stops on %s even after an earlier busy response',
      async failure => {
        native.mockRejectedValueOnce('busy').mockRejectedValueOnce(failure)
        const { result } = renderNativeSave()
        act(() => result.current.handleContentChange(path, 'draft'))
        await advance(AUTO_SAVE_DEBOUNCE_MS + 250)
        await advance(20_000)
        expect(native).toHaveBeenCalledTimes(2)
        expect(setToastMessage).toHaveBeenCalledTimes(1)
        expect(result.current.hasPendingForPath(path)).toBe(true)
        expect(onNotePersisted).not.toHaveBeenCalled()
      },
    )

    it('does not re-arm for the mock backend', async () => {
      vi.mocked(isTauri).mockReturnValue(false)
      mockInvokeFn.mockRejectedValueOnce('busy')
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS + 20_000)
      expect(mockInvokeFn).toHaveBeenCalledTimes(1)
      expect(result.current.hasPendingForPath(path)).toBe(true)
    })

    it.each(['busy', 'io'])('leaves the new debounce alone when the superseded write returns %s', async failure => {
      let reject!: (reason: string) => void
      native.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'old draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      act(() => result.current.handleContentChange(path, 'new draft'))
      reject(failure)
      await advance(AUTO_SAVE_DEBOUNCE_MS - 1)
      expect(native).toHaveBeenCalledTimes(1)
      expect(setToastMessage).not.toHaveBeenCalled()
      await advance(1)
      const request = { path, content: 'new draft', expectedRevision: originalRevision, vaultPath: '/vault' }
      expect(native).toHaveBeenLastCalledWith('save_note_content', request)
      expect(native).toHaveBeenCalledTimes(2)
      expect(onNotePersisted).toHaveBeenCalledExactlyOnceWith(path, 'new draft')
    })

    it.each(['edit', 'scope change', 'rename', 'recovery', 'unmount'] as const)(
      'cancels the queued retry on %s',
      async change => {
        let activePath = path
        native.mockRejectedValueOnce('busy')
        const { result, rerender, unmount } = renderNativeSave({ resolvePath: () => activePath })
        act(() => result.current.handleContentChange(path, 'draft'))
        await advance(AUTO_SAVE_DEBOUNCE_MS)
        expect(setToastMessage).not.toHaveBeenCalled()
        switch (change) {
          case 'edit':
            act(() => result.current.handleContentChange(path, 'replacement'))
            break
          case 'scope change':
            rerender({ scope: '/other-vault' })
            break
          case 'rename':
            activePath = '/vault/renamed.md'
            break
          case 'recovery': {
            base.rejected = true
            native.mockResolvedValueOnce('recovered from disk')
            const confirm = await result.current.prepareDraftRecovery({
              path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true,
            })
            await expect(confirm!()).resolves.toBe(true)
            expect(result.current.hasPendingForPath(path)).toBe(false)
            break
          }
          case 'unmount':
            unmount()
            break
        }
        await advance(250)
        expect(native.mock.calls.filter(([cmd]) => cmd === 'save_note_content')).toHaveLength(1)
        if (change === 'edit') {
          await advance(AUTO_SAVE_DEBOUNCE_MS - 250)
          expect(native).toHaveBeenLastCalledWith('save_note_content', expect.objectContaining({ content: 'replacement' }))
        }
      },
    )

    it.each(['busy', 'stale'])('ignores timer feedback when %s arrives after unmount', async failure => {
      let reject!: (reason: string) => void
      native.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
      const { result, unmount } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      unmount()
      reject(failure)
      await advance(20_000)
      expect(native).toHaveBeenCalledTimes(1)
      expect(setToastMessage).not.toHaveBeenCalled()
    })

    it('stops a retry superseded while resolving the path for persistence', async () => {
      let resolveRetry!: (value: string) => void
      const resolvePathBeforeSave = vi.fn().mockResolvedValueOnce(path)
        .mockImplementationOnce(() => new Promise<string>(resolve => { resolveRetry = resolve }))
        .mockResolvedValue(path)
      native.mockRejectedValueOnce('busy')
      const { result } = renderNativeSave({ resolvePathBeforeSave })
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS + 250)
      expect(resolvePathBeforeSave).toHaveBeenCalledTimes(2)
      act(() => result.current.handleContentChange(path, 'replacement'))
      resolveRetry(path)
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      expect(native.mock.calls.map(([, args]) => args?.content)).toEqual(['draft', 'replacement'])
    })

    it('ignores a non-busy error from an in-flight retry after confirmed recovery', async () => {
      const retry = Promise.withResolvers<void>()
      native.mockRejectedValueOnce('busy').mockReturnValueOnce(retry.promise)
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS + 250)
      expect(native).toHaveBeenCalledTimes(2)
      base.rejected = true
      native.mockResolvedValueOnce('recovered')
      const confirm = await result.current.prepareDraftRecovery({
        path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true,
      })
      await expect(confirm!()).resolves.toBe(true)
      retry.reject('io')
      await advance(0)
      expect(setToastMessage).not.toHaveBeenCalled()
      expect(result.current.hasPendingForPath(path)).toBe(false)
    })

    it('keeps a prepared recovery valid when the editor delivers the same draft again', async () => {
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      base.rejected = true
      native.mockResolvedValueOnce('from disk')
      const confirm = await result.current.prepareDraftRecovery({
        path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true,
      })
      act(() => result.current.handleContentChange(path, 'draft'))
      await expect(confirm!()).resolves.toBe(true)
      expect(result.current.hasPendingForPath(path)).toBe(false)
    })

    it('still drops a prepared recovery when the draft really changes', async () => {
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      base.rejected = true
      const confirm = await result.current.prepareDraftRecovery({
        path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true,
      })
      act(() => result.current.handleContentChange(path, 'newer draft'))
      await expect(confirm!()).resolves.toBe(false)
      expect(result.current.hasPendingForPath(path)).toBe(true)
    })

    it('cancels the retry while confirmed recovery is reading the disk', async () => {
      let finish!: (value: string) => void
      native.mockRejectedValueOnce('busy')
        .mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      base.rejected = true
      const confirm = await result.current.prepareDraftRecovery({
        path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true,
      })
      const recovered = confirm!()
      await advance(250)
      expect(native.mock.calls.map(([cmd]) => cmd)).toEqual(['save_note_content', 'get_note_content'])
      finish('recovered from disk')
      await expect(recovered).resolves.toBe(true)
      expect(result.current.hasPendingForPath(path)).toBe(false)
    })

    it('does not rebase a retry waiting behind a confirmation in the same document lane', async () => {
      let finish!: () => void
      native.mockRejectedValueOnce('busy')
        .mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))
      const onBeforePersist = vi.fn()
      const { result } = renderNativeSave({ onBeforePersist })
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      const otherSave = persistContent(path, 'confirmed elsewhere in this renderer', base)
      await advance(250)
      expect(onBeforePersist).toHaveBeenCalledTimes(2)
      expect(native).toHaveBeenCalledTimes(2)
      finish()
      await otherSave
      await advance(20_000)
      expect(native.mock.calls.map(([, args]) => args?.content)).toEqual(['draft', 'confirmed elsewhere in this renderer'])
      expect(result.current.hasPendingForPath(path)).toBe(true)
    })

    it('keeps a manual flush usable while an obsolete retry is resolving', async () => {
      let resume!: (value: string) => void
      const resolvePathBeforeSave = vi.fn().mockResolvedValueOnce(path)
        .mockImplementationOnce(() => new Promise<string>(resolve => { resume = resolve }))
        .mockResolvedValue(path)
      native.mockRejectedValueOnce('busy')
      const { result } = renderNativeSave({ resolvePathBeforeSave })
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS + 250)
      const save = result.current.savePendingForPath(path)
      resume(path)
      await expect(save).resolves.toBe(true)
      await advance(20_000)
      expect(native).toHaveBeenCalledTimes(2)
      expect(result.current.hasPendingForPath(path)).toBe(false)
      expect(onNotePersisted).toHaveBeenCalledExactlyOnceWith(path, 'draft')
    })

    it('does not re-arm after a manual save refuses a scheduled retry', async () => {
      native.mockRejectedValue('busy')
      const { result } = renderNativeSave()
      act(() => result.current.handleContentChange(path, 'draft'))
      await advance(AUTO_SAVE_DEBOUNCE_MS)
      await act(async () => { expect(await result.current.handleSave()).toBe(false) })
      await advance(20_000)
      expect(native).toHaveBeenCalledTimes(2)
      expect(result.current.hasPendingForPath(path)).toBe(true)
    })
  })

  it('successive edits and saves persist each version correctly', async () => {
    const { result } = renderSaveHook()

    // First edit + save
    act(() => {
      result.current.handleContentChange('/vault/note.md', 'version 1')
    })
    await act(async () => {
      await result.current.handleSave()
    })
    expect(mockInvokeFn).toHaveBeenLastCalledWith('save_note_content', {
      path: '/vault/note.md',
      content: 'version 1',
    })

    // Second edit + save — must NOT revert to version 1
    act(() => {
      result.current.handleContentChange('/vault/note.md', 'version 2')
    })
    await act(async () => {
      await result.current.handleSave()
    })
    expect(mockInvokeFn).toHaveBeenLastCalledWith('save_note_content', {
      path: '/vault/note.md',
      content: 'version 2',
    })
  })
})

it('offers stale draft recovery for a bound directory alias of a saved View', async () => {
  vi.mocked(isTauri).mockReturnValue(true)
  const path = '/vault/boards/status.yml'
  const base = { content: 'original', rejected: true, vaultPath: '/vault' }
  vi.mocked(invoke).mockImplementation(async command => command === 'is_saved_view_file' ? true : 'disk')
  const setTabs = vi.fn()
  const { result } = renderHook(() => useEditorSave({ updateVaultContent: vi.fn(), setTabs, setToastMessage: vi.fn(), getDocumentBase: () => base }))
  const confirm = await result.current.prepareDraftRecovery({ path, vaultPath: '/vault', flushBuffers: vi.fn(), isActive: () => true })
  expect(confirm).toBeTypeOf('function')
  expect(setTabs).not.toHaveBeenCalled()
  await expect(confirm!()).resolves.toBe(true)
  expect(setTabs).toHaveBeenCalledOnce()
})
