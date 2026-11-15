import { describe, expect, it } from 'vitest'
import { pathStem, pathStemMatchesTarget } from './pathStem'

describe('pathStem', () => {
  it('strips the markdown extension and normalizes separators', () => {
    expect(pathStem('C:\\vaults\\work\\projects\\plan.md')).toBe('C:/vaults/work/projects/plan')
  })
})

describe('pathStemMatchesTarget', () => {
  it('matches a vault-relative target under any vault root', () => {
    expect(pathStemMatchesTarget('/home/user/notes/projects/plan.md', 'projects/plan')).toBe(true)
    expect(pathStemMatchesTarget('/srv/other-root/projects/plan.md', 'projects/plan')).toBe(true)
    expect(pathStemMatchesTarget('C:\\vault\\projects\\plan.md', 'projects/plan')).toBe(true)
  })

  it('requires whole trailing path segments', () => {
    expect(pathStemMatchesTarget('/vault/old-projects/plan.md', 'projects/plan')).toBe(false)
    expect(pathStemMatchesTarget('/vault/projects/plan-b.md', 'projects/plan')).toBe(false)
  })

  it('does not match an empty target', () => {
    expect(pathStemMatchesTarget('/vault/plan.md', '')).toBe(false)
  })
})
