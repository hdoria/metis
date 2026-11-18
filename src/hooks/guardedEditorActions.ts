import { invoke } from '@tauri-apps/api/core'
import { flushSync } from 'react-dom'
import type { CardSnapshot, InspectKanbanCardsRequest, KanbanSource, MoveKanbanCardRequest, MoveKanbanCardResult } from '../collections/kanbanTypes'
import { createTauriVaultBackend } from '../lib/vaultBackend'
import type { VaultEntry, ViewFile } from '../types'
import { isTauri } from '../mock-tauri'
import { coordinateEditorMutation, type MutationCheckpoint, type MutationEditor } from '../utils/editorMutationFlush'
import { findByNotePath } from '../utils/notePathIdentity'
import { observedRevision, rawViewPath, type ViewWriteReceipt } from '../utils/viewPersistence'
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
  try {
    const entry = await createTauriVaultBackend(card.vaultPath).files.reloadEntry(card.path)
    // The index retains its configured path, workspace identity, and Git creation date.
    const fields: Partial<VaultEntry> = { ...entry }
    delete fields.path
    delete fields.workspace
    delete fields.createdAt
    const indexPath = findByNotePath(config.entries, card.path)?.path ?? card.path
    config.updateEntry(indexPath, fields)
  } catch {
    // Receipt and publication are already confirmed. Let a full scan recover the index.
    await config.reloadVault?.().catch(() => {})
  }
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

async function resolveViewEditor(editor: ActionEditor, view: ViewFile, fallback: string) {
  const tab = editor.openTab()
  const path = await rawViewPath(tab, view, fallback)
  const sameTab = () => editor.openTab()?.base === tab?.base
  if (!sameTab()) throw new Error('stale')
  const rawEditor = { ...editor, publishAndCheckDraft: (p: string) => !sameTab() || editor.publishAndCheckDraft(p) }
  return { path, rawEditor }
}

export async function guardViewPresentation(editor: ActionEditor, view: ViewFile, fallback: string, write: () => Promise<ViewWriteReceipt>) {
  requireNative()
  const observed = observedRevision(view)
  const { path, rawEditor } = await resolveViewEditor(editor, view, fallback)
  await coordinateEditorMutation(rawEditor, path, observed, async checkpoint => {
    if (checkpoint.revision !== observed) throw new Error('stale')
    const receipt = await write()
    applyReceipt(editor, path, receipt, checkpoint)
  })
}
