import { useCallback, useMemo, useRef, useState } from 'react'
import { type AppLocale, createTranslator } from '../lib/i18n'
import type { SidebarSelection, ViewFile } from '../types'
import { isBaseViewFilename } from '../utils/baseViews'
import { createViewWriteQueue } from '../utils/viewPersistence'
import { viewMatchesSelection } from '../utils/viewIdentity'
import {
  canMoveView,
  moveView,
  orderViewsByFilename,
  type ViewMoveDirection,
  type ViewMoveHandler,
  type ViewReorderHandler,
} from '../utils/viewOrdering'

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
  orderedViews: ViewFile[]
  onReorderViews: ViewReorderHandler
  onMoveView: ViewMoveHandler
  selectedViewName?: string
  selectedViewFilename: string | null
  onMoveSelectedViewUp?: () => void
  onMoveSelectedViewDown?: () => void
  canMoveSelectedViewUp: boolean
  canMoveSelectedViewDown: boolean
}

type SaveView = ReturnType<typeof createViewWriteQueue>

async function saveViewUpdates(saveView: SaveView, vaultPath: string, views: ViewFile[]): Promise<boolean> {
  let succeeded = true
  for (const [order, view] of views.entries()) {
    if (isBaseViewFilename(view.filename)) continue
    try {
      await saveView(view, vaultPath, { order })
    } catch {
      succeeded = false
    }
  }
  return succeeded
}

interface PersistViewOrderArgs {
  nextViews: ViewFile[]
  previousViews: ViewFile[]
  sourceViews: ViewFile[]
  setOptimisticOrder: (value: { source: ViewFile[]; ordered: ViewFile[] } | null) => void
  vaultPath: string
  onToast: (message: string) => void
  translateMessage: (key: 'savedViews.reorderFailed' | 'savedViews.reorderRollbackFailed' | 'savedViews.reordered') => string
  reloadViews: () => Promise<unknown>
  loadModifiedFiles: () => Promise<void>
}

async function persistOrderedViews(args: PersistViewOrderArgs): Promise<void> {
  const saveView = createViewWriteQueue()
  args.setOptimisticOrder({ source: args.sourceViews, ordered: args.nextViews })
  try {
    const saved = await saveViewUpdates(saveView, args.vaultPath, args.nextViews)
    if (!saved) throw new Error('Could not save reordered views')
    await args.reloadViews()
    await args.loadModifiedFiles()
  } catch {
    const rolledBack = await saveViewUpdates(saveView, args.vaultPath, args.previousViews)
    if (rolledBack) {
      args.setOptimisticOrder({ source: args.sourceViews, ordered: args.previousViews })
      try {
        await args.reloadViews()
      } catch {
        // Keep the optimistic previous order visible if refresh also fails.
      }
      args.onToast(args.translateMessage('savedViews.reorderFailed'))
      return
    }

    args.setOptimisticOrder(null)
    try {
      await args.reloadViews()
    } catch {
      // Keep the rollback failure visible even if refreshing also fails.
    }
    args.onToast(args.translateMessage('savedViews.reorderRollbackFailed'))
    return
  }
  args.onToast(args.translateMessage('savedViews.reordered'))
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

function canMoveSelectedView(views: ViewFile[], filename: string | null, direction: ViewMoveDirection): boolean {
  return filename !== null && canMoveView(views, filename, direction)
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
  const [optimisticOrder, setOptimisticOrder] = useState<{ source: ViewFile[]; ordered: ViewFile[] } | null>({ source: views, ordered: views })
  const writingOrder = useRef(false)
  const orderedViews = optimisticOrder?.source === views ? optimisticOrder.ordered : views

  const persistViewOrder = useCallback(async (nextViews: ViewFile[]) => {
    if (writingOrder.current) return
    writingOrder.current = true
    try {
      await persistOrderedViews({
        nextViews,
        previousViews: orderedViews,
        sourceViews: views,
        setOptimisticOrder,
        vaultPath,
        onToast,
        translateMessage: t,
        reloadViews,
        loadModifiedFiles,
      })
    } finally {
      writingOrder.current = false
    }
  }, [loadModifiedFiles, onToast, orderedViews, reloadViews, t, vaultPath, views])

  const onReorderViews = useCallback<ViewReorderHandler>(async (orderedFilenames) => {
    const reorderedViews = orderViewsByFilename(orderedViews, orderedFilenames)
    if (!reorderedViews) return
    await persistViewOrder(reorderedViews)
  }, [orderedViews, persistViewOrder])

  const onMoveView = useCallback<ViewMoveHandler>(async (filename, direction) => {
    const reorderedViews = moveView(orderedViews, filename, direction)
    if (!reorderedViews) return
    await persistViewOrder(reorderedViews)
  }, [orderedViews, persistViewOrder])

  const selectedView = useMemo(
    () => selectedSavedView(orderedViews, selection),
    [orderedViews, selection],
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
    orderedViews,
    canMoveSelectedViewUp: canMoveSelectedView(orderedViews, selectedViewFilename, 'up'),
    canMoveSelectedViewDown: canMoveSelectedView(orderedViews, selectedViewFilename, 'down'),
  }
}
