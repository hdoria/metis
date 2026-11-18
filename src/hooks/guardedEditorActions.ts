import { invoke } from '@tauri-apps/api/core'
import { flushSync } from 'react-dom'
import type { CardSnapshot, InspectKanbanCardsRequest, KanbanSource, MoveKanbanCardRequest, MoveKanbanCardResult } from '../collections/kanbanTypes'
import type { ViewFile } from '../types'
import { isTauri } from '../mock-tauri'
import { coordinateEditorMutation, type MutationCheckpoint, type MutationEditor } from '../utils/editorMutationFlush'
import { observedRevision, rawViewPath, type ViewWriteReceipt } from '../utils/viewPersistence'
import { applyConfirmedContent } from './frontmatterOps'
import { cacheNoteContent } from './noteContentCache'
import { deriveRawEditorEntryState } from './rawEditorEntryState'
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
  if (!fresh || fresh.revision !== revision || !sameInspectedSource(card, fresh)) throw new Error('stale')
  if (!fresh.eligible) throw new Error(fresh.reason ?? 'ineligible')
}

function applyReceipt(editor: ActionEditor, path: string, receipt: ViewWriteReceipt, checkpoint: MutationCheckpoint, confirm?: NoteActionsConfig['onContentConfirmed']) {
  applyConfirmedContent(path, receipt.content, {
    onContentConfirmed: confirm, cacheContent: cacheNoteContent, shouldApply: checkpoint.isCurrent,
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

function adoptCardMove(editor: ActionEditor, path: string, receipt: MoveKanbanCardResult, checkpoint: MutationCheckpoint) {
  applyReceipt(editor, path, receipt, checkpoint, editor.config.onContentConfirmed)
  editor.config.replacePendingMetadata?.(path, receipt.content)
  editor.config.updateEntry(path, deriveRawEditorEntryState(receipt.content))
  editor.config.onInternalVaultWrite?.(path)
}

export async function moveGuardedCard(editor: ActionEditor, card: CardSnapshot, property: string, destination: string | null) {
  requireNative()
  if (!card.eligible || !card.revision) throw new Error(card.reason ?? 'ineligible')
  if (sameColumn(card, destination)) return 'unchanged' as const
  return coordinateEditorMutation(editor, card.path, card.revision, async checkpoint => {
    const result = await publishCardMove(card, property, destination, checkpoint)
    if (result.outcome === 'written') adoptCardMove(editor, card.path, result, checkpoint)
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
