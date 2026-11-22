import { useMemo, useState, useCallback } from 'react'
import type { VaultEntry, VaultPropertyValue } from '../types'
import type { FrontmatterScalar, FrontmatterValue } from '../components/Inspector'
import type { ParsedFrontmatter } from '../utils/frontmatter'
import {
  type PropertyDisplayMode,
  getEffectiveDisplayMode,
  loadDisplayModeOverrides,
  saveDisplayModeOverride,
  removeDisplayModeOverride,
} from '../utils/propertyTypes'
import { containsWikilinks } from '../components/DynamicPropertiesPanel'
import { canonicalFrontmatterKey, canonicalSystemMetadataKey, isSystemMetadataKey } from '../utils/systemMetadata'
import { isRelationshipKey } from '../utils/relationshipKeys'
import { updateOwnerDisplayModeOverride, useOwnerDisplayModeOverrides } from './useVaultConfig'

// Keys to skip showing in Properties (handled by dedicated UI or internal)
// Compared case-insensitively via isVisibleProperty()
const SKIP_KEYS = new Set(['aliases', 'workspace', 'title', 'type', 'is_a', 'is a', '_archived', 'archived', 'archived_at', '_favorite', '_favorite_index', '_organized'])

type PropertyEntry = [string, FrontmatterValue]

function coerceValue(raw: string): FrontmatterValue {
  if (raw.toLowerCase() === 'true') return true
  if (raw.toLowerCase() === 'false') return false
  if (!Number.isNaN(Number(raw)) && raw.trim() !== '') return Number(raw)
  return raw
}

function coerceNumberValue(raw: string): FrontmatterValue {
  const trimmed = raw.trim()
  if (trimmed === '') return ''

  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : raw
}

function parseNewValue(rawValue: string): FrontmatterValue {
  if (!rawValue.includes(',')) return rawValue.trim() || ''
  const items = rawValue.split(',').map(s => s.trim()).filter(s => s)
  return items.length === 1 ? items[0] : items
}

// The list editors work on display strings. An item the user left alone goes back with the value it was
// read as, so editing one item never turns a number, boolean or null elsewhere in the list into text.
function restoreListItemValues(newItems: string[], original: FrontmatterValue | undefined): FrontmatterScalar[] {
  const unused = Array.isArray(original) ? [...original] : original === undefined ? [] : [original]
  return newItems.map((item) => {
    const index = unused.findIndex((value) => typeof value !== 'string' && String(value) === item)
    return index === -1 ? item : unused.splice(index, 1)[0]
  })
}

function reconcileListUpdate(
  newItems: FrontmatterScalar[],
  onUpdate: (key: string, value: FrontmatterValue) => void,
  onDelete: ((key: string) => void) | undefined,
  key: string,
) {
  if (newItems.length === 0) onDelete?.(key)
  else if (newItems.length === 1) onUpdate(key, newItems[0])
  else onUpdate(key, newItems)
}

function saveListProperty({
  key,
  newItems,
  typeArrayKeys,
  onUpdate,
  onDelete,
}: {
  key: string
  newItems: FrontmatterScalar[]
  typeArrayKeys: ReadonlySet<string>
  onUpdate: (key: string, value: FrontmatterValue) => void
  onDelete?: (key: string) => void
}) {
  if (newItems.length > 0 && typeArrayKeys.has(canonicalFrontmatterKey(key))) {
    onUpdate(key, newItems)
    return
  }
  reconcileListUpdate(newItems, onUpdate, onDelete, key)
}

function collectTypeMetadata(entries: VaultEntry[] | undefined) {
  const typeEntries = (entries ?? []).filter(e => e.isA === 'Type')
  const availableTypes = new Set<string>()
  const typeColorKeys: Record<string, string | null> = {}
  const typeIconKeys: Record<string, string | null> = {}
  for (const e of typeEntries) {
    if (availableTypes.has(e.title)) continue
    availableTypes.add(e.title)
    Reflect.set(typeColorKeys, e.title, e.color ?? null)
    Reflect.set(typeIconKeys, e.title, e.icon ?? null)
  }
  return {
    availableTypes: Array.from(availableTypes).sort((a, b) => a.localeCompare(b)),
    typeColorKeys,
    typeIconKeys,
  }
}

