import { withWorkspaceOperation } from './workspaceOperationQueue'
import { recoverNativeWorkspaceText } from '../workspaceTextRecovery'
import { WorkspaceViewWriteRefused } from '../workspaceTextBatch'

type WorkspaceWrite = () => void | Promise<void>
const unsaved = new Map<string, WorkspaceWrite[][]>()

type ViewAcknowledgements = { pending: Set<Promise<boolean>>; drains: number }
const acceptedViewWrites = new Map<string, ViewAcknowledgements>()

/** Accepted View writes may be waiting for a predecessor before they enter the file queue. */
export function registerWorkspaceViewWrite(root: string, acknowledged: Promise<boolean>) {
  const writes = acceptedViewWrites.get(root) ?? { pending: new Set<Promise<boolean>>(), drains: 0 }
  writes.pending.add(acknowledged)
  acceptedViewWrites.set(root, writes)
  const release = () => {
    if (writes.drains) return
    writes.pending.delete(acknowledged)
    clearViewAcknowledgements(root, writes)
  }
  void acknowledged.then(release, release)
}

function clearViewAcknowledgements(root: string, writes: ViewAcknowledgements) {
  if (writes.drains) return
  if (writes.pending.size) return
  if (acceptedViewWrites.get(root) === writes) acceptedViewWrites.delete(root)
}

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
  const writes = acceptedViewWrites.get(root)
  if (writes?.pending.size) return withAcknowledgedViewWrites({ root, writes, operation })
  return withWorkspaceOperation(root, async () => {
    await flushWorkspaceWrites(root)
    const recovered = recoverNativeWorkspaceText(root)
    return operation(recovered)
  })
}

async function withAcknowledgedViewWrites<T>({ root, writes, operation }: {
  root: string
  writes: ViewAcknowledgements
  operation: (recovered: boolean) => Promise<T>
}): Promise<T> {
  writes.drains++
  try {
    await drainViewAcknowledgements(writes)
    return withSavedWorkspace(root, operation)
  } finally {
    writes.drains--
    clearViewAcknowledgements(root, writes)
  }
}

async function drainViewAcknowledgements({ pending }: ViewAcknowledgements) {
  let refused = false
  while (pending.size) {
    const batch = [...pending]
    const outcomes = await Promise.allSettled(batch)
    for (const acknowledged of batch) pending.delete(acknowledged)
    if (!outcomes.every(viewWriteAcknowledged)) refused = true
  }
  if (refused) throw new WorkspaceViewWriteRefused('workspaceViewWriteNotAcknowledged')
}

function viewWriteAcknowledged(outcome: PromiseSettledResult<boolean>) {
  return outcome.status === 'fulfilled' && outcome.value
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
