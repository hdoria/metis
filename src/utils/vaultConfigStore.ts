import type { VaultConfig } from '../types'
import {
  DEFAULT_AI_AGENT_PERMISSION_MODE,
  normalizeAiAgentPermissionMode,
} from '../lib/aiAgentPermissionMode'

const DISPLAY_MODES = ['text', 'number', 'date', 'boolean', 'status', 'url', 'tags', 'color'] as const
const knownDisplayModes = new Set<unknown>(DISPLAY_MODES)
export type PropertyDisplayMode = typeof DISPLAY_MODES[number]

export function isDisplayModeOverrides(value: unknown): value is Record<string, PropertyDisplayMode> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every(mode => knownDisplayModes.has(mode))
}

type SaveFn = (config: VaultConfig) => boolean | void
interface ScopedPersistence {
  saveField: (config: VaultConfig, field: keyof VaultConfig) => boolean | void
  saveDisplayMode: (property: string, mode: PropertyDisplayMode | null) => boolean
}
type Listener = () => void

const DEFAULT_CONFIG: VaultConfig = {
  zoom: null, view_mode: null, editor_mode: null, note_layout: null,
  git_setup_preference: 'prompt',
  ai_agent_permission_mode: DEFAULT_AI_AGENT_PERMISSION_MODE,
  tag_colors: null, status_colors: null, property_display_modes: null,
  inbox: null, allNotes: null,
}

let config: VaultConfig = DEFAULT_CONFIG
let persistence: SaveFn | ScopedPersistence | null = null
const listeners: Set<Listener> = new Set()

export function getVaultConfig(): VaultConfig {
  return config
}

export function bindVaultConfigStore(initial: VaultConfig, save: SaveFn | ScopedPersistence): void {
  config = normalizeVaultConfig(initial)
  persistence = save
  notify()
}

export function resetVaultConfigStore(): void {
  config = DEFAULT_CONFIG
  persistence = null
  notify()
}

export function updateVaultConfigField<K extends keyof VaultConfig>(key: K, value: VaultConfig[K]): boolean {
  const previous = config
  config = normalizeVaultConfig({ ...config, [key]: value })
  const saved = typeof persistence === 'function' ? persistence(config) : persistence?.saveField(config, key)
  if (saved === false) {
    config = previous
    return false
  }
  notify()
  return true
}

export function refreshVaultDisplayModes(modes: VaultConfig['property_display_modes']): void {
  if (JSON.stringify(config.property_display_modes) === JSON.stringify(modes)) return
  config = { ...config, property_display_modes: modes }
  notify()
}

export function updateActiveDisplayModeOverride(property: string, mode: PropertyDisplayMode | null): boolean | undefined {
  if (typeof persistence !== 'function') return persistence?.saveDisplayMode(property, mode)
}

export function subscribeVaultConfig(listener: Listener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function notify(): void {
  for (const fn of listeners) fn()
}

function normalizeVaultConfig(next: VaultConfig): VaultConfig {
  return {
    ...DEFAULT_CONFIG,
    ...next,
    git_setup_preference: next.git_setup_preference === 'never' ? 'never' : 'prompt',
    ai_agent_permission_mode: normalizeAiAgentPermissionMode(next.ai_agent_permission_mode),
  }
}
