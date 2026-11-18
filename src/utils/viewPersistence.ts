import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import type { ViewDefinition, ViewFile } from '../types'
import { joinVaultPath, notePathsMatch } from './notePathIdentity'
import type { MutationTab } from './editorMutationFlush'
import { viewVaultPath } from './viewIdentity'
import { buildFilterGroupEdit, plainFilterDraft } from './viewFilterDraft'
import type { ViewDefinitionPatch, ViewPresentationPatch } from './viewSchema'

export interface ViewWriteReceipt { content: string; revision: string }

type ExistingViewMutation =
  | { kind: 'edit'; patch: ViewDefinitionPatch }
  | { kind: 'presentation'; patch: ViewPresentationPatch }

type ViewWriteTarget = { vaultPath: string; filename: string }

function writeTarget(view: ViewFile, fallbackVaultPath: string): ViewWriteTarget {
  return { vaultPath: viewVaultPath(view, fallbackVaultPath), filename: view.filename }
}

export function observedRevision(view: ViewFile): string {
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

export async function editSavedView(view: ViewFile, fallbackVaultPath: string, mutation: Extract<ExistingViewMutation, { kind: 'presentation' }>): Promise<ViewWriteReceipt>
export async function editSavedView(view: ViewFile, fallbackVaultPath: string, mutation: Extract<ExistingViewMutation, { kind: 'edit' }>): Promise<void | ViewWriteReceipt>
export async function editSavedView(
  view: ViewFile,
  fallbackVaultPath: string,
  mutation: ExistingViewMutation,
): Promise<void | ViewWriteReceipt> {
  const target = writeTarget(view, fallbackVaultPath)
  if (isTauri()) {
    const expectedRevision = observedRevision(view)
    const nativeMutation = mutation.kind === 'edit'
      ? { ...mutation, patch: nativeEditPatch(view, mutation.patch) }
      : mutation
    return invoke<ViewWriteReceipt>('save_view_cmd', { ...target, mutation: { ...nativeMutation, expectedRevision } })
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

export function viewPaths(view: ViewFile, fallback: string) {
  const nativeOwner = viewVaultPath(view, fallback)
  const owner = view.rootPath ?? nativeOwner
  const relativePath = 'views/' + view.filename
  return { owner, nativeOwner, logical: joinVaultPath(owner, relativePath), native: joinVaultPath(nativeOwner, relativePath) }
}

function candidateVaultPath(tab: MutationTab, paths: ReturnType<typeof viewPaths>) {
  const owner = tab.entry.workspace?.path ?? tab.base?.vaultPath
  return [paths.owner, paths.nativeOwner].some(root => notePathsMatch(root, owner)) ? undefined : owner
}

export async function rawViewPath(tab: MutationTab | undefined, view: ViewFile, paths: ReturnType<typeof viewPaths>) {
  if (!tab) return paths.native
  const path = tab.entry.path
  const otherOwner = candidateVaultPath(tab, paths)
  if (!otherOwner && [paths.native, paths.logical].some(known => notePathsMatch(path, known))) return path
  const candidateOwner = otherOwner ? { candidateVaultPath: otherOwner } : {}
  const matches = await invoke<boolean>('is_saved_view_file', {
    path, vaultPath: paths.nativeOwner, filename: view.filename, ...candidateOwner,
  })
  return matches ? path : paths.native
}
