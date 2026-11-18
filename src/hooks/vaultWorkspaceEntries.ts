import type { VaultOption } from '../components/status-bar/types'
import type { VaultEntry, WorkspaceIdentity } from '../types'
import { uniqueNonBlankWorkspacePaths, workspacePathOrEmpty } from '../utils/workspacePaths'
import { workspaceIdentityFromVault } from '../utils/workspaces'

export function uniqueWorkspacePathsFromVaults(vaultPath: string, vaults?: VaultOption[]): string[] {
  const paths = vaults?.length
    ? vaults.map((vault) => vault.path)
    : [vaultPath]
  return uniqueNonBlankWorkspacePaths(paths)
}

export function workspacePathSetKey(paths: readonly string[]): string {
  return paths.join('\n')
}

function entryWorkspacePath(entry: VaultEntry, fallbackVaultPath: string): string {
  return workspacePathOrEmpty(entry.workspace?.path) || workspacePathOrEmpty(fallbackVaultPath)
}

function normalizedBoundaryPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

function isPathInside(path: string, root: string): boolean {
  const normalizedPath = normalizedBoundaryPath(path)
  const normalizedRoot = normalizedBoundaryPath(root)
  return normalizedPath === normalizedRoot || normalizedPath.startsWith(`${normalizedRoot}/`)
}

export function nearestLoadedWorkspaceAncestor(path: string, loadedPaths: Set<string>): string | null {
  return [...loadedPaths]
    .filter((candidate) => candidate !== path && isPathInside(path, candidate))
    .sort((left, right) => right.length - left.length)[0] ?? null
}

export function retagNestedWorkspaceEntries({
  defaultWorkspacePath,
  entries,
  nestedVault,
  ancestorPath,
}: {
  defaultWorkspacePath?: string | null
  entries: VaultEntry[]
  nestedVault: VaultOption
  ancestorPath: string
}): VaultEntry[] {
  const identity = workspaceIdentityFromVault(nestedVault, { defaultWorkspacePath })
  return entries.map((entry) => (
    entryWorkspacePath(entry, ancestorPath) === ancestorPath && isPathInside(entry.path, nestedVault.path)
      ? { ...entry, workspace: identity }
      : entry
  ))
}

function assignWorkspaceOwners(entries: VaultEntry[], vaults: VaultOption[], defaultWorkspacePath?: string | null): VaultEntry[] {
  if (!vaults.length) return entries
  const owners = vaults.map(vault => workspaceIdentityFromVault(vault, { defaultWorkspacePath }))
    .sort((left, right) => normalizedBoundaryPath(right.path).length - normalizedBoundaryPath(left.path).length)
  return entries.map(entry => {
    const owner = owners.find(candidate => isPathInside(entry.path, candidate.path))
    if (!owner || (entry.workspace && isPathInside(entry.workspace.path, owner.path))) return entry
    return { ...entry, workspace: owner }
  })
}

// Independent recursive scans may both return the same absolute note with different owner metadata.
export function mergeMountedWorkspaceEntries(entries: VaultEntry[], vaults: VaultOption[], defaultWorkspacePath?: string | null): VaultEntry[] {
  return assignWorkspaceOwners(preferMostSpecificWorkspace(entries), vaults, defaultWorkspacePath)
}

function workspaceEntryKey(entry: VaultEntry): string {
  const absolute = /^(?:[/\\]|[A-Za-z]:[/\\])/u.test(entry.path)
  return absolute ? entry.path : JSON.stringify([entry.workspace?.path, entry.path])
}

function preferMostSpecificWorkspace(entries: VaultEntry[]): VaultEntry[] {
  const preferred = new Map<string, VaultEntry>()
  for (const entry of entries) {
    const key = workspaceEntryKey(entry)
    const current = preferred.get(key)
    if (!current || workspaceSpecificity(entry, current) > workspaceSpecificity(current, entry)) preferred.set(key, entry)
  }
  return [...preferred.values()]
}

function workspaceSpecificity(entry: VaultEntry, other: VaultEntry): number {
  const root = entry.workspace?.path
  if (!root) return -1
  // Two scans can report the same physical path through differently configured roots.
  const nestedContributor = other.workspace && isPathInside(root, other.workspace.path)
  return nestedContributor || isPathInside(entry.path, root) ? normalizedBoundaryPath(root).length : -1
}

export function initialVaultsForPath(path: string, vaults?: VaultOption[]): VaultOption[] | undefined {
  if (!vaults?.length) return undefined
  const matchingVaults = vaults.filter((vault) => vault.path === path)
  return matchingVaults.length > 0 ? matchingVaults : undefined
}

