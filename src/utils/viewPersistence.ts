import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import type { ViewDefinition, ViewFile } from '../types'
import { viewVaultPath } from './viewIdentity'
import { buildFilterGroupEdit, plainFilterDraft } from './viewFilterDraft'
import type { ViewDefinitionPatch } from './viewSchema'

export interface ViewWriteReceipt { content: string; revision: string }

type ExistingViewMutation = { kind: 'edit'; patch: ViewDefinitionPatch }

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

export async function editSavedView(
  view: ViewFile,
  fallbackVaultPath: string,
  mutation: ExistingViewMutation,
): Promise<void | ViewWriteReceipt> {
  const target = writeTarget(view, fallbackVaultPath)
  if (isTauri()) {
    const expectedRevision = observedRevision(view)
    const patch = nativeEditPatch(view, mutation.patch)
    return invoke<ViewWriteReceipt>('save_view_cmd', { ...target, mutation: { ...mutation, patch, expectedRevision } })
  }
  const definition = { ...view.definition, ...mutation.patch }
  await mockInvoke('save_view_cmd', { ...target, definition: { ...definition, filters: plainFilterDraft(definition.filters) } })
}

interface ViewWriteChain {
  tail: Promise<unknown>
  superseded: Set<string>
  latest?: string
}

/**
 * Serializes edits per View file. An edit made from a snapshot that an earlier edit in the
 * same chain already superseded continues from that edit's revision instead of failing as stale.
 * A change made outside this chain still fails the revision check.
 */
export function createViewWriteQueue() {
  const chains = new Map<string, ViewWriteChain>()
  return function editQueued(view: ViewFile, fallbackVaultPath: string, patch: ViewDefinitionPatch) {
    const key = `${viewVaultPath(view, fallbackVaultPath)}\n${view.filename}`
    const chain = chains.get(key) ?? { tail: Promise.resolve(), superseded: new Set<string>() }
    chains.set(key, chain)
    const run = async () => {
      const superseded = view.revision !== undefined && chain.superseded.has(view.revision)
      const revision = superseded ? chain.latest : view.revision
      const receipt = await editSavedView({ ...view, revision }, fallbackVaultPath, { kind: 'edit', patch })
      if (receipt && revision) {
        chain.superseded.add(revision)
        chain.latest = receipt.revision
      }
      return receipt
    }
    const result = chain.tail.catch(() => undefined).then(run)
    chain.tail = result
    return result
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
