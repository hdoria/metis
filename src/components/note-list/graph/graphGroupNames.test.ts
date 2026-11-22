import { describe, expect, it } from 'vitest'
import { bestConnectedNotes, groupNamesFrom, matchGroupNames, MAX_GROUP_NAME_LENGTH, renameGroup, resolveGroupNames } from './graphGroupNames'

const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => `${prefix}${index}`)
const groupOf = (prefix: string, count = 12) => ({ nodeIds: ids(prefix, count) })

describe('groupNamesFrom', () => {
  it('keeps well-formed entries and drops malformed ones', () => {
    const read = groupNamesFrom([
      { name: ' AI courses ', members: ['a', 'b'] },
      { name: 'No members', members: [] },
      { name: 3, members: ['a'] },
      { members: ['a'] },
      { name: 'x', members: 'a' },
      'nope',
      null,
      { name: '   ', members: ['a'] },
    ])
    expect(read).toEqual([{ name: 'AI courses', members: ['a', 'b'] }])
  })

  it('caps the name length and the member count, and ignores non-arrays', () => {
    const [entry] = groupNamesFrom([{ name: 'n'.repeat(200), members: ids('m', 30) }])
    expect(entry?.name).toHaveLength(MAX_GROUP_NAME_LENGTH)
    expect(entry?.members).toHaveLength(10)
    expect(groupNamesFrom({})).toEqual([])
    expect(groupNamesFrom(undefined)).toEqual([])
  })
})

describe('resolveGroupNames', () => {
  it('names the group that holds the same notes', () => {
    const groups = [groupOf('a'), groupOf('b')]
    expect(resolveGroupNames(groups, [{ name: 'Second', members: ids('b', 10) }])).toEqual([null, 'Second'])
  })

  it('follows a group that lost some of its notes, down to half', () => {
    const drifted = { nodeIds: [...ids('a', 5), ...ids('z', 8)] }
    const entry = { name: 'Kept', members: ids('a', 10) }
    expect(resolveGroupNames([drifted], [entry])).toEqual(['Kept'])
    expect(resolveGroupNames([{ nodeIds: [...ids('a', 4), ...ids('z', 8)] }], [entry])).toEqual([null])
  })

  it('leaves groups with no match on their automatic name', () => {
    expect(resolveGroupNames([groupOf('a')], [{ name: 'Elsewhere', members: ids('q', 10) }])).toEqual([null])
    expect(resolveGroupNames([groupOf('a')], [])).toEqual([null])
  })

  it('gives a group to the entry that overlaps it most when two compete', () => {
    const groups = [{ nodeIds: [...ids('a', 6), ...ids('b', 6)] }]
    const weak = { name: 'Weak', members: [...ids('a', 5), ...ids('x', 5)] }
    const strong = { name: 'Strong', members: ids('b', 6) }
    expect(resolveGroupNames(groups, [weak, strong])).toEqual(['Strong'])
  })

  it('uses each entry once, for the group it overlaps most', () => {
    const groups = [{ nodeIds: ids('a', 6) }, { nodeIds: ids('a', 10) }]
    const entry = { name: 'Shared', members: ids('a', 10) }
    expect([...matchGroupNames(groups, [entry])]).toEqual([[1, 0]])
  })
})

describe('bestConnectedNotes', () => {
  it('takes the ten notes with most links, ties by id', () => {
    const degrees = new Map(ids('n', 15).map((id, index) => [id, index]))
    degrees.set('n3', 14)
    const best = bestConnectedNotes({ nodeIds: ids('n', 15) }, degrees)
    expect(best).toHaveLength(10)
    expect(best[0]).toBe('n14')
    expect(best[1]).toBe('n3')
    expect(best).not.toContain('n0')
  })
})

describe('renameGroup', () => {
  const groups = [groupOf('a'), groupOf('b')]
  const saved = [{ name: 'Old', members: ids('a', 10) }]

  it('replaces the entry that already names the group', () => {
    const next = renameGroup({ saved, groups, position: 0, members: ids('a', 10), name: ' New ' })
    expect(next).toEqual([{ name: 'New', members: ids('a', 10) }])
  })

  it('appends an entry for a group with no saved name', () => {
    const next = renameGroup({ saved, groups, position: 1, members: ids('b', 10), name: 'Other' })
    expect(next.map((entry) => entry.name)).toEqual(['Old', 'Other'])
  })

  it('restores the automatic name with an empty name', () => {
    expect(renameGroup({ saved, groups, position: 0, members: ids('a', 10), name: '  ' })).toEqual([])
    expect(renameGroup({ saved, groups, position: 1, members: ids('b', 10), name: '' })).toEqual(saved)
  })
})
