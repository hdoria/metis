import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { VaultEntry } from '../types'
import { useVaultLoader } from './useVaultLoader'
import { workspaceIdentityFromVault } from '../utils/workspaces'

const mockEntries: VaultEntry[] = [
  {
    path: '/vault/note/hello.md', filename: 'hello.md', title: 'Hello',
    isA: 'Note', aliases: [], belongsTo: [], relatedTo: [],
    status: 'Active',
    archived: false,
    modifiedAt: 1700000000, createdAt: 1700000000, fileSize: 100,
    snippet: '', wordCount: 0, relationships: {}, icon: null, color: null, order: null, template: null, sort: null, outgoingLinks: [],
    sidebarLabel: null, view: null, visible: null, organized: false, favorite: false, favoriteIndex: null,
    listPropertiesDisplay: [], properties: {}, hasH1: false,
  },
]

type MockCommandHandler = (args?: Record<string, unknown>) => unknown

const defaultMockHandlers: Record<string, MockCommandHandler> = {
  list_vault: () => mockEntries,
  reload_vault: () => mockEntries,
  get_modified_files: () => [],
  list_vault_folders: () => [],
  list_views: () => [],
}

function defaultMockInvoke(cmd: string, args?: Record<string, unknown>) {
  const handler = Reflect.get(defaultMockHandlers, cmd) as ((args?: Record<string, unknown>) => unknown) | undefined
  return Promise.resolve(handler ? handler(args) : null)
}

let mockIsTauri = false
const backendInvokeFn = vi.fn(defaultMockInvoke)

function isVaultLoadCommand(cmd: string) {
  return cmd === 'list_vault' || cmd === 'reload_vault'
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (cmd: string, args?: Record<string, unknown>) => backendInvokeFn(cmd, args),
}))

async function waitForEntries(
  result: ReturnType<typeof renderHook<ReturnType<typeof useVaultLoader>, undefined>>['result'],
  length = 1,
) {
  await waitFor(() => {
    expect(result.current.entries).toHaveLength(length)
  })
}

async function enableTauriMode() {
  mockIsTauri = true
  const tauri = await import('@tauri-apps/api/core')
  vi.mocked(tauri.invoke).mockImplementation((command: string, args?: Record<string, unknown>) =>
    backendInvokeFn(command, args),
  )
}

type EntryLoad = VaultEntry[] | Promise<VaultEntry[]>

function entryForPath(path: string): VaultEntry {
  return {
    ...mockEntries[0],
    path: `${path}/note/hello.md`,
    title: path === '/team' ? 'Team Hello' : 'Personal Hello',
  }
}

function backendFolder(name: string) {
  return { name, path: 'projects', children: [] }
}

function mountedFolderRoot(label: string, rootPath: string, childName: string) {
  return {
    name: label,
    path: '',
    rootPath,
    children: [{ name: childName, path: 'projects', rootPath, children: [] }],
  }
}

function viewFile(filename: string, name: string) {
  return {
    filename,
    definition: { name, icon: null, color: null, sort: null, filters: { all: [] } },
  }
}

function mockWorkspaceBackend(options: {
  entriesByPath?: Record<string, EntryLoad>
  foldersByPath?: Record<string, ReturnType<typeof backendFolder>[]>
  viewsByVaultPath?: Record<string, ReturnType<typeof viewFile>[]>
} = {}) {
  backendInvokeFn.mockImplementation(((cmd: string, args?: Record<string, unknown>) => {
    const path = typeof args?.path === 'string' ? args.path : ''
    const vaultPath = typeof args?.vaultPath === 'string' ? args.vaultPath : ''

    if (isVaultLoadCommand(cmd)) {
      return Promise.resolve(options.entriesByPath?.[path] ?? [entryForPath(path)])
    }
    if (cmd === 'list_vault_folders') {
      return Promise.resolve(options.foldersByPath?.[path] ?? [])
    }
    if (cmd === 'list_views') {
      return Promise.resolve(options.viewsByVaultPath?.[vaultPath] ?? [])
    }
    if (cmd === 'get_modified_files') {
      return Promise.resolve([])
    }
    return Promise.resolve(null)
  }) as typeof defaultMockInvoke)
}

