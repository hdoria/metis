import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { VaultEntry, ViewFile } from '../../types'
import { buildKanbanColumns, editableColumnOrder, kanbanCardKey, kanbanOwner } from '../../collections/kanbanGrouping'
import type { CardSnapshot, InspectKanbanCardsRequest, KanbanDisplayModeOverrides } from '../../collections/kanbanTypes'
import { defaultKanbanSettings, kanbanPropertyIdentity, presentationFromViewDefinition } from '../../collections/presentationConfig'
import { readOwnerDisplayModeOverrides, subscribeOwnerDisplayModeChanges } from '../../hooks/useVaultConfig'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import { viewIdentityKey } from '../../utils/viewIdentity'

export interface KanbanCardsOptions {
  view: ViewFile | null | undefined
  enabled: boolean
  filtered: readonly VaultEntry[]
  searched: readonly VaultEntry[]
  vaultPath: string
  /** Inspect a proposed property before writing it to the View. */
  property?: string
  contentGeneration: number
}

type OwnerMembership = [vaultPath: string, paths: string[]][]
type OwnerPolicies = (KanbanDisplayModeOverrides | null)[]
const BATCH_SIZE = 64
const EMPTY_SNAPSHOTS: ReadonlyMap<string, CardSnapshot> = new Map()

/** Membership is independent of display order, search, and optimistic indexed values. */
function membershipKey(entries: readonly VaultEntry[], vaultPath: string): string {
  const members = new Map<string, Set<string>>()
  for (const entry of entries.filter(isMarkdownEntry)) {
    const owner = kanbanOwner(entry, vaultPath)
    const paths = members.get(owner) ?? new Set<string>()
    paths.add(entry.path)
    members.set(owner, paths)
  }
  return JSON.stringify([...members.keys()].sort().map(owner => [owner, [...members.get(owner)!].sort()]))
}

function ownerPolicy(owner: string): KanbanDisplayModeOverrides | null {
  if (!owner) return null
  try {
    const modes = readOwnerDisplayModeOverrides(owner)
    return Object.fromEntries(Object.keys(modes).sort().map(key => [key, modes[key]]))
  } catch {
    return null
  }
}

function useOwnerPolicies(members: OwnerMembership): OwnerPolicies {
  const subscribe = useCallback((notify: () => void) => subscribeOwnerDisplayModeChanges(owner => {
    if (owner === null || members.some(([root]) => root === owner)) notify()
  }), [members])
  const read = useCallback(() => JSON.stringify(members.map(([owner]) => ownerPolicy(owner))), [members])
  const signature = useSyncExternalStore(subscribe, read)
  return useMemo(() => JSON.parse(signature) as OwnerPolicies, [signature])
}

async function inspectBatch(request: InspectKanbanCardsRequest): Promise<CardSnapshot[]> {
  try {
    const cards = await invoke<CardSnapshot[]>('inspect_kanban_cards', { ...request })
    return cards.filter(card => card.vaultPath === request.vaultPath && request.paths.includes(card.path))
  } catch {
    return []
  }
}

async function inspectOwner(request: InspectKanbanCardsRequest, isCurrent: () => boolean): Promise<CardSnapshot[]> {
  const cards: CardSnapshot[] = []
  for (let offset = 0; offset < request.paths.length; offset += BATCH_SIZE) {
    const paths = request.paths.slice(offset, offset + BATCH_SIZE)
    cards.push(...await inspectBatch({ ...request, paths }))
    if (!isCurrent()) break
  }
  return cards
}

interface InspectionPlan {
  scope: string
  property: string
  members: OwnerMembership
  policies: OwnerPolicies
}

