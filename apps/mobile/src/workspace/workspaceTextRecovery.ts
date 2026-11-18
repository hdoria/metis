import { optionalNativeWorkspaceAccessModule, type NativeWorkspaceAccessModule } from './nativeWorkspaceAccess'
import { runNativeWorkspaceMutation } from './nativeWorkspaceMutation'
import { WorkspaceViewSourceChanged, WorkspaceViewWriteRefused, type WorkspaceTextBatchWriter, type WorkspaceTextChange } from './workspaceTextBatch'

type NativeTextRecovery = Pick<NativeWorkspaceAccessModule,
  'createWorkspaceOperationId' | 'saveWorkspaceText' | 'saveWorkspaceTexts' |
  'recoverWorkspaceText' | 'supportsGuardedWorkspaceText'
>

function nativeTextChange({ path, content, expectedSource }: WorkspaceTextChange): Record<string, string> {
  if (expectedSource === null) return { path, content, sourceExpectation: 'absent' }
  if (expectedSource !== undefined) return { path, content, sourceExpectation: 'exact', expectedSource }
  return { path, content }
}

export function nativeWorkspaceTextBatchWriter(
  module: NativeTextRecovery | null = optionalNativeWorkspaceAccessModule(),
): WorkspaceTextBatchWriter | undefined {
  if (!module) return undefined
  return (root, changes) => {
    const guarded = changes.some(({ expectedSource }) => expectedSource !== undefined)
    if (guarded && (!module.saveWorkspaceTexts || !module.createWorkspaceOperationId || !module.supportsGuardedWorkspaceText?.())) {
      throw new WorkspaceViewWriteRefused('nativeTextRecoveryUnavailable')
    }
    if (!module.saveWorkspaceTexts || !module.createWorkspaceOperationId) throw new Error('nativeTextRecoveryUnavailable')
    const key = JSON.stringify(['text-batch', root, changes])
    const perform = module.saveWorkspaceTexts
    let sourceChanged = false
    return runNativeWorkspaceMutation(module, key, module.createWorkspaceOperationId, async (identifier) => {
      sourceChanged = await perform(root, changes.map(nativeTextChange), identifier) === false
    }).then(() => {
      if (sourceChanged) throw new WorkspaceViewSourceChanged()
    })
  }
}

export function writeNativeWorkspaceText(
  root: string, path: string, content: string,
  module: NativeTextRecovery | null = optionalNativeWorkspaceAccessModule(),
): Promise<void> | null {
  if (!module) return null
  if (!module.saveWorkspaceText || !module.createWorkspaceOperationId) throw new Error('nativeTextRecoveryUnavailable')
  const key = JSON.stringify(['text', root, path, content])
  const perform = module.saveWorkspaceText
  return runNativeWorkspaceMutation(module, key, module.createWorkspaceOperationId,
    (identifier) => perform(root, path, content, identifier))
}

export function recoverNativeWorkspaceText(
  root: string,
  module: NativeTextRecovery | null = optionalNativeWorkspaceAccessModule(),
): boolean {
  if (!root.startsWith('file:')) return false
  if (!module) return false
  if (!module.recoverWorkspaceText) throw new Error('nativeTextRecoveryUnavailable')
  return module.recoverWorkspaceText(root)
}