describe('useVaultLoader workspaces', () => {
  beforeEach(() => {
    mockIsTauri = false
    backendInvokeFn.mockReset()
    backendInvokeFn.mockImplementation(defaultMockInvoke)
  })

  it('loads entries from every mounted workspace and annotates provenance', async () => {
    mockWorkspaceBackend()

    const vaults = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    const { result } = renderHook(() => useVaultLoader('/personal', vaults, '/personal'))

    await waitForEntries(result, 2)

    expect(result.current.entries.map((entry) => entry.workspace?.alias).sort()).toEqual(['personal', 'team'])
    expect(result.current.entries.find((entry) => entry.workspace?.alias === 'team')?.workspace?.defaultForNewNotes).toBe(false)
  })

  it('loads one folder root per mounted workspace when folder vaults are provided', async () => {
    const vaults = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    mockWorkspaceBackend({
      foldersByPath: {
        '/personal': [backendFolder('personal-projects')],
        '/team': [backendFolder('team-projects')],
      },
    })

    const { result } = renderHook(() => useVaultLoader('/personal', vaults, '/personal', vaults))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.folders).toEqual([
        mountedFolderRoot('Personal', '/personal', 'personal-projects'),
        mountedFolderRoot('Team', '/team', 'team-projects'),
      ])
    })
  })

  it('keeps the active vault folder root visible when it is absent from mounted folder vaults', async () => {
    const entryVaults = [
      { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: false },
      { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true },
    ]
    const folderVaults = [entryVaults[1]]
    mockWorkspaceBackend({
      foldersByPath: {
        '/caio': [backendFolder('caio-projects')],
        '/sumi': [backendFolder('sumi-projects')],
      },
    })

    const { result } = renderHook(() => useVaultLoader('/caio', entryVaults, '/sumi', folderVaults))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.folders).toEqual([
        mountedFolderRoot('Sumi', '/sumi', 'sumi-projects'),
        mountedFolderRoot('caio', '/caio', 'caio-projects'),
      ])
    })
  })

  it('updates workspace default metadata without reloading vault contents', async () => {
    mockWorkspaceBackend()
    const vaults = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    const { result, rerender } = renderHook(
      ({ defaultPath }) => useVaultLoader('/personal', vaults, defaultPath, vaults),
      { initialProps: { defaultPath: '/personal' } },
    )

    await waitForEntries(result, 2)
    const vaultLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => isVaultLoadCommand(command)).length
    const folderLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => command === 'list_vault_folders').length

    rerender({ defaultPath: '/team' })

    await waitFor(() => {
      expect(result.current.entries.find((entry) => entry.workspace?.path === '/team')?.workspace?.defaultForNewNotes).toBe(true)
    })
    expect(backendInvokeFn.mock.calls.filter(([command]) => isVaultLoadCommand(command))).toHaveLength(vaultLoadCalls)
    expect(backendInvokeFn.mock.calls.filter(([command]) => command === 'list_vault_folders')).toHaveLength(folderLoadCalls)
  })

  it('loads a newly added workspace incrementally without clearing existing entries', async () => {
    mockWorkspaceBackend()
    const personal = { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const { result, rerender } = renderHook(
      ({ vaults }) => useVaultLoader('/personal', vaults, '/personal', vaults),
      { initialProps: { vaults: [personal] } },
    )

    await waitForEntries(result, 1)
    expect(result.current.entries.map((entry) => entry.workspace?.path)).toEqual(['/personal'])

    rerender({ vaults: [personal, team] })

    expect(result.current.entries.map((entry) => entry.workspace?.path)).toContain('/personal')
    await waitForEntries(result, 2)
    expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/personal', '/team'])
  })

  it('keeps preloaded workspace entries mounted when switching the visible vault', async () => {
    mockWorkspaceBackend()
    const personal = { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const vaults = [personal, team]
    const { result, rerender } = renderHook(
      ({ path }) => useVaultLoader(path, vaults, path),
      { initialProps: { path: '/personal' } },
    )

    await waitForEntries(result, 2)
    expect(result.current.entryMembershipReady).toBe(true)
    const vaultLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => isVaultLoadCommand(command)).length

    rerender({ path: '/team' })
    expect(result.current.entryMembershipReady).toBe(false)

    expect(result.current.isLoading).toBe(false)
    expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/personal', '/team'])
    await waitFor(() => {
      expect(backendInvokeFn.mock.calls.filter(([command]) => isVaultLoadCommand(command))).toHaveLength(vaultLoadCalls)
    })
  })

  it('reloads scoped folder roots when another mounted workspace is added', async () => {
    const caio = { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: true }
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const third = { label: 'Third', path: '/third', alias: 'third', available: true, mounted: true }
    mockWorkspaceBackend({
      foldersByPath: {
        '/caio': [backendFolder('caio-root')],
        '/sumi': [backendFolder('sumi-root')],
        '/third': [backendFolder('third-root')],
      },
    })
    const { result, rerender } = renderHook(
      ({ folderVaults }) => useVaultLoader('/caio', [caio, sumi, third], '/caio', folderVaults),
      { initialProps: { folderVaults: [caio] } },
    )

    await waitForEntries(result, 3)
    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.name)).toEqual(['caio-root'])
    })

    rerender({ folderVaults: [caio, sumi] })

    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.rootPath)).toEqual(['/caio', '/sumi'])
    })

    rerender({ folderVaults: [caio, sumi, third] })

    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.rootPath)).toEqual(['/caio', '/sumi', '/third'])
    })
  })

  it('loads secondary workspaces progressively without an I/O stampede', async () => {
    const sumiLoad = createDeferred<VaultEntry[]>()
    const caio = { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: true }
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const vaults = [caio, sumi, team]

    mockWorkspaceBackend({
      entriesByPath: { '/sumi': sumiLoad.promise },
    })

    const { result } = renderHook(() => useVaultLoader('/caio', vaults, '/caio', vaults))

    await waitFor(() => expect(result.current.entries.map((entry) => entry.workspace?.path)).toEqual(['/caio']))
    expect(result.current.entryMembershipReady).toBe(false)
    expect(backendInvokeFn.mock.calls.some(([command, args]) => (
      isVaultLoadCommand(command) && args?.path === '/team'
    ))).toBe(false)

    await act(async () => {
      sumiLoad.resolve([{ ...mockEntries[0], path: '/sumi/note/hello.md' }])
    })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/caio', '/sumi', '/team'])
      expect(result.current.entryMembershipReady).toBe(true)
    })
  })

  it('derives a nested workspace from its loaded ancestor instead of scanning twice', async () => {
    const parent = { label: 'Parent', path: '/vault', alias: 'parent', available: true, mounted: true }
    const nested = { label: 'Nested', path: '/vault/nested', alias: 'nested', available: true, mounted: true }
    mockWorkspaceBackend({
      entriesByPath: {
        '/vault': [
          { ...entryForPath('/vault'), path: '/vault/root.md' },
          { ...entryForPath('/vault'), path: '/vault/nested/inside.md' },
        ],
      },
    })

    const { result } = renderHook(() => useVaultLoader('/vault', [parent, nested], '/vault'))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.entries.find((entry) => entry.path.endsWith('inside.md'))?.workspace?.path)
        .toBe('/vault/nested')
      expect(result.current.entryMembershipReady).toBe(true)
    })
    expect(backendInvokeFn.mock.calls.filter(([command, args]) => (
      isVaultLoadCommand(command) && args?.path === '/vault/nested'
    ))).toHaveLength(0)
  })

  it('preserves mounted workspace entries that arrive while the active vault scan is pending', async () => {
    const field = { label: 'Field Notes', path: '/field', alias: 'field', available: true, mounted: true }
    const research = { label: 'Research Lab', path: '/research', alias: 'research', available: true, mounted: true }
    const vaults = [field, research]
    const fieldLoad = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({
      entriesByPath: { '/field': fieldLoad.promise },
    })

    const { result } = renderHook(() => useVaultLoader('/field', vaults, '/field', vaults))

    act(() => {
      result.current.addEntry({
        ...mockEntries[0],
        path: '/research/note/hello.md',
        title: 'Research Hello',
        workspace: workspaceIdentityFromVault(research, { defaultWorkspacePath: '/field' }),
      })
    })

    act(() => {
      fieldLoad.resolve([{ ...mockEntries[0], path: '/field/note/hello.md', title: 'Field Hello' }])
    })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/field', '/research'])
    })
  })

  it('uses cached vault listing for background workspace loads in Tauri mode', async () => {
    await enableTauriMode()
    const caio = { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: true }
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const vaults = [caio, sumi]
    mockWorkspaceBackend()

    const { result } = renderHook(() => useVaultLoader('/caio', vaults, '/caio', vaults))

    await waitForEntries(result, 2)

    const sumiLoadCommands = backendInvokeFn.mock.calls
      .filter(([, args]) => args?.path === '/sumi')
      .map(([command]) => command)
    expect(sumiLoadCommands).toContain('list_vault')
    expect(sumiLoadCommands).not.toContain('reload_vault')
  })

  it('clears stale views immediately when switching to another preloaded workspace', async () => {
    mockWorkspaceBackend({
      viewsByVaultPath: {
        '/caio': [viewFile('caio.yml', 'Caio View')],
      },
    })
    const caio = { label: 'Caio', path: '/caio', alias: 'caio', available: true, mounted: true }
    const sumi = { label: 'Sumi', path: '/sumi', alias: 'sumi', available: true, mounted: true }
    const vaults = [caio, sumi]
    const { result, rerender } = renderHook(
      ({ path }) => useVaultLoader(path, vaults, path),
      { initialProps: { path: '/caio' } },
    )

    await waitFor(() => {
      expect(result.current.views.map((view) => view.filename)).toEqual(['caio.yml'])
    })

    rerender({ path: '/sumi' })

    expect(result.current.views).toEqual([])
    await waitFor(() => {
      expect(result.current.views).toEqual([])
    })
  })

  it('keeps failed progressive membership unavailable until every owner confirms a full reload', async () => {
    const secondary = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({ entriesByPath: { '/other': secondary.promise } })
    const roots = [{ path: '/personal', label: 'Personal' }, { path: '/other', label: 'Other' }]
    const onReloadConfirmed = vi.fn()
    const { result } = renderHook(() => useVaultLoader('/personal', roots, undefined, undefined, { onReloadConfirmed }))
    await waitForEntries(result, 1)
    expect(onReloadConfirmed).toHaveBeenCalled()
    onReloadConfirmed.mockClear()
    await waitFor(() => expect(backendInvokeFn).toHaveBeenCalledWith('list_vault', { path: '/other' }))
    await act(async () => { secondary.reject(new Error('unreadable')); await secondary.promise.catch(() => {}) })
    expect(onReloadConfirmed).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(false)
    expect(result.current.entryMembershipReady).toBe(false)
    mockWorkspaceBackend({ entriesByPath: { '/personal': [], '/other': [] } })
    await act(async () => { await result.current.reloadVault() })
    expect(result.current.entries).toEqual([])
    expect(result.current.entryMembershipReady).toBe(true)
  })

  it('lets a new visit reload while an earlier flight finishes without clearing its progress', async () => {
    const roots = [{ path: '/personal', label: 'Personal' }, { path: '/other', label: 'Other' }]
    const { result, rerender } = renderHook(({ path }) => useVaultLoader(path, roots), { initialProps: { path: '/personal' } })
    await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
    const old = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({ entriesByPath: { '/personal': old.promise } })
    let previous!: Promise<VaultEntry[]>
    act(() => { previous = result.current.reloadVault() })
    rerender({ path: '/other' })
    rerender({ path: '/personal' })
    const fresh = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({ entriesByPath: { '/personal': fresh.promise, '/other': [] } })
    let current!: Promise<VaultEntry[]>
    act(() => { current = result.current.reloadVault() })
    expect(current).not.toBe(previous)
    await act(async () => { old.resolve([]); await previous })
    expect(result.current.isReloading).toBe(true)
    expect(result.current.entryMembershipReady).toBe(false)
    await act(async () => { fresh.resolve([]); await current })
    expect(result.current.isReloading).toBe(false)
    expect(result.current.entryMembershipReady).toBe(true)
    expect(result.current.entries).toEqual([])
  })

  it('preserves newer confirmed entries when a pre-reload owner listing settles later', async () => {
    const delayed = createDeferred<VaultEntry[]>()
    const roots = [{ path: '/personal', label: 'Personal' }, { path: '/other', label: 'Other' }]
    mockWorkspaceBackend({ entriesByPath: { '/other': delayed.promise } })
    const { result } = renderHook(() => useVaultLoader('/personal', roots))
    await waitFor(() => expect(backendInvokeFn).toHaveBeenCalledWith('list_vault', { path: '/other' }))
    mockWorkspaceBackend({ entriesByPath: { '/other': [{ ...entryForPath('/other'), title: 'Fresh' }] } })
    await act(async () => { await result.current.reloadVault() })
    expect(result.current.entryMembershipReady).toBe(true)
    expect(result.current.entries.map(entry => entry.title)).toContain('Fresh')
    await act(async () => { delayed.resolve([]); await delayed.promise })
    expect(result.current.entries.map(entry => entry.title)).toContain('Fresh')
  })

  it.each(['pending', 'failed'])('publishes a current owner while a full reload is %s and keeps order writes blocked', async outcome => {
    const delayedOwner = createDeferred<VaultEntry[]>()
    const roots = [{ path: '/personal', label: 'Personal' }, { path: '/other', label: 'Other' }]
    mockWorkspaceBackend({ entriesByPath: { '/other': delayedOwner.promise } })
    const onReloadConfirmed = vi.fn()
    const { result } = renderHook(() => useVaultLoader('/personal', roots, undefined, undefined, { onReloadConfirmed }))
    await waitFor(() => expect(backendInvokeFn).toHaveBeenCalledWith('list_vault', { path: '/other' }))
    const full = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({ entriesByPath: { '/personal': full.promise } })
    let reload!: Promise<VaultEntry[]>
    act(() => { reload = result.current.reloadVault() })
    if (outcome === 'failed') await act(async () => { full.reject(new Error('unreadable')); await reload })
    onReloadConfirmed.mockClear()
    await act(async () => { delayedOwner.resolve([entryForPath('/other')]); await delayedOwner.promise })
    expect(result.current.entries.map(entry => entry.workspace?.path)).toContain('/other')
    expect(onReloadConfirmed).toHaveBeenCalledOnce()
    expect(result.current.entryMembershipReady).toBe(false)
    if (outcome === 'pending') await act(async () => { full.resolve([]); await reload })
  })

  it('verifies a retained membership once on demand and keeps a failed visit blocked', async () => {
    mockWorkspaceBackend()
    const roots = [{ path: '/personal', label: 'Personal' }, { path: '/other', label: 'Other' }]
    const { result, rerender } = renderHook(({ path }) => useVaultLoader(path, roots), { initialProps: { path: '/personal' } })
    await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
    const before = backendInvokeFn.mock.calls.filter(([cmd]) => isVaultLoadCommand(cmd)).length
    rerender({ path: '/other' })
    expect(result.current.entries).toHaveLength(2)
    expect(result.current.entryMembershipReady).toBe(false)
    expect(backendInvokeFn.mock.calls.filter(([cmd]) => isVaultLoadCommand(cmd))).toHaveLength(before)
    const check = createDeferred<VaultEntry[]>()
    mockWorkspaceBackend({ entriesByPath: { '/other': check.promise } })
    act(() => { result.current.verifyCachedEntryMembership(); result.current.verifyCachedEntryMembership() })
    expect(result.current.isReloading).toBe(true)
    await act(async () => { check.reject(new Error('unreadable')); await check.promise.catch(() => {}) })
    await waitFor(() => expect(result.current.isReloading).toBe(false))
    expect(result.current.entryMembershipReady).toBe(false)
    act(() => { result.current.verifyCachedEntryMembership() })
    expect(backendInvokeFn.mock.calls.filter(([cmd]) => isVaultLoadCommand(cmd))).toHaveLength(before + 2)
    rerender({ path: '/personal' })
    expect(result.current.entryMembershipReady).toBe(false)
    mockWorkspaceBackend({ entriesByPath: { '/personal': [], '/other': [] } })
    act(() => { result.current.verifyCachedEntryMembership() })
    await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
    expect(result.current.entries).toHaveLength(0)
  })

  it('requires a successful current scan even when a failed startup reports loading finished', async () => {
    const first = createDeferred<VaultEntry[]>()
    backendInvokeFn.mockImplementation((cmd, args) => cmd === 'list_vault' ? first.promise : defaultMockInvoke(cmd, args))
    const { result } = renderHook(() => useVaultLoader('/vault'))
    await act(async () => { first.reject(new Error('unreadable')); await first.promise.catch(() => {}) })
    await waitFor(() => expect(result.current.hasCompletedInitialLoad).toBe(true))
    expect(result.current.isLoading).toBe(false)
    expect(result.current.entryMembershipReady).toBe(false)
    await act(async () => { await result.current.reloadVault() })
    expect(result.current.entryMembershipReady).toBe(true)
  })
})
