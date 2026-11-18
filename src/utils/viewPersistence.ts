import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import type { ViewDefinition, ViewFile } from '../types'
import { viewVaultPath } from './viewIdentity'
import type { ViewDefinitionPatch, ViewPresentationPatch } from './viewSchema'

type ExistingViewMutation =
  | { kind: 'edit'; patch: ViewDefinitionPatch }
  | { kind: 'presentation'; patch: ViewPresentationPatch }

type ViewWriteTarget = { vaultPath: string; filename: string }

function writeTarget(view: ViewFile, fallbackVaultPath: string): ViewWriteTarget {
  return { vaultPath: viewVaultPath(view, fallbackVaultPath), filename: view.filename }
}

function observedRevision(view: ViewFile): string {
  if (!view.revision) throw new Error('missing')
  return view.revision
}

export async function createSavedView(target: ViewWriteTarget, definition: ViewDefinition): Promise<void> {
  if (isTauri()) {
    await invoke('save_view_cmd', { ...target, mutation: { kind: 'create', definition } })
  } else {
    await mockInvoke('save_view_cmd', { ...target, definition })
  }
}

export async function editSavedView(
  view: ViewFile,
  fallbackVaultPath: string,
  mutation: ExistingViewMutation,
): Promise<void> {
  const target = writeTarget(view, fallbackVaultPath)
  if (isTauri()) {
    await invoke('save_view_cmd', {
      ...target,
      mutation: { ...mutation, expectedRevision: observedRevision(view) },
    })
  } else if (mutation.kind === 'edit') {
    await mockInvoke('save_view_cmd', { ...target, definition: { ...view.definition, ...mutation.patch } })
  } else {
    throw new Error('unavailable')
  }
}

export async function deleteSavedView(view: ViewFile, fallbackVaultPath: string): Promise<void> {
  const target = writeTarget(view, fallbackVaultPath)
  if (isTauri()) {
    await invoke('delete_view_cmd', { ...target, expectedRevision: observedRevision(view) })
  } else {
    await mockInvoke('delete_view_cmd', target)
  }
}
