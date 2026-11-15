import { normalizeNotePathForIdentity } from './notePathIdentity'

interface DocumentLane {
  tail?: Promise<unknown>
}

const writes = new Map<string, DocumentLane>()

function documentLane(key: string): DocumentLane {
  const existing = writes.get(key)
  if (existing) return existing
  const lane: DocumentLane = {}
  writes.set(key, lane)
  return lane
}

function releaseIdleLane(key: string, lane: DocumentLane) {
  if (!lane.tail && writes.get(key) === lane) writes.delete(key)
}

export async function inDocumentWriteLane<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const key = normalizeNotePathForIdentity(path)
  const lane = documentLane(key)
  const write = lane.tail ? lane.tail.catch(() => {}).then(operation) : operation()
  lane.tail = write
  try {
    return await write
  } finally {
    if (lane.tail === write) delete lane.tail
    releaseIdleLane(key, lane)
  }
}
