import { describe, expect, it, vi } from 'vitest'
import {
  nativeWorkspaceSelectionFromDirectory,
  pickNativeWorkspaceDirectoryWithDependencies,
  pickNativeWorkspaceDirectoryWithPicker,
  restoreNativeWorkspaceDirectory,
} from './nativeWorkspacePicker'
import type { NativeWorkspaceAccessModule } from './nativeWorkspaceAccess'

describe('native workspace picker', () => {
  const managedSumiRecord = {
    index: {
      directories: ['Writing'],
      files: [{
        absolutePath: 'file:///managed/Metis%20Vault/Writing/Launch%20note.md',
        content: '# Launch note\n',
        createdAt: null,
        modifiedAt: 2,
        relativePath: 'Writing/Launch note.md',
        size: 14,
      }],
    },
    label: 'Sumi',
    uri: 'file:///managed/Metis%20Vault/',
  }
  const managedSumiSelection = {
    index: managedSumiRecord.index,
    vaultAlias: 'sumi',
    vaultLabel: 'Sumi',
    vaultRootUri: managedSumiRecord.uri,
  }

  function accessModule(
    overrides: Partial<NativeWorkspaceAccessModule> = {},
  ): NativeWorkspaceAccessModule {
    return {
      importWorkspace: vi.fn(),
      restoreWorkspace: vi.fn(),
      ...overrides,
    }
  }

  it('builds native repository requests from picked directories', () => {
    expect(nativeWorkspaceSelectionFromDirectory({
      name: 'Sumi',
      uri: 'file:///Users/sumi/sumi/',
    })).toEqual({
      vaultAlias: 'sumi',
      vaultLabel: 'Sumi',
      vaultRootUri: 'file:///Users/sumi/sumi/',
    })
  })

  it('derives a decoded vault label when the picker omits a directory name', () => {
    expect(nativeWorkspaceSelectionFromDirectory({
      uri: 'file:///Users/sumi/Work%20Vault/',
    })).toEqual({
      vaultAlias: 'work-vault',
      vaultLabel: 'Work Vault',
      vaultRootUri: 'file:///Users/sumi/Work%20Vault/',
    })
  })

  it('treats picker cancellation as no selected vault', async () => {
    await expect(pickNativeWorkspaceDirectoryWithPicker(async () => {
      throw new Error('cancelled')
    })).resolves.toBeNull()
  })

  it('keeps picked directories session-scoped when the import module is unavailable', async () => {
    await expect(pickNativeWorkspaceDirectoryWithPicker(async () => ({
      name: 'Sumi',
      uri: 'file:///Users/sumi/sumi/',
    }))).resolves.toEqual({
      vaultAlias: 'sumi',
      vaultLabel: 'Sumi',
      vaultRootUri: 'file:///Users/sumi/sumi/',
    })
  })

  it('uses the standalone native picker without invoking Expo file-system APIs', async () => {
    const pickDirectory = vi.fn()
    const module = accessModule({
      pickAndImportWorkspace: vi.fn().mockResolvedValue(managedSumiRecord),
    })

    await expect(pickNativeWorkspaceDirectoryWithDependencies(pickDirectory, module))
      .resolves.toEqual(managedSumiSelection)
    expect(pickDirectory).not.toHaveBeenCalled()
  })

  it('falls back to the Expo picker when the native picker is unavailable', async () => {
    const pickDirectory = vi.fn().mockResolvedValue({ name: 'Sumi', uri: 'file:///Sumi/' })
    const module = accessModule({
      importWorkspace: vi.fn().mockResolvedValue(managedSumiRecord),
    })

    await expect(pickNativeWorkspaceDirectoryWithDependencies(pickDirectory, module))
      .resolves.toEqual(managedSumiSelection)
    expect(pickDirectory).toHaveBeenCalledOnce()
  })

  it('does not open the original folder when a managed import fails', async () => {
    const pickDirectory = vi.fn().mockResolvedValue({ name: 'Sumi', uri: 'file:///original/' })
    const module = accessModule({ importWorkspace: vi.fn().mockResolvedValue(null) })
    await expect(pickNativeWorkspaceDirectoryWithDependencies(pickDirectory, module))
      .rejects.toThrow('workspaceImportFailed')
  })

  it('uses session access only when no native importer exists', async () => {
    const pickDirectory = vi.fn().mockResolvedValue({ name: 'Sumi', uri: 'file:///original/' })
    await expect(pickNativeWorkspaceDirectoryWithDependencies(pickDirectory, null))
      .resolves.toMatchObject({ vaultRootUri: 'file:///original/' })
  })

  it('restores a managed native workspace without reopening the picker', async () => {
    const module = accessModule({
      pickAndImportWorkspace: vi.fn().mockResolvedValue(null),
      restoreWorkspace: vi.fn().mockResolvedValue({
        index: managedSumiRecord.index,
        label: 'Work Vault',
        uri: 'file:///managed/Metis%20Vault/',
      }),
    })

    await expect(restoreNativeWorkspaceDirectory(module)).resolves.toEqual({
      index: managedSumiRecord.index,
      vaultAlias: 'work-vault',
      vaultLabel: 'Work Vault',
      vaultRootUri: 'file:///managed/Metis%20Vault/',
    })
  })
})