function useInspection(plan: InspectionPlan) {
  // Retain only current owner requests, so a policy change rereads just its owner.
  const pending = useRef({ scope: '', owners: new Map<string, Promise<CardSnapshot[]>>() })
  useEffect(() => {
    const requests = pending.current
    return () => requests.owners.clear()
  }, [])
  const [published, setPublished] = useState<{ plan: InspectionPlan; snapshots: Map<string, CardSnapshot> }>()
  useEffect(() => {
    let active = true
    const current = new Map<string, Promise<CardSnapshot[]>>()
    plan.members.forEach(([vaultPath, paths], index) => {
      const displayModeOverrides = plan.policies[index]
      if (!displayModeOverrides) return
      const key = JSON.stringify([vaultPath, displayModeOverrides])
      const previous = pending.current.scope === plan.scope ? pending.current.owners.get(key) : undefined
      const request = { vaultPath, paths, property: plan.property, displayModeOverrides }
      const task: Promise<CardSnapshot[]> = previous ?? inspectOwner(request, () => pending.current.owners.get(key) === task)
      current.set(key, task)
    })
    pending.current.scope = plan.scope
    pending.current.owners = current
    if (!plan.members.length) return
    void Promise.all(current.values()).then(batches => {
      if (!active) return
      const snapshots = new Map(batches.flat().map(card => [kanbanCardKey(card.vaultPath, card.path), card]))
      setPublished({ plan, snapshots })
    })
    return () => { active = false }
  }, [plan])
  if (!plan.members.length) return EMPTY_SNAPSHOTS
  return published?.plan === plan ? published.snapshots : null
}

function useInspectionPlan(options: KanbanCardsOptions, property: string, active: boolean) {
  const { view, vaultPath, contentGeneration, filtered } = options
  const membership = useMemo(() => active ? membershipKey(filtered, vaultPath) : '[]', [active, filtered, vaultPath])
  const members = useMemo(() => JSON.parse(membership) as OwnerMembership, [membership])
  const policies = useOwnerPolicies(members)
  const viewId = view ? viewIdentityKey(view) : null
  const scope = useMemo(() => JSON.stringify([viewId, view?.sourceVaultPath, vaultPath, view?.revision, property, contentGeneration, membership]),
    [viewId, view?.sourceVaultPath, vaultPath, view?.revision, property, contentGeneration, membership])
  return useMemo(() => ({ scope, property, members, policies }), [scope, property, members, policies])
}

function candidateProperties(snapshots: ReadonlyMap<string, CardSnapshot>) {
  const keys = new Set<string>(['status'])
  for (const card of snapshots.values()) {
    for (const key of card.candidateTextKeys) keys.add(kanbanPropertyIdentity(key))
  }
  return [...keys]
}

function completeMembership(members: OwnerMembership, snapshots: ReadonlyMap<string, CardSnapshot>) {
  return members.every(([owner, paths]) => paths.every(path => !!snapshots.get(kanbanCardKey(owner, path))?.revision))
}

function savedSettings(view: KanbanCardsOptions['view']) {
  return (view && presentationFromViewDefinition(view.definition).kanban) ?? defaultKanbanSettings()
}

export function useKanbanCards(options: KanbanCardsOptions) {
  const { view, enabled, filtered, searched, vaultPath } = options
  const settings = useMemo(() => savedSettings(view), [view])
  const property = kanbanPropertyIdentity(options.property ?? settings.property)
  const active = enabled && !!view
  const plan = useInspectionPlan(options, property, active)
  const published = useInspection(plan)
  const snapshots = published ?? EMPTY_SNAPSHOTS
  const columns = useMemo(() => active ? buildKanbanColumns({
    vaultPath, filtered, searched, snapshots, columnOrder: settings.property === property ? settings.columnOrder : [],
  }) : [], [active, vaultPath, filtered, searched, snapshots, settings, property])
  const candidateKeys = useMemo(() => candidateProperties(snapshots), [snapshots])
  const inspectionComplete = active && completeMembership(plan.members, snapshots)
  return { columns, property, candidateKeys, inspectionComplete, inspectionSettled: active && published !== null, editableOrder: editableColumnOrder(columns) }
}
