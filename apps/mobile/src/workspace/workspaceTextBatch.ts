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

/** Coalesce writes to one path while retaining the base of the first guarded mutation. */
export function workspaceTextBatch(writes: MobileWorkspaceWrite[]): WorkspaceTextChange[] | null {
  if (!writes.length || !writes.every(isTextWrite)) return null

  const changes = new Map<string, WorkspaceTextChange>()
  for (const write of writes) {
    const path = requireWorkspaceWritePath(write.path)
    const expectedSource = write.kind === 'saveView' ? write.expectedSource : undefined
    const previous = changes.get(path)
    if (previous && expectedSource !== undefined &&
      (previous.expectedSource === undefined || previous.content !== expectedSource)) {
      throw new WorkspaceViewSourceChanged()
    }
    const base = previous ? previous.expectedSource : expectedSource
    changes.set(path, { path, content: write.content, ...(base !== undefined && { expectedSource: base }) })
  }
  return [...changes.values()]
}

function isTextWrite(write: MobileWorkspaceWrite) {
  return write.kind === 'createNote' || write.kind === 'saveNote' || write.kind === 'saveView'
}
