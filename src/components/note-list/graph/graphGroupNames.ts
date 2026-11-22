import type { GraphGroupName } from '../../../collections/collectionTypes'

/** A saved name is matched to a group again through this many of its best-connected notes. */
export const GROUP_NAME_MEMBERS = 10
export const MAX_GROUP_NAME_LENGTH = 80
/** Names of groups that no longer exist pile up otherwise; the oldest go first. */
const MAX_SAVED_NAMES = 100

type GroupNotes = { nodeIds: readonly string[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function groupNameFrom(value: unknown): GraphGroupName | null {
  if (!isRecord(value) || typeof value.name !== 'string' || !Array.isArray(value.members)) return null
  const name = value.name.trim().slice(0, MAX_GROUP_NAME_LENGTH)
  const members = value.members.filter((member): member is string => typeof member === 'string' && member !== '')
  return name && members.length > 0 ? { name, members: members.slice(0, GROUP_NAME_MEMBERS) } : null
}

/** Reads saved group names defensively: malformed entries are dropped. */
export function groupNamesFrom(value: unknown): GraphGroupName[] {
  if (!Array.isArray(value)) return []
  return value.map(groupNameFrom).filter((entry): entry is GraphGroupName => entry !== null).slice(-MAX_SAVED_NAMES)
}

interface Candidate {
  entry: number
  group: number
  overlap: number
}

function candidatesOf(groups: readonly GroupNotes[], saved: readonly GraphGroupName[]): Candidate[] {
  const sets = groups.map((group) => new Set(group.nodeIds))
  const found: Candidate[] = []
  saved.forEach(({ members }, entry) => {
    sets.forEach((notes, group) => {
      const overlap = members.filter((member) => notes.has(member)).length
      if (overlap > 0 && overlap * 2 >= members.length) found.push({ entry, group, overlap })
    })
  })
  return found.sort((left, right) => right.overlap - left.overlap || left.entry - right.entry || left.group - right.group)
}

/**
 * Pairs each saved name with the current group that holds at least half of its notes, largest overlap first,
 * each name and each group used once. Returns group position to saved entry position.
 */
export function matchGroupNames(groups: readonly GroupNotes[], saved: readonly GraphGroupName[]): Map<number, number> {
  const byGroup = new Map<number, number>()
  const taken = new Set<number>()
  for (const { entry, group } of candidatesOf(groups, saved)) {
    if (byGroup.has(group) || taken.has(entry)) continue
    byGroup.set(group, entry)
    taken.add(entry)
  }
  return byGroup
}

/** The saved name of each group, by position, or null where the group keeps its automatic name. */
export function resolveGroupNames(groups: readonly GroupNotes[], saved: readonly GraphGroupName[]): Array<string | null> {
  const byGroup = matchGroupNames(groups, saved)
  return groups.map((_, position) => saved[byGroup.get(position) ?? -1]?.name ?? null)
}

/** The group's best-connected notes, the ones a saved name is matched through. */
export function bestConnectedNotes(group: GroupNotes, degrees: ReadonlyMap<string, number>): string[] {
  const degreeOf = (id: string) => degrees.get(id) ?? 0
  return [...group.nodeIds]
    .sort((left, right) => degreeOf(right) - degreeOf(left) || left.localeCompare(right))
    .slice(0, GROUP_NAME_MEMBERS)
}

interface Rename {
  saved: readonly GraphGroupName[]
  groups: readonly GroupNotes[]
  /** Position of the renamed group. */
  position: number
  members: string[]
  /** Empty restores the automatic name. */
  name: string
}

/** The saved names after a rename: the entry that already names this group is replaced, never duplicated. */
export function renameGroup({ saved, groups, position, members, name }: Rename): GraphGroupName[] {
  const existing = matchGroupNames(groups, saved).get(position)
  const clean = name.trim().slice(0, MAX_GROUP_NAME_LENGTH)
  const others = saved.filter((_, index) => index !== existing)
  if (!clean) return others.slice()
  const entry = { name: clean, members }
  if (existing === undefined) return [...others, entry].slice(-MAX_SAVED_NAMES)
  return saved.map((candidate, index) => (index === existing ? entry : candidate))
}
