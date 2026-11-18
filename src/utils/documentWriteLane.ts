import { normalizeNotePathForIdentity } from './notePathIdentity'

interface DocumentLane {
  tail?: Promise<unknown>
  failureObservers: Set<(error: unknown) => void>
}

const writes = new Map<string, DocumentLane>()

function documentLane(key: string): DocumentLane {
  const existing = writes.get(key)
  if (existing) return existing
  const lane: DocumentLane = { failureObservers: new Set() }
  writes.set(key, lane)
  return lane
}

function releaseIdleLane(key: string, lane: DocumentLane) {
  if (!lane.tail && !lane.failureObservers.size && writes.get(key) === lane) writes.delete(key)
}

export async function inDocumentWriteLane<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const key = normalizeNotePathForIdentity(path)
  const lane = documentLane(key)
  const write = lane.tail ? lane.tail.catch(() => {}).then(operation) : operation()
  lane.tail = write
  try {
    return await write
  } catch (error) {
    for (const observer of lane.failureObservers) observer(error)
    throw error
  } finally {
    if (lane.tail === write) delete lane.tail
    releaseIdleLane(key, lane)
  }
}

// Observe predecessors from the start of the renderer drain through lane acquisition.
// An ordinary save may proceed after rejection; an explicit mutation keeps that failure.
export async function afterSuccessfulDocumentWrites<S, T>(
  path: string, drain: () => Promise<S>, operation: (state: S) => Promise<T>,
): Promise<T> {
  const key = normalizeNotePathForIdentity(path)
  const lane = documentLane(key)
  let failure: { error: unknown } | undefined
  const observe = (error: unknown) => { failure ??= { error } }
  lane.failureObservers.add(observe)
  try {
    const state = await drain()
    return await inDocumentWriteLane(path, () => {
      lane.failureObservers.delete(observe)
      if (failure) throw failure.error
      return operation(state)
    })
  } finally {
    lane.failureObservers.delete(observe)
    releaseIdleLane(key, lane)
  }
}
