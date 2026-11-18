import { useCallback, useMemo } from 'react'
import type { SidebarSelection, VaultEntry, ViewDefinition, ViewFile } from '../types'
import { planNewTypeCreation } from './useNoteCreation'
import { createViewFilename } from '../utils/viewFilename'
import { nextViewOrder } from '../utils/viewOrdering'
import { viewMatchesSelection, viewVaultPath } from '../utils/viewIdentity'
import { viewCreationVaultPath } from '../utils/viewTargetVault'
import { createSavedView, deleteSavedView, editSavedView } from '../utils/viewPersistence'
import type { ViewDefinitionPatch, ViewPresentationPatch } from '../utils/viewSchema'
import { errorMessage, isActiveVaultUnavailableError } from '../utils/vaultErrors'
import { trackEvent } from '../lib/telemetry'

interface AppViewNoteActions {
  createTypeEntrySilent: (name: string) => Promise<VaultEntry>
  handleCreateType: (name: string) => Promise<boolean>
  handleUpdateFrontmatter: (path: string, key: string, value: string) => Promise<unknown>
}

interface AppViewVaultActions {
  markVaultUnavailable: (vaultPath: string) => void
  reloadFolders: () => unknown
  reloadVault: () => Promise<unknown>
  reloadViews: () => Promise<unknown>
  views: ViewFile[]
}

interface UseAppViewActionsParams {
  editingView: ViewFile | null
  graphDefaultWorkspacePath: string
  handleSetSelection: (selection: SidebarSelection) => void
  multiWorkspaceEnabled: boolean
  notes: AppViewNoteActions
  onOpenEditView: (view: ViewFile) => void
  resolvedPath: string
  selection: SidebarSelection
  setToastMessage: (message: string) => void
  vault: AppViewVaultActions
  visibleEntries: VaultEntry[]
}

type TypeCreationActionParams = Pick<
  UseAppViewActionsParams,
  'notes' | 'resolvedPath' | 'setToastMessage' | 'visibleEntries'
>

type SavedViewActionParams = Pick<
  UseAppViewActionsParams,
  | 'editingView'
  | 'graphDefaultWorkspacePath'
  | 'handleSetSelection'
  | 'multiWorkspaceEnabled'
  | 'resolvedPath'
  | 'setToastMessage'
  | 'vault'
>

type ViewMutationActionParams = Pick<
  UseAppViewActionsParams,
  'handleSetSelection' | 'onOpenEditView' | 'resolvedPath' | 'selection' | 'setToastMessage' | 'vault'
>

interface CreateMissingTypeContext extends TypeCreationActionParams {
  missingType: string
  nextTypeName: string
  path: string
}

interface SaveViewContext extends SavedViewActionParams {
  definition: ViewDefinition
}

interface UpdateViewContext {
  filename: string
  patch: ViewDefinitionPatch
  resolvedPath: string
  rootPath?: string
  vault: AppViewVaultActions
}

interface DeleteViewContext extends Pick<
  ViewMutationActionParams,
  'handleSetSelection' | 'resolvedPath' | 'selection' | 'setToastMessage' | 'vault'
> {
  filename: string
  rootPath?: string
}

function viewsForVault(views: ViewFile[], vaultPath: string): ViewFile[] {
  return views.filter((view) => !view.rootPath || view.rootPath === vaultPath)
}

function viewSelection(filename: string, rootPath?: string): SidebarSelection {
  return rootPath
    ? { kind: 'view', filename, rootPath }
    : { kind: 'view', filename }
}

function viewDialogPatch(previous: ViewDefinition, draft: ViewDefinition): ViewDefinitionPatch {
  const patch: ViewDefinitionPatch = {}
  if (draft.name !== previous.name) patch.name = draft.name
  if (draft.icon !== previous.icon) patch.icon = draft.icon
  if (draft.color !== previous.color) patch.color = draft.color
  if (JSON.stringify(draft.filters) !== JSON.stringify(previous.filters)) patch.filters = draft.filters
  return patch
}

function savedViewEvent(editingView: ViewFile | null): 'view_created' | 'view_updated' {
  return editingView ? 'view_updated' : 'view_created'
}

function savedViewMessage(editingView: ViewFile | null, name: string): string {
  return editingView ? `View "${name}" updated` : `View "${name}" created`
}

