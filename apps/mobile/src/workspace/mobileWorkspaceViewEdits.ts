import type { MobileNoteWidth, MobileSavedView, MobileViewDefinition, MobileWorkspaceSnapshot } from './mobileWorkspaceModel'
import {
  createMobileSavedViewFilename, mobileSavedViewId, mobileSavedViewOrderUpdates, mobileSavedViewPath, mobileSavedViewSource,
  mobileSavedViewWrite, moveMobileSavedView, orderedMobileSavedViews, updateMobileSavedViewSource,
  type MobileViewMoveDirection,
} from './mobileSavedViews'
import { buildMobileSidebarSections } from './mobileSidebarSections'
import { mobileAllNotesFileVisibilityFromVaultConfig, mobileDefaultNoteWidthFromVaultConfig, mobileNoteListPropertyOverridesFromVaultConfig, mobileVaultConfigWithDefaultNoteWidth, mobileVaultConfigWithPrimaryNoteListProperties } from './mobileVaultConfig'
import type { MobileWorkspaceEdit, MobileWorkspaceEditResult } from './mobileWorkspaceEditing.types'
import { workspaceNotePool } from './mobileWorkspaceSnapshotEdits'

export function createMobileView(
  snapshot: MobileWorkspaceSnapshot,
  definition: MobileViewDefinition,
): MobileWorkspaceEditResult {
  const existingViews = snapshot.views ?? []
  const filename = createMobileSavedViewFilename(definition.name, existingViews.map((view) => view.filename))
  const view: MobileSavedView = { definition, filename, id: mobileSavedViewId(filename) }
  return reorderViewWrites(snapshot, [...existingViews, view], view)
}

export function updateMobileView(
  snapshot: MobileWorkspaceSnapshot,
  edit: Extract<MobileWorkspaceEdit, { type: 'updateView' }>,
): MobileWorkspaceEditResult {
  const existingView = findMobileView(snapshot.views, edit.viewId)
  const base = edit.base ?? existingView
  if (!base) return { snapshot, writes: [] }

  const updated = updateMobileSavedViewSource(base, edit.definition, edit.filterPatch)
  const { view, write } = mobileSavedViewWrite(updated, mobileSavedViewSource(base))
  if (write.content === write.expectedSource) return { snapshot, writes: [] }
  const views = orderedMobileSavedViews((snapshot.views ?? []).map((candidate) => candidate.id === view.id ? view : candidate))
  return {
    snapshot: snapshotWithViews(snapshot, views),
    writes: [write],
  }
}

export function deleteMobileView(
  snapshot: MobileWorkspaceSnapshot,
  edit: Extract<MobileWorkspaceEdit, { type: 'deleteView' }>,
): MobileWorkspaceEditResult {
  const existingView = findMobileView(snapshot.views, edit.viewId)
  if (!existingView) return { snapshot, writes: [] }

  const views = orderedMobileSavedViews((snapshot.views ?? []).filter((view) => view.id !== existingView.id))

  return {
    snapshot: snapshotWithViews(snapshot, views),
    writes: [{
      kind: 'deleteView',
      path: mobileSavedViewPath(existingView.filename),
      expectedSource: edit.expectedSource ?? mobileSavedViewSource(existingView),
    }],
  }
}

export function moveMobileView(
  snapshot: MobileWorkspaceSnapshot,
  viewId: string,
  direction: MobileViewMoveDirection,
): MobileWorkspaceEditResult {
  const views = moveMobileSavedView(snapshot.views ?? [], viewId, direction)
  if (!views) return { snapshot, writes: [] }

  return reorderViewWrites(snapshot, views)
}

function reorderViewWrites(
  snapshot: MobileWorkspaceSnapshot,
  views: MobileSavedView[],
  created?: MobileSavedView,
): MobileWorkspaceEditResult {
  const ordered = mobileSavedViewOrderUpdates(views).map((updated, index) => {
    const view = views[index]
    return mobileSavedViewWrite(updated, view === created ? null : mobileSavedViewSource(view))
  })
  return {
    snapshot: snapshotWithViews(snapshot, ordered.map(({ view }) => view)),
    writes: ordered.map(({ write }) => write).filter((write) => write.content !== write.expectedSource),
  }
}

export function updatePrimaryNoteListProperties(
  snapshot: MobileWorkspaceSnapshot,
  edit: Extract<MobileWorkspaceEdit, { type: 'updatePrimaryNoteListProperties' }>,
): MobileWorkspaceEditResult {
  const vaultConfig = mobileVaultConfigWithPrimaryNoteListProperties(
    snapshot.vaultConfig,
    edit.target,
    edit.listPropertiesDisplay,
    { allNotesFileVisibility: edit.allNotesFileVisibility },
  )

  return {
    snapshot: {
      ...snapshot,
      noteListPropertyOverrides: mobileNoteListPropertyOverridesFromVaultConfig(vaultConfig),
      vaultConfig,
    },
    writes: [{ config: vaultConfig, kind: 'saveVaultConfig' }],
  }
}

export function setDefaultNoteWidth(
  snapshot: MobileWorkspaceSnapshot,
  mode: MobileNoteWidth,
): MobileWorkspaceEditResult {
  const vaultConfig = mobileVaultConfigWithDefaultNoteWidth(snapshot.vaultConfig, mode)
  if (mobileDefaultNoteWidthFromVaultConfig(snapshot.vaultConfig) === vaultConfig.defaultNoteWidth) {
    return { snapshot, writes: [] }
  }

  return {
    snapshot: {
      ...snapshot,
      vaultConfig,
    },
    writes: [{ config: vaultConfig, kind: 'saveVaultConfig' }],
  }
}

export function findMobileView(views: MobileSavedView[] | undefined, viewId: string): MobileSavedView | null {
  return views?.find((view) => view.id === viewId || view.filename === viewId) ?? null
}

export function snapshotWithViews(
  snapshot: MobileWorkspaceSnapshot,
  views: MobileSavedView[],
): MobileWorkspaceSnapshot {
  return {
    ...snapshot,
    sidebarSections: buildMobileSidebarSections({
      allNotesFileVisibility: mobileAllNotesFileVisibilityFromVaultConfig(snapshot.vaultConfig),
      folderPaths: snapshot.folderPaths,
      notes: workspaceNotePool(snapshot),
      previousSections: snapshot.sidebarSections,
      typeDefinitions: snapshot.typeDefinitions,
      views,
    }),
    views,
  }
}
