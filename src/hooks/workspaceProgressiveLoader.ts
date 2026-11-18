import type { Dispatch, SetStateAction } from 'react'
import type { VaultOption } from '../components/status-bar/types'
import type { VaultEntry } from '../types'
import { isTauri } from '../mock-tauri'
import { resolveBrowserBackendKind } from '../lib/platformCapabilities'
import { loadWorkspaceEntries } from './vaultLoaderCommands'
import {
  nearestLoadedWorkspaceAncestor,
  replaceWorkspaceEntries,
  retagNestedWorkspaceEntries,
} from './vaultWorkspaceEntries'
import type { VaultEntryMembership } from './useVaultEntryMembership'

interface ProgressiveWorkspaceLoadOptions {
  defaultWorkspacePath?: string | null
  desiredWorkspacePaths: readonly string[]
  membership: Pick<VaultEntryMembership, 'captureOwnerScan' | 'confirmOwner' | 'ownerScanScope'>
  loadedPaths: Set<string>
  loadingPaths: Set<string>
  setEntries: Dispatch<SetStateAction<VaultEntry[]>>
  vaultPath: string
  vaults: VaultOption[]
}

function missingWorkspaceVaults(options: ProgressiveWorkspaceLoadOptions): VaultOption[] {
  return options.vaults.filter((vault) => (
    options.desiredWorkspacePaths.includes(vault.path)
    && !options.loadedPaths.has(vault.path)
    && !options.loadingPaths.has(vault.path)
  ))
}

function reuseLoadedAncestor(options: ProgressiveWorkspaceLoadOptions, vault: VaultOption): boolean {
  const ancestorPath = nearestLoadedWorkspaceAncestor(vault.path, options.loadedPaths)
  if (!ancestorPath) return false

  options.loadedPaths.add(vault.path)
  options.setEntries((entries) => retagNestedWorkspaceEntries({
    ancestorPath,
    defaultWorkspacePath: options.defaultWorkspacePath,
    entries,
    nestedVault: vault,
  }))
  options.membership.confirmOwner(vault.path, ancestorPath)
  return true
}

/**
 * On a Metis remote, listing the active vault again only repeats the initial load (there is
 * no rescan to force), and its full fetch and re-render held the first list paint back.
 */
function repeatsInitialRemoteLoad(options: ProgressiveWorkspaceLoadOptions, vault: VaultOption): boolean {
  return vault.path === options.vaultPath && !isTauri() && resolveBrowserBackendKind() === 'remote'
}

async function loadWorkspace(options: ProgressiveWorkspaceLoadOptions, vault: VaultOption, canPublish: () => boolean): Promise<void> {
  try {
    if (!canPublish()) return
    if (repeatsInitialRemoteLoad(options, vault) || reuseLoadedAncestor(options, vault)) return
    const loadedEntries = await loadWorkspaceEntries(vault, options.defaultWorkspacePath, {
      forceReload: vault.path === options.vaultPath,
      reloadIfEmpty: true,
    })
    if (!canPublish()) return
    options.loadedPaths.add(vault.path)
    const scanScope = options.membership.ownerScanScope(vault.path)
    options.setEntries((entries) => replaceWorkspaceEntries({
      scanScope,
      defaultWorkspacePath: options.defaultWorkspacePath,
      entries,
      fallbackVaultPath: options.vaultPath,
      loadedEntries,
      loadedWorkspacePath: vault.path,
      vaults: options.vaults,
    }))
    options.membership.confirmOwner(vault.path)
  } catch (error) {
    console.warn(`Failed to load workspace entries for ${vault.path}:`, error)
  } finally {
    options.loadingPaths.delete(vault.path)
  }
}

export function startProgressiveWorkspaceLoads(options: ProgressiveWorkspaceLoadOptions): void {
  const missingVaults = missingWorkspaceVaults(options)
  if (missingVaults.length === 0) return
  const canPublish = options.membership.captureOwnerScan(options.vaultPath)
  for (const vault of missingVaults) options.loadingPaths.add(vault.path)

  window.setTimeout(() => {
    void (async () => {
      for (const vault of missingVaults) {
        await loadWorkspace(options, vault, canPublish)
      }
    })()
  }, 0)
}
