import { useCallback, useMemo } from 'react'
import type { SidebarSelection, ViewFile } from '../types'
import { createTranslator, type AppLocale } from '../lib/i18n'
import {
  canMoveView,
  moveView,
  orderViewsByFilename,
  type ViewMoveDirection,
  type ViewMoveHandler,
  type ViewReorderHandler,
} from '../utils/viewOrdering'
import { viewMatchesSelection } from '../utils/viewIdentity'
import { editSavedView } from '../utils/viewPersistence'
import { isBaseViewFilename } from '../utils/baseViews'

interface SavedViewOrderingConfig {
  views: ViewFile[]
  selection: SidebarSelection
  vaultPath: string
  reloadViews: () => Promise<unknown>
  loadModifiedFiles: () => Promise<void>
  onToast: (message: string) => void
  locale?: AppLocale
}

interface SavedViewOrdering {
  onReorderViews: ViewReorderHandler
  onMoveView: ViewMoveHandler
  selectedViewName?: string
  selectedViewFilename: string | null
  onMoveSelectedViewUp?: () => void
  onMoveSelectedViewDown?: () => void
  canMoveSelectedViewUp: boolean
  canMoveSelectedViewDown: boolean
}

function selectedSavedView(views: ViewFile[], selection: SidebarSelection): ViewFile | null {
  if (selection.kind !== 'view') return null
  return views.find((view) => viewMatchesSelection(view, selection)) ?? null
}

function movableSavedView(view: ViewFile | null): ViewFile | null {
  if (!view || view.rootPath) return null
  return view
}

function viewMoveCommand(
  view: ViewFile | null,
  direction: ViewMoveDirection,
  onMoveView: ViewMoveHandler,
): (() => void) | undefined {
  if (!view) return undefined
  const { filename } = view
  return () => { void onMoveView(filename, direction) }
}

async function writeViewOrder(orderedViews: ViewFile[], vaultPath: string) {
  // The native worktree lock is exclusive even for edits of different Views.
  for (const [order, view] of orderedViews.entries()) {
    if (view.definition.order === order || isBaseViewFilename(view.filename)) continue
    await editSavedView(view, vaultPath, { kind: 'edit', patch: { order } })
  }
}

export function useSavedViewOrdering({
  views,
  selection,
  vaultPath,
  reloadViews,
  loadModifiedFiles,
  onToast,
  locale = 'en',
}: SavedViewOrderingConfig): SavedViewOrdering {
  const t = useMemo(() => createTranslator(locale), [locale])

  const persistViewOrder = useCallback(async (orderedViews: ViewFile[]) => {
    try {
      await writeViewOrder(orderedViews, vaultPath)
      onToast(t('savedViews.reordered'))
    } catch {
      onToast(t('viewDialog.saveError'))
    } finally {
      await reloadViews()
      await loadModifiedFiles()
    }
  }, [loadModifiedFiles, onToast, reloadViews, t, vaultPath])

  const onReorderViews = useCallback<ViewReorderHandler>(async (orderedFilenames) => {
    const orderedViews = orderViewsByFilename(views, orderedFilenames)
    if (!orderedViews) return
    await persistViewOrder(orderedViews)
  }, [persistViewOrder, views])

  const onMoveView = useCallback<ViewMoveHandler>(async (filename, direction) => {
    const orderedViews = moveView(views, filename, direction)
    if (!orderedViews) return
    await persistViewOrder(orderedViews)
  }, [persistViewOrder, views])

  const selectedView = useMemo(
    () => selectedSavedView(views, selection),
    [selection, views],
  )
  const movableSelectedView = movableSavedView(selectedView)
  const selectedViewFilename = movableSelectedView?.filename ?? null

  return {
    onReorderViews,
    onMoveView,
    selectedViewName: selectedView?.definition.name,
    selectedViewFilename,
    onMoveSelectedViewUp: viewMoveCommand(movableSelectedView, 'up', onMoveView),
    onMoveSelectedViewDown: viewMoveCommand(movableSelectedView, 'down', onMoveView),
    canMoveSelectedViewUp: selectedViewFilename ? canMoveView(views, selectedViewFilename, 'up') : false,
    canMoveSelectedViewDown: selectedViewFilename ? canMoveView(views, selectedViewFilename, 'down') : false,
  }
}
