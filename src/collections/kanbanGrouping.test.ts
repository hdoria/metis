import { expect, it } from 'vitest'
import type { CardSnapshot, KanbanSource } from './kanbanTypes'
import { makeEntry } from '../test-utils/noteListTestUtils'
import { buildKanbanColumns, editableColumnOrder, kanbanCardKey, kanbanColumnId } from './kanbanGrouping'

function observed(path: string, source: KanbanSource, eligible = true): CardSnapshot {
  return {
    path, vaultPath: '/notes', source, eligible, sourceKey: 'status', revision: 'observed',
    displayModeOverride: null, candidateTextKeys: ['status'], reason: eligible ? null : 'read_only',
  }
}
it('discovers before search, retains saved lanes and preserves searched card order and read-only sources', () => {
  const filtered = Array.from({ length: 9 }, (_, i) => makeEntry({ path: String(i), status: 'flattened' }))
  const cards = [
    observed('0', { kind: 'text', value: 'Sem valor' }), observed('1', { kind: 'null' }),
    observed('2', { kind: 'blank', value: '  ' }), observed('3', { kind: 'text', value: 'Z' }, false),
    observed('4', { kind: 'text', value: 'Z' }), observed('5', { kind: 'incompatible' }, false),
    observed('6', { kind: 'missing' }), observed('7', { kind: 'text', value: 'hidden by search' }),
  ]
  const snapshots = new Map(cards.map(card => [kanbanCardKey(card.vaultPath, card.path), card]))
  const searched = [4, 0, 3, 2, 1, 6, 5, 8].map(i => filtered[i])
  const columns = buildKanbanColumns({ filtered, searched, snapshots, vaultPath: '/notes',
    columnOrder: ['saved', null, 'saved', null] })
  expect(columns.map(c => c.key)).toEqual([
    { kind: 'text', value: 'saved' }, { kind: 'empty' }, { kind: 'text', value: 'Sem valor' },
    { kind: 'text', value: 'Z' }, { kind: 'text', value: 'hidden by search' }, { kind: 'incompatible' },
  ])
  expect(columns.map(c => c.cards.map(card => card.entry.path))).toEqual([[], ['2', '1', '6'], ['0'], ['4','3'], [], ['5','8']])
  expect(columns[3].cards[1].snapshot?.eligible).toBe(false)
  expect(columns[5].cards[1].snapshot).toBeNull()
  expect(editableColumnOrder(columns)).toEqual(['saved', null, 'Sem valor', 'Z', 'hidden by search'])
})
it('retains a single empty destination even for an empty View', () => {
  const columns = buildKanbanColumns({ filtered: [], searched: [], snapshots: new Map(), columnOrder: [] })
  expect(columns.map(c => c.key)).toEqual([{ kind: 'empty' }])
})

it('provides stable drag and render IDs distinct from sentinel labels and card IDs', () => {
  const ids = [
    kanbanColumnId({ kind: 'empty' }), kanbanColumnId({ kind: 'text', value: 'empty' }),
    kanbanColumnId({ kind: 'incompatible' }), kanbanColumnId({ kind: 'text', value: 'incompatible' }),
    kanbanCardKey('/notes', 'empty'),
  ]
  expect(new Set(ids).size).toBe(ids.length)
  expect(kanbanColumnId({ kind: 'empty' })).toBe(ids[0])
})
