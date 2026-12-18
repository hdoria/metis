import { useCallback, useMemo, useRef, useState } from 'react'
import { type AppLocale, createTranslator } from '../lib/i18n'
import type { SidebarSelection, ViewFile } from '../types'
import { isBaseViewFilename } from '../utils/baseViews'
import { editSavedView } from '../utils/viewPersistence'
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

interface ViewOrderWrite {
  original: ViewFile
  current: ViewFile
}

async function saveViewOrder(view: ViewFile, vaultPath: string, order: ViewFile['definition']['order']): Promise<ViewFile> {
  const receipt = await editSavedView(view, vaultPath, { kind: 'edit', patch: { order } })
  return { ...view, revision: receipt?.revision ?? view.revision, definition: { ...view.definition, order } }
}

async function writeViewOrders(args: PersistViewOrderArgs, written: ViewOrderWrite[]) {
  for (const [order, view] of args.nextViews.entries()) {
    if (view.definition.order === order || isBaseViewFilename(view.filename)) continue
    const current = await saveViewOrder(view, args.vaultPath, order)
    written.push({ original: view, current })
  }
}

async function restoreViewOrders(written: ViewOrderWrite[], vaultPath: string) {
  const restored = new Map<ViewFile, ViewFile>()
  for (const { original, current } of written) {
    try {
      restored.set(original, await saveViewOrder(current, vaultPath, original.definition.order))
    } catch {
      // Continue restoring the remaining edits if a file changed outside this operation.
    }
  }
  return restored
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

async function rollbackViewOrder(args: PersistViewOrderArgs, written: ViewOrderWrite[]) {
  const restored = await restoreViewOrders(written, args.vaultPath)
  const complete = restored.size === written.length
  args.setOptimisticOrder(complete ? {
    source: args.sourceViews,
    ordered: args.previousViews.map(view => restored.get(view) ?? view),
  } : null)
  await args.reloadViews().catch(() => undefined)
  args.onToast(args.translateMessage(complete ? 'savedViews.reorderFailed' : 'savedViews.reorderRollbackFailed'))
}

async function persistOrderedViews(args: PersistViewOrderArgs): Promise<void> {
  const written: ViewOrderWrite[] = []
  args.setOptimisticOrder({ source: args.sourceViews, ordered: args.nextViews })
  try {
    await writeViewOrders(args, written)
    await args.reloadViews()
    await args.loadModifiedFiles()
  } catch {
    await rollbackViewOrder(args, written)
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