function deriveTypeInfo(entries: VaultEntry[] | undefined, entryIsA: string | null) {
  const metadata = collectTypeMetadata(entries)
  const customColorKey = entryIsA
    ? ((Reflect.get(metadata.typeColorKeys, entryIsA) as string | null | undefined) ?? null)
    : null
  return { ...metadata, customColorKey }
}

function collectVaultStatuses(entries: VaultEntry[] | undefined): string[] {
  const seen = new Set<string>()
  for (const e of entries ?? []) {
    if (e.status) seen.add(e.status)
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b))
}

function collectAllVaultTags(
  entries: VaultEntry[] | undefined,
  displayOverrides: Record<string, PropertyDisplayMode>,
): Record<string, string[]> {
  if (!entries) return {}
  const tagsByKey = new Map<string, Set<string>>()
  for (const entry of entries) {
    if (!entry.properties) continue
    for (const [key, value] of Object.entries(entry.properties)) {
      addTagValues(tagsByKey, key, value, displayOverrides)
    }
  }
  return toSortedTagRecord(tagsByKey)
}

function isVisibleProperty([key, value]: [string, FrontmatterValue]): boolean {
  return !isHiddenPropertyKey(key) && !containsWikilinks(value)
}

function frontmatterValueFromVaultProperty(value: VaultPropertyValue): FrontmatterValue {
  return Array.isArray(value) ? value.map(String) : value
}

function buildVisiblePropertyEntries(frontmatter: ParsedFrontmatter): PropertyEntry[] {
  const result: PropertyEntry[] = []
  const seen = new Set<string>()

  for (const [key, value] of Object.entries(frontmatter)) {
    if (!isVisibleProperty([key, value])) continue

    const canonicalKey = canonicalSystemMetadataKey(key)
    if (seen.has(canonicalKey)) continue
    seen.add(canonicalKey)
    result.push([key, value])
  }

  return result
}

function findTypeEntry(entries: VaultEntry[] | undefined, entryIsA: string | null): VaultEntry | undefined {
  if (!entryIsA || entryIsA === 'Type') return undefined
  return entries?.find((entry) => entry.isA === 'Type' && entry.title === entryIsA)
}

function isRelationshipSchemaKey(key: string): boolean {
  return isRelationshipKey(key)
}

function buildExistingFrontmatterKeys(frontmatter: ParsedFrontmatter): Set<string> {
  return new Set(Object.keys(frontmatter).map(canonicalFrontmatterKey))
}

function shouldSkipTypeDerivedKey(key: string, existingKeys: ReadonlySet<string>, seen: ReadonlySet<string>): boolean {
  const canonicalKey = canonicalFrontmatterKey(key)
  return existingKeys.has(canonicalKey) || seen.has(canonicalKey) || isRelationshipSchemaKey(key)
}

function buildTypeDerivedPropertyEntries({
  entries,
  entryIsA,
  frontmatter,
}: {
  entries: VaultEntry[] | undefined
  entryIsA: string | null
  frontmatter: ParsedFrontmatter
}): PropertyEntry[] {
  const typeEntry = findTypeEntry(entries, entryIsA)
  if (!typeEntry) return []

  const existingKeys = buildExistingFrontmatterKeys(frontmatter)
  const result: PropertyEntry[] = []
  const seen = new Set<string>()

  for (const [key, value] of Object.entries(typeEntry.properties ?? {})) {
    const canonicalKey = canonicalFrontmatterKey(key)
    if (shouldSkipTypeDerivedKey(key, existingKeys, seen)) continue
    const propertyValue = frontmatterValueFromVaultProperty(value)
    if (!isVisibleProperty([key, propertyValue])) continue
    seen.add(canonicalKey)
    result.push([key, propertyValue])
  }

  return result
}

