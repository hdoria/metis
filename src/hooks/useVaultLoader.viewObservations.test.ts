import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useVaultLoader } from './useVaultLoader'

const { listViews } = vi.hoisted(() => ({ listViews: vi.fn() }))
vi.mock('../mock-tauri', () => ({
  isTauri: () => false,
  mockInvoke: (cmd: string, args?: { vaultPath?: string }) => cmd === 'list_views' ? listViews(args?.vaultPath) : Promise.resolve([]),
}))

function work(name: string, property = 'status') {
  const presentation = { type: 'kanban', kanban: { property, columnOrder: ['Done', null] } }
  return [{ filename: 'work.yml', revision: 'revision-' + property,
    definition: { name, filters: { all: [] }, color: null, icon: null, sort: null, presentation } }]
}

beforeEach(() => { listViews.mockReset().mockResolvedValue(work('initial')) })

it.each([
  { revisit: true, old: work('obsolete'), fresh: work('fresh') },
  { revisit: false, old: work('Work'), fresh: work('Work', 'priority') },
  { revisit: false, old: [], fresh: work('fresh') },
  { revisit: false, old: work('obsolete'), fresh: [] },
])('keeps a confirmed View result when an older scan finishes (revisit $revisit)', async ({ revisit, old, fresh }) => {
  const delayed = Promise.withResolvers<ReturnType<typeof work>>()
  const { result, rerender } = renderHook(({ path }) => useVaultLoader(path), { initialProps: { path: '/personal' } })
  await waitFor(() => expect(result.current.views).toEqual(work('initial')))
  listViews.mockReturnValueOnce(delayed.promise)
  const earlier = result.current.reloadViews()
  if (revisit) {
    listViews.mockResolvedValue(work('team'))
    rerender({ path: '/team' })
    await waitFor(() => expect(result.current.views).toEqual(work('team')))
  }
  listViews.mockResolvedValue(fresh)
  if (revisit) rerender({ path: '/personal' })
  else await act(async () => { await result.current.reloadViews() })
  await waitFor(() => expect(result.current.views).toEqual(fresh))
  await act(async () => { delayed.resolve(old); await earlier })
  expect(result.current.views).toEqual(fresh)
})

it('discards a View failure from a superseded set of mounted roots', async () => {
  const delayed = Promise.withResolvers<ReturnType<typeof work>>()
  const team = [{ label: 'Team', path: '/team', available: true, mounted: true }]
  const { result, rerender } = renderHook(({ roots }) => useVaultLoader('/personal', undefined, null, roots),
    { initialProps: { roots: [] as typeof team } })
  await waitFor(() => expect(result.current.views).toHaveLength(1))
  listViews.mockReturnValueOnce(delayed.promise)
  const stale = result.current.reloadViews()
  rerender({ roots: team })
  await waitFor(() => expect(result.current.views).toHaveLength(2))
  await act(async () => { delayed.reject(new Error('retired scan')); await stale })
  expect(result.current.unavailableVaultPath).toBeNull()
  expect(result.current.views).toHaveLength(2)
})
