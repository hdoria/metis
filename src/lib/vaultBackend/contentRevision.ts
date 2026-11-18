import type { CommandInvoker } from './commandVaultBackend'
import type { VaultRevision } from './types'

// Client-side revision for stores that keep no version of their own (local
// disk, mock data): a fast non-cryptographic content hash (cyrb53). It only has
// to tell "same bytes" from "different bytes" for the compare-then-write check;
// the remote backend returns server-issued revisions instead. `crypto.subtle`
// is avoided on purpose: it is unavailable on plain-http device-test origins.

const REVISION_PREFIX = 'h1-'
const SEED_HIGH = 0xdeadbeef
const SEED_LOW = 0x41c6ce57

function mix(value: number, other: number): number {
  const mixed = Math.imul(value ^ (value >>> 16), 2246822507)
  return mixed ^ Math.imul(other ^ (other >>> 13), 3266489909)
}

export function contentRevision(content: string): VaultRevision {
  let high = SEED_HIGH
  let low = SEED_LOW
  for (let index = 0; index < content.length; index += 1) {
    const code = content.charCodeAt(index)
    high = Math.imul(high ^ code, 2654435761)
    low = Math.imul(low ^ code, 1597334677)
  }
  const finalHigh = mix(high, low) >>> 0
  const finalLow = mix(low, high) >>> 0
  return `${REVISION_PREFIX}${finalLow.toString(16).padStart(8, '0')}${finalHigh.toString(16).padStart(8, '0')}`
}

// Each editor load owns a distinct base. Only its acknowledged saves can
// advance this object; a watcher reload supplies a different instance.
export interface DocumentBase {
  /** Known SHA-256 when native publication returned the document bytes. */
  revision?: string
  rejected?: boolean
  vaultPath?: string
  content: string
}

const editGenerations = new WeakMap<DocumentBase, number>()

export function documentGeneration(base?: DocumentBase) {
  return base ? editGenerations.get(base) ?? 0 : 0
}

export function captureDocumentLineage(base?: DocumentBase) {
  const generation = documentGeneration(base)
  const owner = base?.vaultPath
  return (latest?: DocumentBase) =>
    latest === base && latest?.vaultPath === owner && documentGeneration(latest) === generation
}

export function recordDocumentEdit(base?: DocumentBase) {
  if (base) editGenerations.set(base, documentGeneration(base) + 1)
}

// A directory alias can expose a saved View anywhere in the vault. Only the
// native owner can distinguish those YAML paths from ordinary files.
export function mayNeedDocumentBase(path: string): boolean {
  return /\.(md|markdown)$/iu.test(path) || path.endsWith('.yml')
}

export function nativeDocumentRequiresRevision(path: string, vaultPath: string | undefined, invoke: CommandInvoker) {
  if (path.endsWith('.yml')) return invoke<boolean>('is_saved_view_file', { path, vaultPath })
  return mayNeedDocumentBase(path)
}

export async function nativeFileRevision(content: string): Promise<string> {
  const bytes = new TextEncoder().encode(content)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function recordRejectedBase(base: DocumentBase | undefined, error: unknown) {
  if (!base) return
  const code = error instanceof Error ? error.message : String(error)
  if (code === 'stale' || code === 'missing') base.rejected = true
}