function typeArraySchemaKeys(entries: VaultEntry[] | undefined, entryIsA: string | null): Set<string> {
  const typeEntry = findTypeEntry(entries, entryIsA)
  if (!typeEntry) return new Set()

  return new Set(
    Object.entries(typeEntry.properties ?? {})
      .filter(([, value]) => Array.isArray(value))
      .map(([key]) => canonicalFrontmatterKey(key)),
  )
}

function splitTypeDerivedPropertyEntries(entries: PropertyEntry[]) {
  const arrayEntries: PropertyEntry[] = []
  const placeholderEntries: PropertyEntry[] = []

  for (const [key, value] of entries) {
    if (Array.isArray(value)) arrayEntries.push([key, []])
    else placeholderEntries.push([key, value])
  }

  return { arrayEntries, placeholderEntries }
}

function addTagValues(
  tagsByKey: Map<string, Set<string>>,
  key: string,
  value: VaultPropertyValue,
  displayOverrides: Record<string, PropertyDisplayMode>,
) {
  const values = Array.isArray(value)
    ? value
    : getEffectiveDisplayMode(key, value, displayOverrides) === 'tags' && value !== null
      ? [value]
      : []
  if (values.length === 0) return

  let set = tagsByKey.get(key)
  if (!set) {
    set = new Set()
    tagsByKey.set(key, set)
  }

  for (const tag of values) {
    set.add(String(tag))
  }
}

function toSortedTagRecord(tagsByKey: Map<string, Set<string>>): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  for (const [key, set] of tagsByKey) {
    Reflect.set(result, key, Array.from(set).sort((a, b) => a.localeCompare(b)))
  }
  return result
}

function isHiddenPropertyKey(key: string): boolean {
  const canonicalKey = canonicalSystemMetadataKey(key)
  if (canonicalKey === '_icon') return false
  return SKIP_KEYS.has(key.toLowerCase()) || isSystemMetadataKey(key)
}

function parseAddedValue(rawValue: string, mode: PropertyDisplayMode): FrontmatterValue {
  if (mode === 'boolean') return rawValue.toLowerCase() === 'true'
  if (mode === 'number') return coerceNumberValue(rawValue)
  if (mode === 'tags') {
    const items = rawValue.split(',').map(s => s.trim()).filter(s => s)
    return items
  }
  return parseNewValue(rawValue)
}

function persistModeOverride(key: string, mode: PropertyDisplayMode | null) {
  if (mode === null) removeDisplayModeOverride(key)
  else saveDisplayModeOverride(key, mode)
}

function saveScalarProperty({
  key,
  newValue,
  frontmatter,
  displayOverrides,
  onUpdateProperty,
  onDeleteProperty,
}: {
  key: string
  newValue: string
  frontmatter: ParsedFrontmatter
  displayOverrides: Record<string, PropertyDisplayMode>
  onUpdateProperty: (key: string, value: FrontmatterValue) => void
  onDeleteProperty?: (key: string) => void
}) {
  const currentValue = (Reflect.get(frontmatter, key) as FrontmatterValue | undefined) ?? null
  const displayMode = getEffectiveDisplayMode(key, currentValue, displayOverrides)
  if (displayMode !== 'number') {
    onUpdateProperty(key, coerceValue(newValue))
    return
  }

  const trimmed = newValue.trim()
  if (trimmed === '') {
    onDeleteProperty?.(key)
    return
  }

  onUpdateProperty(key, coerceNumberValue(newValue))
}

function usePropertyDisplayOverrides(vaultPath: string | undefined) {
  const [legacyOverrides, setLegacyOverrides] = useState(() => loadDisplayModeOverrides())
  const ownerOverrides = useOwnerDisplayModeOverrides(vaultPath)
  const handleDisplayModeChange = useCallback((key: string, mode: PropertyDisplayMode | null) => {
    if (vaultPath !== undefined) {
      updateOwnerDisplayModeOverride(vaultPath, { property: key, mode })
      return
    }
    persistModeOverride(key, mode)
    setLegacyOverrides(loadDisplayModeOverrides())
  }, [vaultPath])
  return {
    displayOverrides: vaultPath === undefined ? legacyOverrides : ownerOverrides,
    handleDisplayModeChange,
  }
}

