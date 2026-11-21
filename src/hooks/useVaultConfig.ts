import { useEffect, useCallback, useMemo, useSyncExternalStore } from 'react'
import type { VaultConfig } from '../types'
import { initStatusColors } from '../utils/statusStyles'
import { initTagColors } from '../utils/tagStyles'
import { initDisplayModeOverrides } from '../utils/propertyTypes'
import {
  type PropertyDisplayMode,
  isDisplayModeOverrides,
  getVaultConfig,
  bindVaultConfigStore,
  resetVaultConfigStore,
  updateVaultConfigField,
  refreshVaultDisplayModes,
  subscribeVaultConfig,
} from '../utils/vaultConfigStore'
import { migrateLocalStorageToVaultConfig } from '../utils/configMigration'
import { DEFAULT_AI_AGENT_PERMISSION_MODE } from '../lib/aiAgentPermissionMode'

/** Exact physical property names mapped to their display mode override. */
type DisplayModeOverrides = Record<string, PropertyDisplayMode>

const STORAGE_PREFIX = 'metis:vault-config:'
type OwnerPolicyListener = (vaultPath: string | null) => void
const ownerPolicyListeners = new Set<OwnerPolicyListener>()

function storageKey(vaultPath: string): string {
  return `${STORAGE_PREFIX}${vaultPath}`
}

function isConfigObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseStoredConfig(raw: string | null): Record<string, unknown> {
  const stored: unknown = raw === null ? {} : JSON.parse(raw)
  if (!isConfigObject(stored)) throw new Error('unavailable')
  return stored
}

function readStoredDisplayModes(value: unknown): DisplayModeOverrides {
  const modes = value ?? {}
  if (!isDisplayModeOverrides(modes)) throw new Error('unavailable')
  return modes
}

export function readOwnerDisplayModeOverrides(vaultPath: string): DisplayModeOverrides {
  // A failed read must not look like an owner with no display modes.
  try {
    const stored = parseStoredConfig(localStorage.getItem(storageKey(vaultPath)))
    return readStoredDisplayModes(stored.property_display_modes)
  } catch {
    throw new Error('unavailable')
  }
}

function notifyOwnerPolicyChange(vaultPath: string | null): void {
  for (const listener of ownerPolicyListeners) listener(vaultPath)
}

function onOwnerPolicyStorage(event: StorageEvent): void {
  if (event.storageArea !== localStorage) return
  if (event.key === null) notifyOwnerPolicyChange(null)
  else if (event.key.startsWith(STORAGE_PREFIX)) notifyOwnerPolicyChange(event.key.slice(STORAGE_PREFIX.length))
}

export function subscribeOwnerDisplayModeChanges(listener: OwnerPolicyListener): () => void {
  if (ownerPolicyListeners.size === 0) window.addEventListener('storage', onOwnerPolicyStorage)
  ownerPolicyListeners.add(listener)
  return () => {
    ownerPolicyListeners.delete(listener)
    if (ownerPolicyListeners.size === 0) window.removeEventListener('storage', onOwnerPolicyStorage)
  }
}

function changeStoredConfig(
  vaultPath: string,
  change: (stored: Record<string, unknown>) => Record<string, unknown> | VaultConfig,
): boolean {
  try {
    const key = storageKey(vaultPath)
    const stored = parseStoredConfig(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify(change(stored)))
    return true
  } catch (err) {
    console.warn('Failed to save vault config:', err)
    return false
  }
}

function persistOwnerDisplayModes(
  vaultPath: string,
  change: (modes: DisplayModeOverrides) => VaultConfig['property_display_modes'],
): boolean {
  const saved = changeStoredConfig(vaultPath, (stored) => {
    const modes = readStoredDisplayModes(change(readStoredDisplayModes(stored.property_display_modes)))
    return { ...stored, property_display_modes: Object.keys(modes).length > 0 ? modes : null }
  })
  if (saved) notifyOwnerPolicyChange(vaultPath)
  return saved
}

export function updateOwnerDisplayModeOverride(
  vaultPath: string,
  { property, mode }: { property: string; mode: PropertyDisplayMode | null },
): boolean {
  return persistOwnerDisplayModes(vaultPath, (modes) => {
    if (mode !== null) return { ...modes, [property]: mode }
    Reflect.deleteProperty(modes, property)
    return modes
  })
}

