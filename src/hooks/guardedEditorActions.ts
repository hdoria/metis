import { flushSync } from 'react-dom'
import type { ViewFile } from '../types'
import { isTauri } from '../mock-tauri'
import { withObservedDocumentWrites } from '../utils/documentWriteLane'
import { coordinateObservedMutation, type MutationTab, type MutationCheckpoint, type MutationEditor } from '../utils/editorMutationFlush'
import { observedRevision, rawViewPath, viewPaths, type ViewWriteReceipt } from '../utils/viewPersistence'
import { applyConfirmedContent } from './frontmatterOps'
import { cacheNoteContent } from './noteContentCache'
import type { NoteActionsConfig } from './useNoteActions'

interface ActionEditor extends MutationEditor {
  updateTab: (path: string, content: string, revision?: string) => void
  config: NoteActionsConfig
}

function requireNative() {
  if (!isTauri()) throw new Error('unavailable')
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