export interface PropertyPanelDeps {
  entries: VaultEntry[] | undefined
  entryIsA: string | null
  frontmatter: ParsedFrontmatter
  vaultPath?: string
  onUpdateProperty?: (key: string, value: FrontmatterValue) => void
  onDeleteProperty?: (key: string) => void
  onAddProperty?: (key: string, value: FrontmatterValue) => void
}

export function usePropertyPanelState(deps: PropertyPanelDeps) {
  const { entries, entryIsA, frontmatter, vaultPath, onUpdateProperty, onDeleteProperty, onAddProperty } = deps
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [showAddDialog, setShowAddDialog] = useState(false)
  const { displayOverrides, handleDisplayModeChange } = usePropertyDisplayOverrides(vaultPath)

  const { availableTypes, customColorKey, typeColorKeys, typeIconKeys } = useMemo(() => deriveTypeInfo(entries, entryIsA), [entries, entryIsA])
  const vaultStatuses = useMemo(() => collectVaultStatuses(entries), [entries])
  const vaultTagsByKey = useMemo(
    () => collectAllVaultTags(entries, displayOverrides),
    [displayOverrides, entries],
  )
  const typeArrayKeys = useMemo(() => typeArraySchemaKeys(entries, entryIsA), [entries, entryIsA])
  const derivedPropertyEntries = useMemo(
    () => buildTypeDerivedPropertyEntries({ entries, entryIsA, frontmatter }),
    [entries, entryIsA, frontmatter],
  )
  const { arrayEntries, placeholderEntries: typeDerivedPropertyEntries } = useMemo(
    () => splitTypeDerivedPropertyEntries(derivedPropertyEntries),
    [derivedPropertyEntries],
  )
  const propertyEntries = useMemo(
    () => [...buildVisiblePropertyEntries(frontmatter), ...arrayEntries],
    [arrayEntries, frontmatter],
  )

  const handleSaveValue = useCallback((key: string, newValue: string) => {
    setEditingKey(null)
    if (!onUpdateProperty) return
    saveScalarProperty({ key, newValue, frontmatter, displayOverrides, onUpdateProperty, onDeleteProperty })
  }, [displayOverrides, frontmatter, onDeleteProperty, onUpdateProperty])

  const handleSaveTypeDerivedValue = useCallback((key: string, newValue: string) => {
    setEditingKey(null)
    if (!onUpdateProperty || newValue.trim() === '') return
    saveScalarProperty({ key, newValue, frontmatter, displayOverrides, onUpdateProperty, onDeleteProperty })
  }, [displayOverrides, frontmatter, onDeleteProperty, onUpdateProperty])

  const handleSaveList = useCallback((key: string, newItems: string[]) => {
    if (!onUpdateProperty) return
    saveListProperty({
      key,
      newItems: restoreListItemValues(newItems, frontmatter[key]),
      typeArrayKeys,
      onUpdate: onUpdateProperty,
      onDelete: onDeleteProperty,
    })
  }, [frontmatter, onUpdateProperty, onDeleteProperty, typeArrayKeys])

  const handleAdd = useCallback((rawKey: string, rawValue: string, mode: PropertyDisplayMode) => {
    const key = rawKey.trim()
    if (!key || !onAddProperty) return
    onAddProperty(key, parseAddedValue(rawValue, mode))
    if (mode !== 'text') handleDisplayModeChange(key, mode)
    setShowAddDialog(false)
  }, [handleDisplayModeChange, onAddProperty])

  return {
    editingKey, setEditingKey, showAddDialog, setShowAddDialog, displayOverrides,
    availableTypes, customColorKey, typeColorKeys, typeIconKeys, vaultStatuses, vaultTagsByKey, propertyEntries, typeDerivedPropertyEntries,
    handleSaveValue, handleSaveTypeDerivedValue, handleSaveList, handleAdd, handleDisplayModeChange,
  }
}
