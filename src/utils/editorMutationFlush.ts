import { captureDocumentLineage, nativeFileRevision, type DocumentBase } from '../lib/vaultBackend/contentRevision'
import { inDocumentWriteLane } from './documentWriteLane'
import { notePathsMatch } from './notePathIdentity'

interface EditorMutationFlushOptions {
  path: string
  flushPendingEditorContent?: ((path: string) => void) | null
  flushPendingRawContent?: ((path: string) => void) | null
  savePendingForPath?: ((path: string) => Promise<unknown>) | null
}

export async function persistEditorStateBeforeMutation({
  path,
  flushPendingEditorContent,
  flushPendingRawContent,
  savePendingForPath,
}: EditorMutationFlushOptions): Promise<void> {
  flushPendingEditorContent?.(path)
  flushPendingRawContent?.(path)
  await savePendingForPath?.(path)
}

export interface MutationEditor {
  openTab: () => { entry: { path: string }; base?: DocumentBase } | undefined
  publishAndCheckDraft: (path: string) => boolean
  drainEditor: (path: string) => Promise<boolean>
}

export interface MutationCheckpoint {
  revision: string
  assertCurrent: () => void
  isCurrent: () => boolean
}

function openTarget(editor: MutationEditor, path: string) {
  const active = editor.openTab()
  return notePathsMatch(active?.entry.path, path) ? active : undefined
}

function captureEditor(editor: MutationEditor, path: string) {
  const tab = openTarget(editor, path)
  if (!tab) {
    return { bytes: undefined, confirmedBytes: () => undefined, isCurrent: () => !openTarget(editor, path) }
  }
  const base = tab.base
  if (!base) throw new Error('stale')
  const sameLineage = captureDocumentLineage(base)
  return {
    bytes: base.content,
    confirmedBytes: () => base.content,
    isCurrent: () => !base.rejected && sameLineage(openTarget(editor, path)?.base),
  }
}

async function mutationRevision(observed: string, start: string | undefined, confirmed: string | undefined, drained: boolean) {
  if (start !== undefined && await nativeFileRevision(start) !== observed) throw new Error('stale')
  if (confirmed === undefined || confirmed === start) return observed
  if (!drained) throw new Error('stale')
  return nativeFileRevision(confirmed)
}

function requireCurrent(isCurrent: () => boolean) {
  if (!isCurrent()) throw new Error('stale')
}

async function drainMutationEditor(editor: MutationEditor, path: string) {
  const dirty = editor.publishAndCheckDraft(path)
  const start = captureEditor(editor, path)
  const drained = await editor.drainEditor(path)
  if (dirty && !drained) throw new Error('stale')
  const bytes = start.confirmedBytes()
  return { start, drained, bytes }
}

function validateCheckpoint(revision: string, isCurrent: () => boolean): MutationCheckpoint {
  const assertCurrent = () => requireCurrent(isCurrent)
  assertCurrent()
  return { revision, assertCurrent, isCurrent }
}

export async function coordinateEditorMutation<T>(
  editor: MutationEditor, path: string, observedRevision: string,
  operation: (checkpoint: MutationCheckpoint) => Promise<T>,
): Promise<T> {
  const { start, drained, bytes } = await drainMutationEditor(editor, path)
  return inDocumentWriteLane(path, async () => {
    const isCurrent = () => !editor.publishAndCheckDraft(path) && start.isCurrent() && bytes === start.confirmedBytes()
    const revision = await mutationRevision(observedRevision, start.bytes, bytes, drained)
    return operation(validateCheckpoint(revision, isCurrent))
  })
}
