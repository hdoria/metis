import { describe, expect, it } from 'vitest'
import { viewCreationVaultPath } from './viewTargetVault'

describe('viewCreationVaultPath', () => {
  it('creates new views in the default workspace when multiple workspaces are mounted', () => {
    expect(viewCreationVaultPath({
      fallbackVaultPath: '/portent',
      graphDefaultWorkspacePath: '/sumi',
      multiWorkspaceEnabled: true,
    })).toBe('/sumi')
  })

  it('keeps edited views in their owning vault', () => {
    expect(viewCreationVaultPath({
      editingRootPath: '/clients',
      fallbackVaultPath: '/portent',
      graphDefaultWorkspacePath: '/sumi',
      multiWorkspaceEnabled: true,
    })).toBe('/clients')
  })

  it('uses the active vault when workspace mounting is disabled', () => {
    expect(viewCreationVaultPath({
      fallbackVaultPath: '/portent',
      graphDefaultWorkspacePath: '/sumi',
      multiWorkspaceEnabled: false,
    })).toBe('/portent')
  })
})
