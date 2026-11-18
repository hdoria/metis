import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri'
import type { VaultBackendKind } from '../lib/vaultBackend/types'
import { useGuardedSavedViewKanban } from './useGuardedSavedViewKanban'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri', () => ({ isTauri: vi.fn() }))
beforeEach(() => { vi.resetAllMocks(); vi.mocked(isTauri).mockReturnValue(true) })

it.each([false, undefined, null, 'true', 1, { supported: true }])('rejects a non-true result %j', async value => {
  vi.mocked(invoke).mockResolvedValue(value)
  const { result } = renderHook(() => useGuardedSavedViewKanban('tauri'))
  await act(async () => {})
  expect(invoke).toHaveBeenCalledExactlyOnceWith('supports_guarded_saved_view_kanban')
  expect(result.current).toBe(false)
})

it.each(['async', 'sync'])('handles a missing command or %s transport failure', async kind => {
  if (kind === 'async') vi.mocked(invoke).mockRejectedValue(new Error('missing command'))
  else vi.mocked(invoke).mockImplementation(() => { throw new Error('transport') })
  const { result } = renderHook(() => useGuardedSavedViewKanban('tauri'))
  await act(async () => {})
  expect(result.current).toBe(false)
})

it('requires a selected native backend and an available native bridge', async () => {
  vi.mocked(invoke).mockResolvedValue(true)
  const { result, rerender } = renderHook((backend: VaultBackendKind) => useGuardedSavedViewKanban(backend), { initialProps: 'mock' as VaultBackendKind })
  rerender('remote')
  vi.mocked(isTauri).mockReturnValue(false)
  rerender('tauri')
  expect(invoke).not.toHaveBeenCalled()
  vi.mocked(isTauri).mockReturnValue(true)
  rerender('tauri')
  await waitFor(() => expect(result.current).toBe(true))
  rerender('remote')
  expect(result.current).toBe(false)
  vi.mocked(invoke).mockImplementation(() => new Promise(() => {}))
  rerender('tauri')
  expect(result.current).toBe(false)
})

it('discards native completion after switching backend or unmounting', async () => {
  let answer!: (v: boolean) => void
  vi.mocked(invoke).mockImplementation(() => new Promise(resolve => { answer = resolve }))
  const { result, rerender, unmount } = renderHook((backend: VaultBackendKind) => useGuardedSavedViewKanban(backend), { initialProps: 'tauri' as VaultBackendKind })
  expect(result.current).toBe(false)
  rerender('remote')
  await act(async () => answer(true))
  expect(result.current).toBe(false)
  rerender('tauri')
  unmount()
  await act(async () => answer(true))
  expect(result.current).toBe(false)
})
