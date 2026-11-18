import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { VaultEntry } from '../types'
import { createDeferred, makeEntry } from './useTabManagement.test-utils'
import { useVaultLoader } from './useVaultLoader'

const backend = vi.hoisted(() => vi.fn())
let nativeMode = true

vi.mock('@tauri-apps/api/core', () => ({ invoke: backend }))
vi.mock('../mock-tauri', () => ({ isTauri: () => nativeMode, mockInvoke: backend }))

beforeEach(() => {
  nativeMode = true
  backend.mockReset()
})

type Listings = Record<string, VaultEntry[] | Promise<VaultEntry[]>>

function mockWorkspaceBackend(options: { entriesByPath: Listings; snapshotsByPath?: Listings; reloadsByPath?: Listings }) {
  const responses: Record<string, Listings | undefined> = {
    list_vault: options.entriesByPath,
    read_vault_snapshot: options.snapshotsByPath,
    reload_vault: { ...options.entriesByPath, ...options.reloadsByPath },
  }
  backend.mockImplementation(async (command: string, args?: { path?: string }) => (
    responses[command]?.[args?.path ?? ''] ?? (command === 'read_vault_snapshot' ? null : [])
  ))
}

it.each(['replaced', 'empty'])('rebuilds nested snapshot rows from the %s confirmed parent scan', async outcome => {
  const parent = { path: '/library', label: 'Library' }
  const child = { path: '/library/projects', label: 'Projects' }
  const deep = { path: '/library/projects/deep', label: 'Deep' }
  const sibling = { path: '/separate', label: 'Separate' }
  const roots = [parent, child, deep, sibling]
  const parentScan = createDeferred<VaultEntry[]>()
  const oldPath = child.path + '/old.md'
  const oldDeepPath = deep.path + '/old.md'
  const newPath = child.path + '/added.md'
  const deepPath = deep.path + '/added.md'
  const siblingPath = sibling.path + '/old.md'
  const entry = (path: string) => ({ ...makeEntry(), path })
  mockWorkspaceBackend({
    snapshotsByPath: { [parent.path]: [entry(oldPath), entry(oldDeepPath)] },
    entriesByPath: { [parent.path]: parentScan.promise, [sibling.path]: [entry(siblingPath)] },
  })

  const { result } = renderHook(() => useVaultLoader(parent.path, roots))
  await waitFor(() => expect(result.current.entries.map(row => [row.path, row.workspace?.path])).toEqual([
    [oldPath, child.path], [oldDeepPath, deep.path], [siblingPath, sibling.path],
  ]))
  expect(result.current.entryMembershipReady).toBe(false)
  await act(async () => {
    parentScan.resolve(outcome === 'empty' ? [] : [entry(newPath), entry(deepPath)])
    await parentScan.promise
  })
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  const rows = result.current.entries.map(row => [row.path, row.workspace?.path]).sort()
  const expected = [[siblingPath, sibling.path]]
  if (outcome === 'replaced') expected.push([newPath, child.path], [deepPath, deep.path])
  expect(rows).toEqual(expected.sort())
})

it('preserves independent child rows and assigns newly found sibling notes to their confirmed owners', async () => {
  const parent = { path: '/library', label: 'Parent' }
  const child = { path: '/library/child', label: 'Child' }
  const empty = { path: '/library/empty', label: 'Empty' }
  const roots = [child, empty, parent]
  const reconciliation = createDeferred<VaultEntry[]>()
  const keep = { ...makeEntry(), path: child.path + '/keep.md' }
  const added = { ...makeEntry(), path: empty.path + '/added.md' }
  mockWorkspaceBackend({
    snapshotsByPath: { [parent.path]: [] },
    entriesByPath: { [parent.path]: reconciliation.promise, [child.path]: [keep], [empty.path]: [] },
    reloadsByPath: { [parent.path]: [added] },
  })
  const { result } = renderHook(() => useVaultLoader(parent.path, roots))
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  await act(async () => { reconciliation.resolve([added]); await reconciliation.promise })
  expect(result.current.entries.map(row => [row.path, row.workspace?.path]).sort()).toEqual([
    [keep.path, child.path], [added.path, empty.path],
  ])
})

