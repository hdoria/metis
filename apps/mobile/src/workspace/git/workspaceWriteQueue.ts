import { withWorkspaceOperation } from './workspaceOperationQueue'
import { recoverNativeWorkspaceText } from '../workspaceTextRecovery'
import { WorkspaceViewWriteRefused } from '../workspaceTextBatch'

type WorkspaceWrite = () => void | Promise<void>
const unsaved = new Map<string, WorkspaceWrite[][]>()

/** Retains retryable writes in order; a changed View must be read again before editing. */
export function persistWorkspaceOperations(root: string, operations: WorkspaceWrite[]) {
  return withWorkspaceOperation(root, async () => {
    const pending = unsaved.get(root) ?? []
    const batch = [...operations]
    pending.push(batch)
    unsaved.set(root, pending)
    await flushWorkspaceWrites(root, batch)
  })
}

export function withSavedWorkspace<T>(root: string, operation: (recovered: boolean) => Promise<T>): Promise<T> {
  return withWorkspaceOperation(root, async () => {
    await flushWorkspaceWrites(root)
    const recovered = recoverNativeWorkspaceText(root)
    return operation(recovered)
  })
}

async function flushWorkspaceWrites(root: string, current?: WorkspaceWrite[]) {
  const pending = unsaved.get(root)
  while (pending?.length) {
    await flushNextBatch({ root, pending, current })
  }
  unsaved.delete(root)
}

async function flushNextBatch({ root, pending, current }: {
  root: string
  pending: WorkspaceWrite[][]
  current?: WorkspaceWrite[]
}) {
  const batch = pending[0]
  try {
    await writeBatch(batch)
  } catch (error) {
    if (!(error instanceof WorkspaceViewWriteRefused)) throw error
    discardRefusedBatch({ root, pending, current, batch, error })
    return
  }
  pending.shift()
}

async function writeBatch(batch: WorkspaceWrite[]) {
  while (batch.length) {
    await batch[0]()
    batch.shift()
  }
}

function discardRefusedBatch({ root, pending, current, batch, error }: {
  root: string
  pending: WorkspaceWrite[][]
  current?: WorkspaceWrite[]
  batch: WorkspaceWrite[]
  error: WorkspaceViewWriteRefused
}) {
  pending.shift()
  if (!pending.length) unsaved.delete(root)
  if (batch === current || !current) throw error
}
