import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultOption } from '../components/status-bar/types'
import type { VaultEntry } from '../types'
import { useVaultLoader } from './useVaultLoader'

const backendInvokeFn = vi.fn()
let mockIsTauri = true
const ACTIVE_VAULT_PATH = '/sumi'
const EMPTY_ARRAY_COMMANDS = new Set(['get_modified_files', 'list_vault_folders', 'list_views'])

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => backendInvokeFn(...args),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (command: string, args?: Record<string, unknown>) => backendInvokeFn(command, args),
}))

function makeEntry(): VaultEntry {
  return {
    path: `${ACTIVE_VAULT_PATH}/note/recovered.md`,
    filename: 'recovered.md',
    title: 'Recovered',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: 'Active',
    archived: false,
    modifiedAt: 1,
    createdAt: 1,
    fileSize: 100,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
  }
}

function makeReconciledEntry(): VaultEntry {
  return { ...makeEntry(), title: 'Reconciled' }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((next) => { resolve = next })
  return { promise, resolve }
}

function commandPath(args?: Record<string, unknown>): string {
  return typeof args?.path === 'string' ? args.path : ''
}

function buildUpgradeStartupMock() {
  let activeLists = 0
  let activeReloads = 0

  return {
    activeListCount: () => activeLists,
    activeReloadCount: () => activeReloads,
    invoke: (command: string, args?: Record<string, unknown>) => {
      if (command === 'list_vault') {
        if (commandPath(args) !== ACTIVE_VAULT_PATH) return Promise.resolve([])
        activeLists += 1
        return Promise.resolve([])
      }
      if (command === 'reload_vault') {
        if (commandPath(args) !== ACTIVE_VAULT_PATH) return Promise.resolve([])
        activeReloads += 1
        return Promise.resolve(activeReloads === 1 ? [] : [makeEntry()])
      }
      if (EMPTY_ARRAY_COMMANDS.has(command)) return Promise.resolve([])
      return Promise.resolve(null)
    },
  }
}

describe('useVaultLoader startup recovery', () => {
  beforeEach(() => {
    mockIsTauri = true
    backendInvokeFn.mockReset()
  })

  it('reloads the active workspace only after an empty cached startup scan', async () => {
    const sumi: VaultOption = { label: 'Sumi', path: ACTIVE_VAULT_PATH, available: true, mounted: true }
    const startupMock = buildUpgradeStartupMock()
    backendInvokeFn.mockImplementation(startupMock.invoke)

    const { result, rerender } = renderHook(
      ({ vaults }: { vaults?: VaultOption[] }) => useVaultLoader(ACTIVE_VAULT_PATH, vaults, ACTIVE_VAULT_PATH, vaults),
      { initialProps: { vaults: undefined } },
    )

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(result.current.entries).toEqual([])

    rerender({ vaults: [sumi] })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])
    })
    expect(startupMock.activeListCount()).toBeGreaterThanOrEqual(2)
    expect(startupMock.activeReloadCount()).toBeGreaterThanOrEqual(2)
  })

  it('retries an empty active workspace when persisted metadata is ready before startup', async () => {
    const sumi: VaultOption = { label: 'Sumi', path: ACTIVE_VAULT_PATH, available: true, mounted: true }
    const vaults = [sumi]
    const startupMock = buildUpgradeStartupMock()
    backendInvokeFn.mockImplementation(startupMock.invoke)

    const { result } = renderHook(() => (
      useVaultLoader(ACTIVE_VAULT_PATH, vaults, ACTIVE_VAULT_PATH, vaults)
    ))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])
    })
    expect(startupMock.activeReloadCount()).toBeGreaterThanOrEqual(2)
  })

  it.each(['scan', 'reconciliation'])('keeps the later full publication when an older startup %s completes', async source => {
    const initial = createDeferred<VaultEntry[]>()
    backendInvokeFn.mockImplementation((command: string) => {
      if (command === 'read_vault_snapshot') return Promise.resolve(source === 'scan' ? null : [makeEntry()])
      if (command === 'list_vault') return initial.promise
      if (command === 'reload_vault') return Promise.resolve([makeReconciledEntry()])
      return Promise.resolve([])
    })
    const onReloadConfirmed = vi.fn()
    const { result } = renderHook(() => useVaultLoader(ACTIVE_VAULT_PATH, undefined, undefined, undefined, { onReloadConfirmed }))
    await waitFor(() => expect(backendInvokeFn).toHaveBeenCalledWith('list_vault', { path: ACTIVE_VAULT_PATH }))
    await act(async () => { await result.current.reloadVault() })
    expect(result.current.entryMembershipReady).toBe(true)
    await act(async () => { initial.resolve([]); await initial.promise })
    expect(result.current.entries.map(entry => entry.title)).toEqual(['Reconciled'])
    expect(result.current.isLoading).toBe(false)
    expect(onReloadConfirmed).toHaveBeenCalledOnce()
  })

  it('makes the active vault usable from a snapshot before reconciliation finishes', async () => {
    const reconciliation = createDeferred<VaultEntry[]>()
    backendInvokeFn.mockImplementation((command: string) => {
      if (command === 'read_vault_snapshot') return Promise.resolve([makeEntry()])
      if (command === 'list_vault') return reconciliation.promise
      if (EMPTY_ARRAY_COMMANDS.has(command)) return Promise.resolve([])
      return Promise.resolve(null)
    })

    const { result } = renderHook(() => useVaultLoader(ACTIVE_VAULT_PATH))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])

    expect(result.current.entryMembershipReady).toBe(false)
    reconciliation.resolve([makeReconciledEntry()])
    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Reconciled'])
      expect(result.current.entryMembershipReady).toBe(true)
    })
  })
})
