import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultEntry } from '../types'
import { useVaultLoader } from './useVaultLoader'

const backendInvokeFn = vi.fn()
let mockIsTauri = true

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => backendInvokeFn(...args),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (command: string, args?: Record<string, unknown>) => backendInvokeFn(command, args),
}))

function makeEntry(path: string, title: string): VaultEntry {
  return {
    path,
    filename: path.split('/').pop() ?? 'note.md',
    title,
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

function commandKey(command: string, args?: Record<string, unknown>): string {
  return `${command}:${typeof args?.path === 'string' ? args.path : ''}`
}

describe('useVaultLoader empty cache recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsTauri = true
  })

  it('keeps mounted workspace entries visible while a newly active empty workspace loads', async () => {
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const clients = { label: 'Clients', path: '/clients', alias: 'clients', available: true, mounted: true }
    const commandResults = new Map<string, unknown>([
      ['reload_vault:/sumi', [makeEntry('/sumi/note/hello.md', 'Sumi Hello')]],
      ['reload_vault:/clients', []],
      ['list_vault:/clients', []],
      ['get_modified_files:', []],
      ['list_vault_folders:', []],
      ['list_views:', []],
    ])

    backendInvokeFn.mockImplementation((command: string, args?: Record<string, unknown>) => {
      return Promise.resolve(commandResults.get(commandKey(command, args)) ?? null)
    })

    const { result, rerender } = renderHook(
      ({ activePath, vaults }) => useVaultLoader(activePath, vaults, activePath, vaults),
      { initialProps: { activePath: '/sumi', vaults: [sumi] } },
    )

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Sumi Hello'])
    })

    rerender({ activePath: '/clients', vaults: [sumi, clients] })

    expect(result.current.entries.map((entry) => entry.title)).toContain('Sumi Hello')
    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toContain('Sumi Hello')
    })
  })

  it('reloads a background workspace when its cached startup listing is empty in Tauri mode', async () => {
    const caio = { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: true }
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const commandResults = new Map<string, unknown>([
      ['reload_vault:/caio', [makeEntry('/caio/note/hello.md', 'Caio Hello')]],
      ['list_vault:/sumi', []],
      ['reload_vault:/sumi', [makeEntry('/sumi/note/hello.md', 'Sumi Hello')]],
      ['get_modified_files:', []],
      ['list_vault_folders:', []],
      ['list_views:', []],
    ])

    backendInvokeFn.mockImplementation((command: string, args?: Record<string, unknown>) => {
      return Promise.resolve(commandResults.get(commandKey(command, args)) ?? null)
    })

    const vaults = [caio, sumi]
    const { result } = renderHook(() => useVaultLoader('/caio', vaults, '/caio', vaults))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title).sort()).toEqual(['Caio Hello', 'Sumi Hello'])
    })

    const sumiLoads = backendInvokeFn.mock.calls
      .filter(([command, args]) => {
        return args?.path === '/sumi' && (command === 'list_vault' || command === 'reload_vault')
      })
      .map(([command]) => command)
    expect(sumiLoads).toEqual(['list_vault', 'reload_vault'])
  })
})