function workspacePathsFromEntries(
  entries: VaultEntry[],
  fallbackVaultPath: string,
  inferFallbackWorkspacePath: boolean,
): string[] {
  const paths = new Set<string>()
  for (const entry of entries) {
    const path = inferFallbackWorkspacePath
      ? entryWorkspacePath(entry, fallbackVaultPath)
      : workspacePathOrEmpty(entry.workspace?.path)
    if (path) paths.add(path)
  }
  return [...paths]
}

export function loadedWorkspacePathsFromEntries(
  entries: VaultEntry[],
  fallbackVaultPath: string,
  options: { inferFallbackWorkspacePath?: boolean } = {},
): string[] {
  const inferFallbackWorkspacePath = options.inferFallbackWorkspacePath ?? true
  const paths = workspacePathsFromEntries(entries, fallbackVaultPath, inferFallbackWorkspacePath)
  if (paths.length > 0) return paths
  const fallbackPath = workspacePathOrEmpty(fallbackVaultPath)
  return inferFallbackWorkspacePath && fallbackPath ? [fallbackPath] : []
}

type WorkspaceIdentityMetadataKey =
  | 'label'
  | 'alias'
  | 'shortLabel'
  | 'color'
  | 'icon'
  | 'mounted'
  | 'available'
  | 'defaultForNewNotes'

const WORKSPACE_IDENTITY_METADATA_KEYS: WorkspaceIdentityMetadataKey[] = [
  'label',
  'alias',
  'shortLabel',
  'color',
  'icon',
  'mounted',
  'available',
  'defaultForNewNotes',
]

function workspaceIdentityMetadataMatches(
  current: WorkspaceIdentity | undefined,
  identity: WorkspaceIdentity,
): boolean {
  if (!current) return false
  return WORKSPACE_IDENTITY_METADATA_KEYS.every((key) => current[key] === identity[key])
}

export function retagEntriesForWorkspaceMetadata({
  defaultWorkspacePath,
  entries,
  fallbackVaultPath,
  vaults,
}: {
  defaultWorkspacePath?: string | null
  entries: VaultEntry[]
  fallbackVaultPath: string
  vaults?: VaultOption[]
}): VaultEntry[] {
  if (!vaults?.length) return entries

  const identitiesByPath = new Map(vaults.flatMap((vault) => {
    const path = workspacePathOrEmpty(vault.path)
    return path
      ? [[path, workspaceIdentityFromVault(vault, { defaultWorkspacePath })] as const]
      : []
  }))
  let nextEntries: VaultEntry[] | null = null

  entries.forEach((entry, index) => {
    const identity = identitiesByPath.get(entryWorkspacePath(entry, fallbackVaultPath))
    const nextEntry = identity && !workspaceIdentityMetadataMatches(entry.workspace, identity)
      ? { ...entry, workspace: identity }
      : entry
    if (nextEntry === entry && nextEntries === null) return

    nextEntries ??= entries.slice(0, index)
    nextEntries.push(nextEntry)
  })

  return nextEntries ?? entries
}

export function pruneEntriesOutsideWorkspaceSet({
  desiredPaths,
  entries,
  fallbackVaultPath,
}: {
  desiredPaths: readonly string[]
  entries: VaultEntry[]
  fallbackVaultPath: string
}): VaultEntry[] {
  const desiredPathSet = new Set(uniqueNonBlankWorkspacePaths(desiredPaths))
  const nextEntries = entries.filter((entry) => desiredPathSet.has(entryWorkspacePath(entry, fallbackVaultPath)))
  return nextEntries.length === entries.length ? entries : nextEntries
}

export function replaceWorkspaceEntries({
  defaultWorkspacePath,
  scanScope,
  entries,
  fallbackVaultPath,
  loadedEntries,
  loadedWorkspacePath,
  vaults,
}: {
  defaultWorkspacePath?: string | null
  scanScope: { knownOwners: ReadonlySet<string>; derivedOwners: ReadonlySet<string> }
  entries: VaultEntry[]
  fallbackVaultPath: string
  loadedEntries: VaultEntry[]
  loadedWorkspacePath?: string
  vaults?: VaultOption[]
}): VaultEntry[] {
  const loadedPaths = loadedWorkspacePath ? [loadedWorkspacePath] : loadedWorkspacePathsFromEntries(loadedEntries, fallbackVaultPath)
  const replacedOwners = new Set([...loadedPaths, ...scanScope.derivedOwners])
  const observedVaults = vaults?.filter(vault => scanScope.knownOwners.has(vault.path)) ?? []
  return retagEntriesForWorkspaceMetadata({
    defaultWorkspacePath,
    entries: preferMostSpecificWorkspace([
      ...entries.filter(entry => !replacedOwners.has(entryWorkspacePath(entry, fallbackVaultPath))),
      ...assignWorkspaceOwners(loadedEntries, observedVaults, defaultWorkspacePath),
    ]),
    fallbackVaultPath,
    vaults,
  })
}
