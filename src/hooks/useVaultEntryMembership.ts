import { useLayoutEffect, useMemo, useState } from 'react'
import { uniqueMountedVaults } from './vaultLoaderCommands'

function scanProvenance(root: string, sources: ReadonlyMap<string, string>) {
  const ancestors = new Set<string>()
  let owner = root
  let source = sources.get(owner)
  while (source !== undefined) {
    if (source === owner) return { ancestors, confirmed: true }
    if (ancestors.has(source)) break
    ancestors.add(source)
    owner = source
    source = sources.get(owner)
  }
  return { ancestors, confirmed: false }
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

  ownerScanScope(path: string) {
    const knownOwners = new Set(this.sources.keys())
    const derivedOwners = new Set([...knownOwners].filter(root => scanProvenance(root, this.sources).ancestors.has(path)))
    return { knownOwners, derivedOwners }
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
    if (!this.fullScanRequested && this.roots.every(root => scanProvenance(root, this.sources).confirmed)) {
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
