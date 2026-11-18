import { expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import { cacheNoteContent, clearPrefetchCache, useTabManagement } from './useTabManagement'
import { createDeferred, makeEntry } from './useTabManagement.test-utils'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri', () => ({ isTauri: vi.fn(), mockInvoke: vi.fn() }))

it.each([false, true])('navigates after a clean rerender unless a new edit arrives during the next read (%s)', async newEdit => {
  vi.mocked(isTauri).mockReturnValue(false)
  clearPrefetchCache()
  vi.mocked(mockInvoke).mockReset()
  const saving = createDeferred<void>()
  const reading = createDeferred<string>()
  const a = makeEntry({ path: '/vault/a.md' })
  const b = makeEntry({ path: '/vault/b.md' })
  const dirty = new Set([a.path])
  const { result, rerender } = renderHook(({ unsaved }) => useTabManagement({
    hasUnsavedChanges: path => unsaved.has(path),
    beforeNavigate: () => saving.promise,
  }), { initialProps: { unsaved: dirty } })
  act(() => result.current.openTabWithContent(a, 'initial'))
  vi.mocked(mockInvoke).mockReturnValueOnce(reading.promise)
  let switching!: Promise<void>
  act(() => { switching = result.current.handleSelectNote(b) })
  rerender({ unsaved: new Set() })
  await act(async () => { saving.resolve(); await Promise.resolve() })
  expect(mockInvoke).toHaveBeenCalledWith('get_note_content', expect.objectContaining({ path: b.path }))
  if (newEdit) rerender({ unsaved: new Set([a.path]) })
  await act(async () => { reading.resolve('target'); await switching })
  expect(result.current.activeTabPath).toBe(newEdit ? a.path : b.path)
})

it('revalidates a cached directory alias and installs the disk content as its native editor base', async () => {
  clearPrefetchCache()
  vi.mocked(isTauri).mockReturnValue(true)
  const entry = makeEntry({ path: '/vault/boards/status.yml', filename: 'status.yml' })
  cacheNoteContent(entry.path, 'old', entry)
  vi.mocked(invoke).mockImplementation(async command => command === 'validate_note_content' ? false : 'disk')
  const { result } = renderHook(() => useTabManagement({ vaultPath: '/vault' }))
  await act(() => result.current.handleSelectNote(entry))
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('validate_note_content', expect.objectContaining({ path: entry.path, content: 'old' }))
  expect(result.current.tabs[0]).toMatchObject({ content: 'disk', base: { content: 'disk', vaultPath: '/vault' } })
})
