import { indexVaultEntry, resolveEntryLinks, type IndexedVaultEntry, type VaultEntry, type VaultFile } from '../../../packages/vault-index/src/index.ts'
import { relativeMarkdownNotePath } from '../../../packages/vault-index/src/markdownLinkTargets.ts'
import type { VaultChange } from './gitSync.ts'
import type { VaultPath } from './paths.ts'
import { putByPath, removeByPath, sortByPath } from './pathOrder.ts'
import type { BlobStore } from './store.ts'
import { DeferredWrite, INDEX_WRITE_DELAY_MS, type IndexFormat, type IndexParts, readStoredIndex, type StoredIndex, writeIndex } from './storedIndex.ts'
import type { Vault } from './vault.ts'

export const INDEX_KEY = 'vault-index.json'
const FORMAT: IndexFormat = { key: INDEX_KEY, version: 2, name: 'vault index', items: 'entries' }
/** Above this many changed files since the stored index, a rebuild is about as fast. */
const CATCH_UP_LIMIT = 500

/**
 * Maintains an incremental index of vault entries. The index is rebuilt from git on startup
 * if missing or stale, and updated incrementally on vault changes (write, pull, rename).
 */
export class VaultIndex {
  private readonly vault: Vault
  private readonly store: BlobStore
  private readonly persist: DeferredWrite
  private head: string
  private readonly entries: IndexedVaultEntry[]
  private readonly paths: Set<string>
  private dirty = false

  private constructor({ vault, store, log }: IndexParts, { head, items }: StoredIndex<IndexedVaultEntry>) {
    this.vault = vault
    this.store = store
    this.head = head
    this.entries = sortByPath(items)
    this.paths = new Set(items.map((entry) => entry.path))
    this.persist = new DeferredWrite({ write: () => this.save(), delayMs: INDEX_WRITE_DELAY_MS, log })
  }

  /**
   * Loads the stored index and brings it up to the vault's head, or builds it from every file
   * when there is none, it cannot be read, or catching up would touch more than
   * `CATCH_UP_LIMIT` files.
   */
  static async open(vault: Vault, store: BlobStore, log: (message: string) => void = () => {}): Promise<VaultIndex> {
    const parts = { vault, store, log }
    const currentHead = await vault.head()
    const stored = await readStoredIndex<IndexedVaultEntry>(store, FORMAT, log)
    if (stored) {
      const index = new VaultIndex(parts, stored)
      if (stored.head === currentHead) return index
      const changes = await vault.changesSince(stored.head, CATCH_UP_LIMIT)
      if (changes) {
        await index.catchUp(currentHead, changes)
        log(`vault index caught up with ${changes.length} changed file(s)`)
        return index
      }
    }
    const index = new VaultIndex(parts, { head: currentHead, items: await VaultIndex.buildFromVault(vault) })
    index.dirty = true
    await index.save()
    return index
  }

  private static async buildFromVault(vault: Vault): Promise<IndexedVaultEntry[]> {
    const { files } = await vault.list()
    const vaultFiles: VaultFile[] = await Promise.all(
      files.map(async (file) => {
        const { bytes } = await vault.read(file.path as VaultPath)
        return {
          relativePath: file.path,
          content: bytes.toString('utf8'),
          size: file.size,
          createdAt: null,
          modifiedAt: null,
        }
      })
    )
    return vaultFiles.map(indexVaultEntry)
  }

  /** Resolve Markdown backlinks using the same read scope as the entry list. */
  getAll(canRead: (path: string) => boolean = () => true): { head: string; entries: VaultEntry[] } {
    const hasVisibleNote = this.visibleNoteLookup(canRead)
    const entries = this.entries.filter((entry) => canRead(entry.path))
    return { head: this.head, entries: entries.map((entry) => resolveEntryLinks(entry, hasVisibleNote)) }
  }

  /** Include referring notes when a Git change may have affected their Markdown links. */
  async getDelta(since: string, canRead: (path: string) => boolean = () => true): Promise<{ head: string; changed: VaultEntry[]; deleted: string[] }> {
    const changedPaths = new Set((await this.vault.diff(since, this.head)).filter(canRead))
    const deleted = [...changedPaths].filter((path) => !this.paths.has(path))
    const hasVisibleNote = this.visibleNoteLookup(canRead)
    const changed: VaultEntry[] = []
    for (const entry of this.entries) {
      if (!canRead(entry.path)) continue
      if (changedPaths.has(entry.path) || linksToChangedPath(entry, changedPaths)) {
        changed.push(resolveEntryLinks(entry, hasVisibleNote))
      }
    }
    return { head: this.head, changed, deleted }
  }

  private visibleNoteLookup(canRead: (path: string) => boolean): (path: string) => boolean {
    return (path) => canRead(path) && this.paths.has(path)
  }

  /** Updates the index incrementally based on vault changes; the store copy follows later. */
  async apply(changes: VaultChange[]): Promise<void> {
    if (changes.length === 0) return
    this.head = await this.vault.head()
    await this.applyEach(changes)
    if (this.dirty) this.persist.schedule()
  }

  /** Writes the index to the store now, if it changed since the last write. */
  flush(): Promise<void> {
    return this.persist.flush()
  }

  private async catchUp(head: string, changes: VaultChange[]): Promise<void> {
    this.head = head
    this.dirty = true
    await this.applyEach(changes)
    await this.save()
  }

  private async applyEach(changes: VaultChange[]): Promise<void> {
    for (const change of changes) {
      if (change.kind === 'upsert') {
        await this.updateEntry(change.path)
      } else if (change.kind === 'delete') {
        this.removeEntry(change.path)
      } else {
        // rename: remove old, add new
        this.removeEntry(change.from)
        await this.updateEntry(change.to)
      }
    }
  }

  private async updateEntry(path: VaultPath): Promise<void> {
    try {
      const { bytes } = await this.vault.read(path)
      const file: VaultFile = {
        relativePath: path,
        content: bytes.toString('utf8'),
        size: bytes.length,
        createdAt: null,
        modifiedAt: null,
      }
      putByPath(this.entries, indexVaultEntry(file))
      this.paths.add(path)
      this.dirty = true
    } catch {
      // File might have been deleted or is not readable, skip it
      this.removeEntry(path)
    }
  }

  private removeEntry(path: VaultPath): void {
    this.paths.delete(path)
    if (removeByPath(this.entries, path)) this.dirty = true
  }

  private async save(): Promise<void> {
    if (!this.dirty) return
    this.dirty = false
    await writeIndex(this.store, FORMAT, { head: this.head, items: this.entries }).catch((error: unknown) => {
      this.dirty = true
      throw error
    })
  }
}

function linksToChangedPath(entry: IndexedVaultEntry, changed: ReadonlySet<string>): boolean {
  if (changed.size === 0) return false
  return entry.markdownLinks?.some(({ candidates }) => candidates.some((candidate) => {
    const path = relativeMarkdownNotePath(entry.path, candidate)
    return path !== null && changed.has(path)
  })) ?? false
}
