import type { MobileWorkspaceWrite } from './mobileWorkspaceEditing'
import { requireWorkspaceWritePath } from './workspaceWriteValidation'

export type WorkspaceTextChange = { path: string; content: string; expectedSource?: string | null }

export class WorkspaceViewWriteRefused extends Error {}

export class WorkspaceViewSourceChanged extends WorkspaceViewWriteRefused {
  constructor() {
    super('workspaceViewSourceChanged')
  }
}
export type WorkspaceTextBatchWriter = (root: string, changes: WorkspaceTextChange[]) => void | Promise<void>

type TextWrite = Extract<MobileWorkspaceWrite, { kind: 'createNote' | 'saveNote' | 'saveView' }>

/** Coalesce writes to one path while retaining the base of the first guarded mutation. */
export function workspaceTextBatch(writes: MobileWorkspaceWrite[]): WorkspaceTextChange[] | null {
  if (!writes.length) return null
  if (!writes.every(isTextWrite)) return null

  const changes = new Map<string, WorkspaceTextChange>()
  for (const write of writes) {
    const path = requireWorkspaceWritePath(write.path)
    const expectedSource = batchExpectedSource(write, changes.get(path))
    changes.set(path, textChange(path, write.content, expectedSource))
  }
  return [...changes.values()]
}

function batchExpectedSource(write: TextWrite, previous?: WorkspaceTextChange) {
  if (!previous) return write.kind === 'saveView' ? write.expectedSource : undefined
  if (write.kind === 'saveView') requireGuardedPredecessor(previous, write.expectedSource)
  return previous.expectedSource
}

function requireGuardedPredecessor(previous: WorkspaceTextChange, expectedSource: string | null) {
  if (guardedPredecessorMatches(previous, expectedSource)) return
  throw new WorkspaceViewSourceChanged()
}

function guardedPredecessorMatches(previous: WorkspaceTextChange, expectedSource: string | null) {
  return previous.expectedSource !== undefined && previous.content === expectedSource
}

function textChange(path: string, content: string, expectedSource: string | null | undefined): WorkspaceTextChange {
  return expectedSource === undefined ? { path, content } : { path, content, expectedSource }
}

function isTextWrite(write: MobileWorkspaceWrite): write is TextWrite {
  return write.kind === 'createNote' || write.kind === 'saveNote' || write.kind === 'saveView'
}