async function createMissingType(context: CreateMissingTypeContext): Promise<boolean> {
  const { missingType, nextTypeName, notes, path, resolvedPath, setToastMessage, visibleEntries } = context
  const trimmed = nextTypeName.trim()
  if (!trimmed) return false

  const plan = planNewTypeCreation({ entries: visibleEntries, typeName: trimmed, vaultPath: resolvedPath })
  if (plan.status === 'blocked') {
    setToastMessage(plan.message)
    return false
  }

  let resolvedTypeName = plan.status === 'existing' ? plan.entry.title : trimmed
  if (plan.status === 'create') {
    try {
      resolvedTypeName = (await notes.createTypeEntrySilent(trimmed)).title
    } catch {
      return false
    }
  }

  await notes.handleUpdateFrontmatter(path, 'type', resolvedTypeName)
  setToastMessage(
    plan.status === 'create' && resolvedTypeName === missingType
      ? `Type "${resolvedTypeName}" created`
      : `Type set to "${resolvedTypeName}"`,
  )
  return true
}

async function persistViewDialogDraft(context: SaveViewContext) {
  const { definition, editingView, graphDefaultWorkspacePath, multiWorkspaceEnabled, resolvedPath, vault } = context
  if (editingView) {
    const vaultPath = viewVaultPath(editingView, resolvedPath)
    await editSavedView(editingView, vaultPath, {
      kind: 'edit',
      patch: viewDialogPatch(editingView.definition, definition),
    })
    return { vaultPath, filename: editingView.filename }
  }

  const vaultPath = viewCreationVaultPath({ fallbackVaultPath: resolvedPath, graphDefaultWorkspacePath, multiWorkspaceEnabled })
  const activeViews = viewsForVault(vault.views, vaultPath)
  const filename = createViewFilename(definition.name, activeViews.map((view) => view.filename))
  await createSavedView({ vaultPath, filename }, { ...definition, order: nextViewOrder(activeViews) })
  return { vaultPath, filename }
}

function selectAfterDialogSave(context: SaveViewContext, target: { vaultPath: string; filename: string }) {
  const { editingView, handleSetSelection, resolvedPath, vault } = context
  if (!editingView) {
    const rootPath = vault.views.some((view) => view.rootPath) ? target.vaultPath : undefined
    handleSetSelection(viewSelection(target.filename, rootPath))
    return
  }
  const selection = viewSelection(target.filename, editingView.rootPath)
  const visibleView = vault.views.find((view) => viewMatchesSelection(view, selection))
  if (visibleView && viewVaultPath(visibleView, resolvedPath) === target.vaultPath) {
    handleSetSelection(selection)
  }
}

async function saveCreatedOrUpdatedView(context: SaveViewContext): Promise<boolean> {
  const { definition, editingView, setToastMessage, vault } = context
  try {
    const target = await persistViewDialogDraft(context)
    trackEvent(savedViewEvent(editingView))
    await vault.reloadViews()
    await vault.reloadVault()
    vault.reloadFolders()
    setToastMessage(savedViewMessage(editingView, definition.name))
    selectAfterDialogSave(context, target)
    return true
  } catch (err) {
    setToastMessage(`Could not save view: ${errorMessage(err)}`)
    return false
  }
}

async function updateExistingViewDefinition(context: UpdateViewContext): Promise<boolean> {
  const { filename, patch, resolvedPath, rootPath, vault } = context
  const existing = vault.views.find((view) => viewMatchesSelection(view, viewSelection(filename, rootPath)))
  if (!existing) return false

  await editSavedView(existing, resolvedPath, { kind: 'edit', patch })
  await vault.reloadViews()
  return true
}

async function deleteExistingView(context: DeleteViewContext): Promise<void> {
  const { filename, handleSetSelection, resolvedPath, rootPath, selection, setToastMessage, vault } = context
  const existing = vault.views.find((view) => viewMatchesSelection(view, viewSelection(filename, rootPath)))
  if (!existing) return

  const targetVaultPath = viewVaultPath(existing, resolvedPath)
  try {
    await deleteSavedView(existing, resolvedPath)
  } catch (err) {
    if (isActiveVaultUnavailableError(err)) {
      vault.markVaultUnavailable(targetVaultPath)
      return
    }
    await vault.reloadViews()
    setToastMessage(`Could not delete view: ${errorMessage(err)}`)
    return
  }
  await vault.reloadViews()
  await vault.reloadVault()
  vault.reloadFolders()
  if (selection.kind === 'view' && viewMatchesSelection(existing, selection)) {
    handleSetSelection({ kind: 'filter', filter: 'all' })
  }
  setToastMessage('View deleted')
}

