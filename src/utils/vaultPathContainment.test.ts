import { describe, expect, it } from 'vitest'
import { canWritePathToVault, isPathInsideVaultRoot } from './vaultPathContainment'

describe('vault path containment', () => {
  it('matches expanded note paths against tilde vault roots', () => {
    expect(canWritePathToVault(
      '/Users/sumi/Workspace/clients-vault/notes/example.md',
      '~/Workspace/clients-vault',
    )).toBe(true)
  })

  it('rejects expanded paths outside a tilde vault root', () => {
    expect(isPathInsideVaultRoot(
      '/Users/sumi/Workspace/clients-vault-archive/notes/example.md',
      '~/Workspace/clients-vault',
    )).toBe(false)
  })
})
