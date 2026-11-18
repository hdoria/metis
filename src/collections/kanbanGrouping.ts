import type { VaultEntry } from '../types'
import { isMarkdownEntry } from '../utils/typeDefinitions'
import type { CardSnapshot } from './kanbanTypes'

export type KanbanColumnKey = { kind: 'text'; value: string } | { kind: 'empty' } | { kind: 'incompatible' }
export interface KanbanCard {
  id: string
  entry: VaultEntry
  snapshot: CardSnapshot | null
}
export interface KanbanColumn {
  key: KanbanColumnKey
  cards: KanbanCard[]
}

export function kanbanColumnId(key: KanbanColumnKey): string {
  return key.kind === 'text' ? 'text:' + key.value : key.kind
}

export function kanbanCardKey(vaultPath: string, path: string): string {
  return JSON.stringify([vaultPath, path])
}

export function kanbanOwner(entry: VaultEntry, vaultPath: string): string {
  return entry.workspace?.path ?? vaultPath
}

interface GroupingOptions {
  filtered: readonly VaultEntry[]
  searched: readonly VaultEntry[]
  snapshots: ReadonlyMap<string, CardSnapshot>
  columnOrder: readonly (string | null)[]
  vaultPath?: string
}

function sourceColumn(snapshot: CardSnapshot | undefined): KanbanColumnKey {
  if (!snapshot || snapshot.source.kind === 'incompatible') return { kind: 'incompatible' }
  if (snapshot.source.kind === 'text') return snapshot.source
  return { kind: 'empty' }
}

function editableColumn(columns: Map<string | null, KanbanColumn>, value: string | null) {
  const existing = columns.get(value)
  if (existing) return existing
  const key: KanbanColumnKey = value === null ? { kind: 'empty' } : { kind: 'text', value }
  const column: KanbanColumn = { key, cards: [] }
  columns.set(value, column)
  return column
}

export function buildKanbanColumns({ filtered, searched, snapshots, columnOrder, vaultPath = '' }: GroupingOptions): KanbanColumn[] {
  const editable = new Map<string | null, KanbanColumn>()
  const incompatible: KanbanColumn = { key: { kind: 'incompatible' }, cards: [] }
  columnOrder.forEach(value => editableColumn(editable, value))
  const membership = new Map<string, KanbanColumn>()
  let hasIncompatible = false
  for (const entry of filtered.filter(isMarkdownEntry)) {
    const id = kanbanCardKey(kanbanOwner(entry, vaultPath), entry.path)
    const key = sourceColumn(snapshots.get(id))
    if (key.kind === 'incompatible') {
      membership.set(id, incompatible)
      hasIncompatible = true
    } else {
      membership.set(id, editableColumn(editable, key.kind === 'text' ? key.value : null))
    }
  }
  editableColumn(editable, null)
  for (const entry of searched) {
    const id = kanbanCardKey(kanbanOwner(entry, vaultPath), entry.path)
    membership.get(id)?.cards.push({ id, entry, snapshot: snapshots.get(id) ?? null })
  }
  const columns = [...editable.values()]
  if (hasIncompatible) columns.push(incompatible)
  return columns
}

export function editableColumnOrder(columns: readonly KanbanColumn[]): (string | null)[] {
  return columns.flatMap<string | null>(({ key }) => {
    if (key.kind === 'incompatible') return []
    return [key.kind === 'text' ? key.value : null]
  })
}
