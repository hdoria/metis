import { useMemo } from 'react'
import type { GraphGroupName } from '../../../collections/collectionTypes'
import type { GraphCommunities } from './graphCommunities'
import { bestConnectedNotes, renameGroup, resolveGroupNames } from './graphGroupNames'
import type { VisibleGraph } from './graphModel'

interface GroupNamesSource {
  communities: GraphCommunities
  visible: VisibleGraph
  saved: GraphGroupName[]
  onChange: (names: GraphGroupName[]) => void
}

/**
 * The title of each group, by position: the name the owner saved when a saved name still matches the group,
 * else the automatic one (its best-connected note). Names are display-only, so a rename changes nothing the
 * detection or the layout reads.
 */
export function useGroupNames({ communities, visible, saved, onChange }: GroupNamesSource) {
  const titles = useMemo(() => {
    const noteTitles = new Map(visible.nodes.map((node) => [node.id, node.entry.title]))
    const chosen = resolveGroupNames(communities.groups, saved)
    return communities.groups.map((group, position) => chosen[position] ?? noteTitles.get(group.hubId) ?? group.title)
  }, [communities, saved, visible])
  const rename = ({ position, name }: { position: number; name: string }) => {
    const group = communities.groups[position]
    if (!group) return
    const degrees = new Map(visible.nodes.map((node) => [node.id, node.degree]))
    onChange(renameGroup({ saved, groups: communities.groups, position, members: bestConnectedNotes(group, degrees), name }))
  }
  return { titles, rename }
}
