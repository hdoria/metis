import { useLayoutEffect, useMemo, useState } from 'react'
import { uniqueMountedVaults } from './vaultLoaderCommands'

function hasCurrentScan(root: string, sources: Map<string, string>): boolean {
  const source = sources.get(root)
  // Nested owners inherit a strict ancestor's scan once their entries have been retagged.
  return source === root || (source !== undefined && hasCurrentScan(source, sources))
}

interface MembershipObservers {
  publish: () => void
  setReady: (ready: boolean) => void
  retain: () => void
}

class VaultEntryMembership {
  private observers?: MembershipObservers
  private readonly sources = new Map<string, string>()
  private fullScanRequested = false
  private fullPublication = 0

  private readonly vaultPath: string
  private readonly roots: readonly string[]

  constructor(vaultPath: string, roots: readonly string[]) {
    this.vaultPath = vaultPath
    this.roots = roots
  }

  observe(current: MembershipObservers) {
    this.observers = current
    return () => { this.observers = undefined }
  }

  isCurrent = (path: string) => !!this.observers && !!path.trim() && path === this.vaultPath

  captureOwnerScan(path: string) {
    const publication = this.fullPublication
    return () => this.isCurrent(path) && publication === this.fullPublication
  }

  noteRetainedRoots(paths: Set<string>) {
    if (this.roots.some(root => paths.has(root))) this.observers?.retain()
  }

  verifyCached = (reload: () => Promise<unknown>) => {
    if (this.observers && !this.fullScanRequested) void reload()
  }

  beginFullScan() {
    this.fullScanRequested = true
    this.observers?.setReady(false)
  }

  confirmAll() {
    this.fullPublication += 1
    this.observers?.publish()
    this.observers?.setReady(true)
  }

  confirmOwner(path: string, source = path) {
    this.observers?.publish()
    this.sources.set(path, source)
    if (!this.fullScanRequested && this.roots.every(root => hasCurrentScan(root, this.sources))) {
      this.observers?.setReady(true)
    }
  }
}

export function useVaultEntryMembership(options: Parameters<typeof uniqueMountedVaults>[0], onPublication?: () => void) {
  const { vaultPath, vaults, defaultWorkspacePath } = options
  const rootsKey = useMemo(() => JSON.stringify(uniqueMountedVaults({
    vaultPath, vaults, defaultWorkspacePath,
  }).map(vault => vault.path)), [vaultPath, vaults, defaultWorkspacePath])
  const membership = useMemo(() => new VaultEntryMembership(vaultPath, JSON.parse(rootsKey)), [vaultPath, rootsKey])
  const [retained, setRetained] = useState<VaultEntryMembership | null>(null)
  const [confirmed, setConfirmed] = useState<VaultEntryMembership | null>(null)
  useLayoutEffect(() => membership.observe({
    publish: () => onPublication?.(),
    setReady: ready => setConfirmed(ready ? membership : null),
    retain: () => setRetained(membership),
  }), [membership, onPublication])
  return {
    membership, entryMembershipReady: confirmed === membership,
    verifyCached: retained === membership && confirmed !== membership ? membership.verifyCached : undefined,
  }
}

export type { VaultEntryMembership }