function readConfigSnapshot(vaultPath: string): string | null {
  try {
    return localStorage.getItem(storageKey(vaultPath))
  } catch {
    return null
  }
}

function displayModesForUI(raw: string | null): DisplayModeOverrides | null {
  try {
    const modes = readStoredDisplayModes(parseStoredConfig(raw).property_display_modes)
    return Object.keys(modes).length > 0 ? modes : null
  } catch {
    return null
  }
}

const EMPTY_DISPLAY_MODES: DisplayModeOverrides = {}

export function useOwnerDisplayModeOverrides(vaultPath: string | undefined): DisplayModeOverrides {
  const subscribe = useCallback((listener: () => void) => {
    if (vaultPath === undefined) return () => {}
    return subscribeOwnerDisplayModeChanges((owner) => {
      if (owner === vaultPath || owner === null) listener()
    })
  }, [vaultPath])
  const snapshot = useCallback(() => vaultPath === undefined ? null : readConfigSnapshot(vaultPath), [vaultPath])
  const raw = useSyncExternalStore(subscribe, snapshot, () => null)
  return useMemo(() => displayModesForUI(raw) ?? EMPTY_DISPLAY_MODES, [raw])
}

function loadActiveVaultConfig(vaultPath: string) {
  const DEFAULT: VaultConfig = {
    zoom: null, view_mode: null, editor_mode: null, note_layout: null,
    git_setup_preference: 'prompt',
    ai_agent_permission_mode: DEFAULT_AI_AGENT_PERMISSION_MODE,
    tag_colors: null, status_colors: null, property_display_modes: null,
    inbox: null, allNotes: null,
  }
  try {
    const loaded = { ...DEFAULT, ...parseStoredConfig(localStorage.getItem(storageKey(vaultPath))) }
    const config = migrateLocalStorageToVaultConfig(loaded, (migrated) => (
      changeStoredConfig(vaultPath, () => migrated)
    ))
    return { config, migratedModes: config.property_display_modes !== loaded.property_display_modes }
  } catch {
    return { config: DEFAULT, migratedModes: false }
  }
}

function saveActiveConfigField(vaultPath: string, config: VaultConfig, field: keyof VaultConfig): boolean | void {
  if (field === 'property_display_modes') {
    return persistOwnerDisplayModes(vaultPath, () => config.property_display_modes)
  }
  changeStoredConfig(vaultPath, (stored) => ({ ...stored, [field]: config[field] }))
}

function applyToModules(c: VaultConfig): void {
  initStatusColors(c.status_colors ?? {})
  initTagColors(c.tag_colors ?? {})
  initDisplayModeOverrides(c.property_display_modes ?? {})
}

export function useVaultConfig(vaultPath: string) {
  const config = useSyncExternalStore(subscribeVaultConfig, getVaultConfig, getVaultConfig)

  useEffect(() => {
    resetVaultConfigStore()

    const { config: loaded, migratedModes } = loadActiveVaultConfig(vaultPath)
    bindVaultConfigStore(loaded, {
      saveField: (c, field) => saveActiveConfigField(vaultPath, c, field),
      saveDisplayMode: (property, mode) => updateOwnerDisplayModeOverride(vaultPath, { property, mode }),
    })
    applyToModules(loaded)
    if (migratedModes) notifyOwnerPolicyChange(vaultPath)
    const unsubscribe = subscribeOwnerDisplayModeChanges((owner) => {
      if (owner !== null && owner !== vaultPath) return
      const modes = displayModesForUI(readConfigSnapshot(vaultPath))
      initDisplayModeOverrides(modes ?? {})
      refreshVaultDisplayModes(modes)
    })

    return () => {
      unsubscribe()
      resetVaultConfigStore()
    }
  }, [vaultPath])

  const update = useCallback(<K extends keyof VaultConfig>(key: K, value: VaultConfig[K]) => {
    updateVaultConfigField(key, value)
    // Re-apply to modules for color/property changes
    const next = getVaultConfig()
    applyToModules(next)
  }, [])

  return { config, updateConfig: update }
}
