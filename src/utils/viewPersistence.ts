import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import type { ViewDefinition, ViewFile } from '../types'
import { viewVaultPath } from './viewIdentity'
import { buildFilterGroupEdit, plainFilterDraft } from './viewFilterDraft'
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

function nativeEditPatch(view: ViewFile, patch: ViewDefinitionPatch) {
  const { filters, ...fields } = patch
  const filterEdit = filters ? buildFilterGroupEdit(view.definition.filters, filters) : undefined
  return filterEdit ? { ...fields, filters: filterEdit } : fields
}

export async function editSavedView(
  view: ViewFile,
  fallbackVaultPath: string,
  mutation: ExistingViewMutation,
): Promise<void> {
  const target = writeTarget(view, fallbackVaultPath)
  if (isTauri()) {
    const expectedRevision = observedRevision(view)
    const nativeMutation = mutation.kind === 'edit'
      ? { ...mutation, patch: nativeEditPatch(view, mutation.patch) }
      : mutation
    await invoke('save_view_cmd', { ...target, mutation: { ...nativeMutation, expectedRevision } })
  } else if (mutation.kind === 'edit') {
    const definition = { ...view.definition, ...mutation.patch }
    await mockInvoke('save_view_cmd', { ...target, definition: { ...definition, filters: plainFilterDraft(definition.filters) } })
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
