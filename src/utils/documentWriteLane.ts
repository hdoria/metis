import { normalizeNotePathForIdentity } from './notePathIdentity'

interface DocumentLane {
  confirmations: number
  tail?: Promise<unknown>
  failureObservers: Set<(error: unknown) => void>
}

const writes = new Map<string, DocumentLane>()

function documentLane(key: string): DocumentLane {
  const existing = writes.get(key)
  if (existing) return existing
  const lane: DocumentLane = { confirmations: 0, failureObservers: new Set() }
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

// A projection lives inside a document lane. Track confirmations only for active lanes.
export function recordDocumentConfirmation(path: string) {
  const lane = writes.get(normalizeNotePathForIdentity(path))
  if (lane) lane.confirmations++
}

export function captureDocumentConfirmation(path: string) {
  const lane = writes.get(normalizeNotePathForIdentity(path))
  const observed = lane?.confirmations
  return () => lane?.confirmations === observed
}

function observeLane(key: string) {
  const lane = documentLane(key)
  let failure: { error: unknown } | undefined
  const observe = (error: unknown) => { failure ??= { error } }
  lane.failureObservers.add(observe)
  return {
    requireSuccess() { if (failure) throw failure.error },
    release() {
      lane.failureObservers.delete(observe)
      releaseIdleLane(key, lane)
    },
  }
}

type AcquireDocumentWrites = <T>(operation: () => Promise<T>) => Promise<T>

function uniqueLaneKeys(paths: string[]) {
  return [...new Set(paths.map(normalizeNotePathForIdentity))].sort()
}

// Observe candidate failures before any asynchronous identification or editor flush.
// Acquire only confirmed aliases, in a stable order, after the renderer drain.
export async function withObservedDocumentWrites<T>(paths: string[], run: (select: (paths: string[]) => AcquireDocumentWrites) => Promise<T>) {
  const observers = new Map(uniqueLaneKeys(paths).map(key => [key, observeLane(key)]))
  function select(confirmed: string[]): AcquireDocumentWrites {
    const targets = uniqueLaneKeys(confirmed).map(key => {
      const observer = observers.get(key)
      if (!observer) throw new Error('unavailable')
      observer.requireSuccess()
      return { key, observer }
    })
    return operation => targets.reduceRight((next, { key, observer }) => () =>
      inDocumentWriteLane(key, () => {
        observer.requireSuccess()
        return next()
      }), operation)()
  }
  try {
    return await run(select)
  } finally {
    for (const observer of observers.values()) observer.release()
  }
}
