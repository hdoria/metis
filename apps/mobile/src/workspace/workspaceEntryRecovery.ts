import { optionalNativeWorkspaceAccessModule, type NativeWorkspaceAccessModule } from './nativeWorkspaceAccess'
import { runNativeWorkspaceMutation } from './nativeWorkspaceMutation'
import { WorkspaceViewSourceChanged, WorkspaceViewWriteRefused } from './workspaceTextBatch'

type EntryChange = { path: string; toPath?: string; directory: boolean }
type NativeEntryRecovery = {
  createWorkspaceOperationId?: () => string
  changeWorkspaceEntry?: (root: string, path: string, toPath: string | null, directory: boolean, identifier: string) => Promise<void>
}

export function changeNativeWorkspaceEntry(
  root: string, change: EntryChange,
  module: NativeEntryRecovery | null = optionalNativeWorkspaceAccessModule(),
): Promise<void> | null {
  if (!module) return null
  if (!module.changeWorkspaceEntry || !module.createWorkspaceOperationId) throw new Error('nativeEntryRecoveryUnavailable')
  const key = JSON.stringify(['entry', root, change.path, change.toPath ?? null, change.directory])
  const perform = module.changeWorkspaceEntry
  return runNativeWorkspaceMutation(module, key, module.createWorkspaceOperationId,
    (identifier) => perform(root, change.path, change.toPath ?? null, change.directory, identifier))
}


export function nativeWorkspaceViewDeleter(
  module: Pick<NativeWorkspaceAccessModule, 'deleteWorkspaceView' | 'createWorkspaceOperationId'> | null = optionalNativeWorkspaceAccessModule(),
) {
  if (!module) return undefined
  return (root: string, path: string, expectedSource: string) => {
    const { deleteWorkspaceView, createWorkspaceOperationId } = module
    if (!deleteWorkspaceView || !createWorkspaceOperationId) {
      throw new WorkspaceViewWriteRefused('nativeEntryRecoveryUnavailable')
    }
    const key = JSON.stringify(['delete-view', root, path, expectedSource])
    let sourceChanged = false
    return runNativeWorkspaceMutation(module, key, createWorkspaceOperationId, async (identifier) => {
      sourceChanged = await deleteWorkspaceView(root, path, expectedSource, identifier) === false
    }).then(() => {
      if (sourceChanged) throw new WorkspaceViewSourceChanged()
    })
  }
}
