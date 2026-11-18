import { withWorkspaceOperation } from './workspaceOperationQueue'
import { recoverNativeWorkspaceText } from '../workspaceTextRecovery'
import { WorkspaceViewSourceChanged } from '../workspaceTextBatch'

type WorkspaceWrite = () => void | Promise<void>
const unsaved = new Map<string, WorkspaceWrite[]>()

/** Retains retryable writes in order; a changed View must be read again before editing. */
export function persistWorkspaceOperations(root: string, operations: WorkspaceWrite[]) {
  return withWorkspaceOperation(root, async () => {
    const pending = unsaved.get(root) ?? []
    pending.push(...operations)
    unsaved.set(root, pending)
    await flushWorkspaceWrites(root)
  })
}

export function withSavedWorkspace<T>(root: string, operation: (recovered: boolean) => Promise<T>): Promise<T> {
  return withWorkspaceOperation(root, async () => {
    await flushWorkspaceWrites(root)
    const recovered = recoverNativeWorkspaceText(root)
    return operation(recovered)
  })
}

async function flushWorkspaceWrites(root: string) {
  const pending = unsaved.get(root)
  while (pending?.length) {
    try {
      await pending[0]()
      pending.shift()
    } catch (error) {
      if (error instanceof WorkspaceViewSourceChanged) {
        pending.shift()
        if (!pending.length) unsaved.delete(root)
      }
      throw error
    }
  }
  unsaved.delete(root)
}