it('publishes and returns one most-specific row per physical note after retained membership verification', async () => {
  const parent = { path: '/vault', label: 'Parent', alias: 'parent' }
  const child = { path: '/vault/nested/', label: 'Configured Child', alias: 'child' }
  const deep = { path: '/vault/nested/deep/', label: 'Deep', alias: 'deep' }
  const roots = [parent, child, deep]
  const rootNote = { ...makeEntry(), path: '/vault/card.md', filename: 'card.md' }
  const shared = { ...rootNote, path: '/vault/nested/card.md', title: 'Parent copy' }
  const childRecord = { ...shared, title: 'Child copy' }
  const parentOnly = { ...shared, path: '/vault/nested/extra.md', title: 'Found by parent' }
  const deepNote = { ...shared, path: '/vault/nested/deep/card.md' }
  const physicalNote = { ...shared, path: '/physical/location/card.md' }
  mockWorkspaceBackend({ entriesByPath: {
    [parent.path]: [rootNote, shared, parentOnly, deepNote, physicalNote], [child.path]: [childRecord, deepNote, physicalNote],
    [deep.path]: [{ ...deepNote, title: 'Deep copy' }],
  } })
  const { result, rerender } = renderHook(({ path }) => useVaultLoader(path, roots), { initialProps: { path: parent.path } })
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  expect(result.current.entries.filter(row => row.path === shared.path).map(row => row.workspace?.path)).toEqual([child.path])
  rerender({ path: child.path })
  expect(result.current.entryMembershipReady).toBe(false)
  act(() => { result.current.verifyCachedEntryMembership() })
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  const owners = (rows: VaultEntry[]) => rows.map(row => [row.path, row.workspace?.path, row.workspace?.alias, row.title])
  const expected = [
    [rootNote.path, parent.path, parent.alias, rootNote.title],
    [shared.path, child.path, child.alias, childRecord.title],
    [parentOnly.path, child.path, child.alias, parentOnly.title],
    [deepNote.path, deep.path, deep.alias, 'Deep copy'],
    [physicalNote.path, child.path, child.alias, physicalNote.title],
  ]
  expect(owners(result.current.entries)).toEqual(expected)
  let returned: VaultEntry[] = []
  await act(async () => { returned = await result.current.reloadVault() })
  expect(owners(returned)).toEqual(expected)
  expect(owners(result.current.entries)).toEqual(expected)
})

it.each([true, false])('deduplicates a single-root reload and keeps its configured ownership (%s)', async configured => {
  const root = { path: '/one', label: 'One' }
  const note = makeEntry({ path: root.path + '/card.md' })
  const roots = configured ? [root] : undefined
  mockWorkspaceBackend({ entriesByPath: { [root.path]: [note] }, reloadsByPath: { [root.path]: [note, note] } })
  const { result } = renderHook(() => useVaultLoader(root.path, roots))
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  let returned: VaultEntry[] = []
  await act(async () => { returned = await result.current.reloadVault() })
  expect(returned.map(row => [row.path, row.workspace?.path])).toEqual([[note.path, configured ? root.path : undefined]])
  expect(result.current.entries).toEqual(returned)
})

it('keeps matching backend-relative paths distinct for separate workspace owners', async () => {
  nativeMode = false
  const roots = [{ path: '/one', label: 'One' }, { path: '/two', label: 'Two' }]
  const note = { ...makeEntry(), path: 'card.md' }
  mockWorkspaceBackend({ entriesByPath: { '/one': [note], '/two': [note] } })
  const { result } = renderHook(() => useVaultLoader('/one', roots))
  await waitFor(() => expect(result.current.entryMembershipReady).toBe(true))
  let returned: VaultEntry[] = []
  await act(async () => { returned = await result.current.reloadVault() })
  expect(returned.map(row => [row.path, row.workspace?.path])).toEqual([['card.md', '/one'], ['card.md', '/two']])
})
