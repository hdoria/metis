import { invoke } from '@tauri-apps/api/core'
import { flushSync } from 'react-dom'
import type { CardSnapshot, InspectKanbanCardsRequest, KanbanSource, MoveKanbanCardRequest, MoveKanbanCardResult } from '../collections/kanbanTypes'
import { createTauriVaultBackend } from '../lib/vaultBackend'
import type { VaultEntry, ViewFile } from '../types'
import { isTauri } from '../mock-tauri'
import { captureDocumentConfirmation, withObservedDocumentWrites } from '../utils/documentWriteLane'
import { coordinateEditorMutation, coordinateObservedMutation, type MutationTab, type MutationCheckpoint, type MutationEditor } from '../utils/editorMutationFlush'
import { findByNotePath } from '../utils/notePathIdentity'
import { observedRevision, rawViewPath, viewPaths, type ViewWriteReceipt } from '../utils/viewPersistence'
import { applyConfirmedContent } from './frontmatterOps'
import { cacheNoteContent } from './noteContentCache'
import { readOwnerDisplayModeOverrides } from './useVaultConfig'
import type { NoteActionsConfig } from './useNoteActions'

interface ActionEditor extends MutationEditor {
  updateTab: (path: string, content: string, revision?: string) => void
  config: NoteActionsConfig
}

function requireNative() {
  if (!isTauri()) throw new Error('unavailable')
}

function sameColumn(card: CardSnapshot, destination: string | null) {
  return (card.source.kind === 'text' ? card.source.value : null) === destination
}

function sourceValue(source: KanbanSource) {
  return 'value' in source ? source.value : null
}

function sameInspectedSource(original: CardSnapshot, fresh: CardSnapshot) {
  return original.sourceKey === fresh.sourceKey && original.displayModeOverride === fresh.displayModeOverride
    && original.source.kind === fresh.source.kind && sourceValue(original.source) === sourceValue(fresh.source)
}

async function recheckFlushedCard(card: CardSnapshot, request: InspectKanbanCardsRequest, revision: string) {
  const [fresh] = await invoke<CardSnapshot[]>('inspect_kanban_cards', { ...request })
  if (!fresh) throw new Error('unavailable')
  if (!fresh.eligible) throw new Error(fresh.reason ?? 'ineligible')
  if (fresh.revision !== revision || !sameInspectedSource(card, fresh)) throw new Error('stale')
}

function applyReceipt(editor: ActionEditor, path: string, receipt: ViewWriteReceipt, checkpoint: MutationCheckpoint, confirm?: NoteActionsConfig['onContentConfirmed']) {
  applyConfirmedContent(path, receipt.content, {
    onContentConfirmed: confirm,
    cacheContent: (target, content) => {
      cacheNoteContent(target, content)
      if (target !== checkpoint.editorPath) cacheNoteContent(checkpoint.editorPath, content)
    },
    shouldApply: checkpoint.isCurrent,
    updateTab: (target, content) => flushSync(() => editor.updateTab(target, content, receipt.revision)),
  })
}

async function publishCardMove(card: CardSnapshot, property: string, destination: string | null, checkpoint: MutationCheckpoint) {
  const { path, vaultPath } = card
  if (checkpoint.revision !== card.revision) {
    await recheckFlushedCard(card, {
      paths: [path], vaultPath, property, displayModeOverrides: readOwnerDisplayModeOverrides(vaultPath),
    }, checkpoint.revision)
  }
  checkpoint.assertCurrent()
  const request: MoveKanbanCardRequest = {
    path, vaultPath, property, destination, expectedRevision: checkpoint.revision,
    expectedSource: card.source, expectedDisplayModeOverride: card.displayModeOverride,
    displayModeOverrides: readOwnerDisplayModeOverrides(vaultPath),
  }
  return invoke<MoveKanbanCardResult>('move_kanban_card', { ...request })
}

async function refreshCardEntry(config: NoteActionsConfig, card: CardSnapshot) {
  const files = createTauriVaultBackend(card.vaultPath).files
  const load = () => files.reloadEntry(card.path)
  let entry: VaultEntry | undefined
  let isCurrent: () => boolean
  // One read covers every confirmation before it starts. Repeat only if one arrived during it.
  do {
    isCurrent = captureDocumentConfirmation(card.path)
    entry = await load().catch(() => isCurrent() ? load().catch(() => undefined) : undefined)
  } while (!isCurrent())
  if (!entry) return
  // The index retains its configured path, workspace identity, and Git creation date.
  const fields: Partial<VaultEntry> = { ...entry }
  delete fields.path
  delete fields.workspace
  delete fields.createdAt
  const indexPath = findByNotePath(config.entries, card.path)?.path ?? card.path
  config.updateEntry(indexPath, fields)
}

async function adoptCardMove(editor: ActionEditor, card: CardSnapshot, receipt: MoveKanbanCardResult, checkpoint: MutationCheckpoint) {
  applyReceipt(editor, card.path, receipt, checkpoint, editor.config.onContentConfirmed)
  editor.config.cancelPendingMetadata?.(checkpoint.editorPath)
  editor.config.onInternalVaultWrite?.(card.path)
  await refreshCardEntry(editor.config, card)
}

export async function moveGuardedCard(editor: ActionEditor, card: CardSnapshot, property: string, destination: string | null) {
  requireNative()
  if (!card.eligible || !card.revision) throw new Error(card.reason ?? 'ineligible')
  if (sameColumn(card, destination)) return 'unchanged' as const
  return coordinateEditorMutation(editor, card.path, card.revision, async checkpoint => {
    const result = await publishCardMove(card, property, destination, checkpoint)
    if (result.outcome === 'written') await adoptCardMove(editor, card, result, checkpoint)
    return result.outcome
  })
}

function viewTabIdentity(tab?: MutationTab) {
  if (!tab) return []
  return [tab.entry.path, tab.entry.workspace?.path, tab.base ?? tab.entry, tab.base?.vaultPath] as const
}

function captureViewTab(tab?: MutationTab) {
  const observed = viewTabIdentity(tab)
  return (latest?: MutationTab) => {
    const current = viewTabIdentity(latest)
    return current.length === observed.length && observed.every((field, index) => current[index] === field)
  }
}

export async function guardViewPresentation(editor: ActionEditor, view: ViewFile, fallback: string, write: () => Promise<ViewWriteReceipt>) {
  requireNative()
  const observed = observedRevision(view)
  const paths = viewPaths(view, fallback)
  const tab = editor.openTab()
  const sameTab = captureViewTab(tab)
  const known = [paths.native, paths.logical]
  const candidates = tab ? [...known, tab.entry.path] : known
  await withObservedDocumentWrites(candidates, async select => {
    const path = await rawViewPath(tab, view, paths)
    if (!sameTab(editor.openTab())) throw new Error('stale')
    const rawEditor = { ...editor, publishAndCheckDraft: (p: string) => !sameTab(editor.openTab()) || editor.publishAndCheckDraft(p) }
    await coordinateObservedMutation(rawEditor, { path, revision: observed }, async checkpoint => {
      if (checkpoint.revision !== observed) throw new Error('stale')
      const receipt = await write()
      applyReceipt(editor, path, receipt, checkpoint)
    }, select([...known, path]))
  })
}
