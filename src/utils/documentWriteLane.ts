import { normalizeNotePathForIdentity } from './notePathIdentity'

const writes = new Map<string, Promise<unknown>>()

export async function inDocumentWriteLane<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const key = normalizeNotePathForIdentity(path)
  const previous = writes.get(key)
  const write = previous ? previous.catch(() => {}).then(operation) : operation()
  writes.set(key, write)
  try {
    return await write
  } finally {
    if (writes.get(key) === write) writes.delete(key)
  }
}
