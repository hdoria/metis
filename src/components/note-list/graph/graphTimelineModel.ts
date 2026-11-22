import type { GraphGroupName } from '../../../collections/collectionTypes'
import type { VaultEntry } from '../../../types'
import { type GraphCommunities, NO_GROUP } from './graphCommunities'
import { type DatedKind, entryDate } from './graphDatedNotes'
import { resolveGroupNames } from './graphGroupNames'
import type { VisibleGraph } from './graphModel'
import { type AxisTrim, axisTrim } from './graphTimelineRange'

/** One row of the timeline: a topic group of the Map, or the notes that link to no group (`NO_GROUP`, untitled). */
export interface TimelineLane {
  group: number
  /** The Map's color slot of the group, so a topic has the same color in both views. */
  slot: number
  title: string
  count: number
}

export interface TimelineDot {
  id: string
  entry: VaultEntry
  /** Position in `TimelineModel.lanes`. */
  lane: number
  /** Midnight UTC of the day the note is named after. */
  time: number
  kind: DatedKind
}

export interface TimelineModel {
  lanes: TimelineLane[]
  dots: TimelineDot[]
  /** The first and last dated note; 0 and 0 when there are none. */
  start: number
  end: number
  /** Set when a few early outliers would stretch the axis; the dots and range above are always the full ones. */
  trim: AxisTrim | null
}

interface TimelineSource {
  /** Every note the filters leave, dated ones included, and the links between them. */
  all: VisibleGraph
  /** The topic groups of the notes that are not dated, as the Map detects them. */
  communities: GraphCommunities
  groupNames: readonly GraphGroupName[]
}

type DatedNote = { entry: VaultEntry; time: number; kind: DatedKind }

function datedNotes(all: VisibleGraph): Map<string, DatedNote> {
  const dated = new Map<string, DatedNote>()
  for (const { id, entry } of all.nodes) {
    const date = entryDate(entry)
    if (date) dated.set(id, { entry, ...date })
  }
  return dated
}

/** For each dated note, how many of its links go into each group. */
function linksIntoGroups(all: VisibleGraph, dated: ReadonlyMap<string, DatedNote>, communities: GraphCommunities): Map<string, Map<number, number>> {
  const counts = new Map<string, Map<number, number>>()
  const count = (note: string, other: string) => {
    const group = communities.groupOf.get(other) ?? NO_GROUP
    if (!dated.has(note) || group === NO_GROUP) return
    const perGroup = counts.get(note) ?? new Map<number, number>()
    perGroup.set(group, (perGroup.get(group) ?? 0) + 1)
    counts.set(note, perGroup)
  }
  for (const { source, target } of all.edges) {
    count(source, target)
    count(target, source)
  }
  return counts
}

/** The group a note links to most; a tie goes to the bigger group (the smaller index); no link into a group gives NO_GROUP. */
function topGroup(counts: ReadonlyMap<number, number> | undefined): number {
  const ranked = [...(counts ?? [])].sort(([leftGroup, leftCount], [rightGroup, rightCount]) => rightCount - leftCount || leftGroup - rightGroup)
  return ranked[0]?.[0] ?? NO_GROUP
}

function laneOrder(left: { group: number; count: number }, right: { group: number; count: number }): number {
  return Number(left.group === NO_GROUP) - Number(right.group === NO_GROUP) || right.count - left.count || left.group - right.group
}

function laneTitles({ communities, groupNames }: Pick<TimelineSource, 'communities' | 'groupNames'>): string[] {
  const saved = resolveGroupNames(communities.groups, groupNames)
  return communities.groups.map((group, position) => saved[position] ?? group.title)
}

function lanesOf(groupOfDot: ReadonlyMap<string, number>, source: TimelineSource): TimelineLane[] {
  const counts = new Map<number, number>()
  for (const group of groupOfDot.values()) counts.set(group, (counts.get(group) ?? 0) + 1)
  const titles = laneTitles(source)
  return [...counts]
    .map(([group, count]) => ({ group, count, slot: source.communities.groups[group]?.slot ?? NO_GROUP, title: titles[group] ?? '' }))
    .sort(laneOrder)
}

function timeRange(dots: readonly TimelineDot[]): { start: number; end: number } {
  if (dots.length === 0) return { start: 0, end: 0 }
  let start = Number.POSITIVE_INFINITY
  let end = Number.NEGATIVE_INFINITY
  for (const { time } of dots) {
    start = Math.min(start, time)
    end = Math.max(end, time)
  }
  return { start, end }
}

/**
 * The dated notes over time, one lane per topic group (biggest first, empty lanes left out, the notes that
 * link to no group in a last lane). A dated note sits in the lane of the group it links to most.
 */
export function buildTimeline(source: TimelineSource): TimelineModel {
  const dated = datedNotes(source.all)
  const links = linksIntoGroups(source.all, dated, source.communities)
  const groupOfDot = new Map([...dated.keys()].map((id) => [id, topGroup(links.get(id))]))
  const lanes = lanesOf(groupOfDot, source)
  const laneOfGroup = new Map(lanes.map((lane, position) => [lane.group, position]))
  const dots = [...dated].map(([id, note]) => ({ id, ...note, lane: laneOfGroup.get(groupOfDot.get(id) ?? NO_GROUP) ?? 0 }))
  return { lanes, dots, ...timeRange(dots), trim: axisTrim(dots.map(({ time }) => time)) }
}