export function availableViewFields(visibleEntries: VaultEntry[]): string[] {
  const builtIn = ['type', 'status', 'title', 'archived', 'favorite', 'body']
  if (visibleEntries.length === 0) return builtIn
  const customFields = new Set<string>()
  for (const entry of visibleEntries) {
    for (const key of Object.keys(entry.properties)) customFields.add(key)
    for (const key of Object.keys(entry.relationships)) customFields.add(key)
  }
  return [...builtIn, ...Array.from(customFields).sort()]
}

function useTypeCreationActions(params: TypeCreationActionParams) {
  const { notes, resolvedPath, setToastMessage, visibleEntries } = params

  const handleCreateType = useCallback(async (name: string) => {
    const created = await notes.handleCreateType(name)
    if (created) setToastMessage(`Type "${name}" created`)
    return created
  }, [notes, setToastMessage])

  const handleCreateMissingType = useCallback(async (path: string, missingType: string, nextTypeName: string) => {
    return createMissingType({ missingType, nextTypeName, notes, path, resolvedPath, setToastMessage, visibleEntries })
  }, [notes, resolvedPath, setToastMessage, visibleEntries])

  return { handleCreateMissingType, handleCreateType }
}

function useSavedViewActions(params: SavedViewActionParams) {
  const {
    editingView,
    graphDefaultWorkspacePath,
    handleSetSelection,
    multiWorkspaceEnabled,
    resolvedPath,
    setToastMessage,
    vault,
  } = params

  const handleCreateOrUpdateView = useCallback(async (definition: ViewDefinition) => {
    return saveCreatedOrUpdatedView({
      definition,
      editingView,
      graphDefaultWorkspacePath,
      handleSetSelection,
      multiWorkspaceEnabled,
      resolvedPath,
      setToastMessage,
      vault,
    })
  }, [
    editingView,
    graphDefaultWorkspacePath,
    handleSetSelection,
    multiWorkspaceEnabled,
    resolvedPath,
    setToastMessage,
    vault,
  ])

  return { handleCreateOrUpdateView }
}

function useViewMutationActions(params: ViewMutationActionParams) {
  const { handleSetSelection, onOpenEditView, resolvedPath, selection, setToastMessage, vault } = params

  const handleUpdateViewDefinition = useCallback(async (filename: string, patch: ViewDefinitionPatch, rootPath?: string) => {
    try {
      return await updateExistingViewDefinition({ filename, patch, resolvedPath, rootPath, vault })
    } catch (err) {
      setToastMessage(`Could not save view: ${errorMessage(err)}`)
      await vault.reloadViews()
      return false
    }
  }, [resolvedPath, setToastMessage, vault])

  const handleSidebarUpdateViewDefinition = useCallback((filename: string, patch: ViewDefinitionPatch, rootPath?: string) => {
    void handleUpdateViewDefinition(filename, patch, rootPath)
      .then((saved) => {
        if (!saved) return
        trackEvent('view_updated', { source: 'sidebar_view_actions' })
        if (typeof patch.name === 'string') setToastMessage(`View "${patch.name}" renamed`)
      })
  }, [handleUpdateViewDefinition, setToastMessage])

  const updatePresentation = useCallback(async (view: ViewFile, patch: ViewPresentationPatch) => {
    await editSavedView(view, resolvedPath, { kind: 'presentation', patch })
    await vault.reloadViews()
  }, [resolvedPath, vault])

  const handleEditView = useCallback((filename: string, rootPath?: string) => {
    const view = vault.views.find((candidate) => viewMatchesSelection(candidate, viewSelection(filename, rootPath)))
    if (view) onOpenEditView({ ...view, sourceVaultPath: viewVaultPath(view, resolvedPath) })
  }, [onOpenEditView, resolvedPath, vault.views])

  const handleDeleteView = useCallback(async (filename: string, rootPath?: string) => {
    await deleteExistingView({ filename, handleSetSelection, resolvedPath, rootPath, selection, setToastMessage, vault })
  }, [handleSetSelection, resolvedPath, selection, setToastMessage, vault])

  return {
    handleDeleteView,
    handleEditView,
    handleSidebarUpdateViewDefinition,
    handleUpdateViewDefinition,
    updatePresentation,
  }
}

export function useAppViewActions(params: UseAppViewActionsParams) {
  const typeActions = useTypeCreationActions(params)
  const savedViewActions = useSavedViewActions(params)
  const viewMutationActions = useViewMutationActions(params)
  const availableFields = useMemo(() => availableViewFields(params.visibleEntries), [params.visibleEntries])

  return {
    availableFields,
    ...typeActions,
    ...savedViewActions,
    ...viewMutationActions,
  }
}
