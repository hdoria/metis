import { useLayoutEffect, useRef, useState } from 'react'
import { effectiveSavedViewMode } from '../../collections/presentationConfig'
import type { CollectionPresentationType } from '../../collections/collectionTypes'
import type { VaultBackendKind } from '../../lib/vaultBackend/types'
import type { ViewFile } from '../../types'
import { viewIdentityKey, viewVaultPath } from '../../utils/viewIdentity'
import type { ViewPresentationPatch } from '../../utils/viewSchema'
import { useKanbanCards, type KanbanCardsOptions } from './useKanbanCards'

interface PresentationSurface {
  backend: VaultBackendKind
  guardedSavedViewKanban: boolean
  narrow: boolean
  updatePresentation: (view: ViewFile, patch: ViewPresentationPatch) => Promise<void>
}

export type SavedViewPresentationOptions = Omit<KanbanCardsOptions, 'enabled' | 'property'> & {
  surface?: PresentationSurface
  collectionReady: boolean
}

interface PendingInspection {
  scope: string
  property: string
  commit: (columnOrder: (string | null)[]) => void
  reject: (error: Error) => void
}

function activeSurface({ view, surface, vaultPath }: SavedViewPresentationOptions) {
  if (!view || !surface?.guardedSavedViewKanban || surface.narrow) return null
  const hostKey = JSON.stringify([viewIdentityKey(view), viewVaultPath(view, vaultPath), vaultPath, surface.backend])
  return { view, hostKey, mode: effectiveSavedViewMode(view, surface), write: surface.updatePresentation }
}

function finishInspection(waiting: PendingInspection, pending: React.RefObject<PendingInspection | null>,
  result: ReturnType<typeof useKanbanCards>) {
  if (waiting !== pending.current) return
  if (!result.inspectionComplete && !result.inspectionSettled) return
  // Consume the explicit gesture before handing its captured View to the writer.
  pending.current = null
  if (result.inspectionComplete) waiting.commit(result.editableOrder)
  else waiting.reject(new Error('unavailable'))
}

function useInspectionIntent(options: SavedViewPresentationOptions, scope: string) {
  const [waiting, setWaiting] = useState<PendingInspection | null>(null)
  const pending = useRef<PendingInspection | null>(null)
  const prospective = useKanbanCards({
    ...options, enabled: waiting?.scope === scope, property: waiting?.property,
  })

  useLayoutEffect(() => () => {
    pending.current?.reject(new Error('stale'))
    pending.current = null
  }, [scope])

  useLayoutEffect(() => {
    if (waiting) finishInspection(waiting, pending, prospective)
  }, [waiting, prospective])

  function inspect(property: string, write: (order: (string | null)[]) => Promise<void>) {
    if (pending.current) return Promise.reject(new Error('unavailable'))
    return new Promise<void>((resolve, reject) => {
      // Stop prospective inspection as soon as this gesture is rejected or handed off.
      const release = () => setWaiting(current => current === intent ? null : current)
      const intent: PendingInspection = {
        scope, property,
        reject(error) { release(); reject(error) },
        commit(order) { release(); resolve(write(order)) },
      }
      pending.current = intent
      setWaiting(intent)
    })
  }
  return { inspect, pending }
}

function layoutInspectionScope(context: ReturnType<typeof activeSurface>, ready: boolean) {
  return context && ready ? JSON.stringify([context.hostKey, context.view.revision]) : ''
}

export function useSavedViewPresentation(options: SavedViewPresentationOptions) {
  const context = activeSurface(options)
  const mode = context?.mode ?? 'list'
  const observed = useKanbanCards({ ...options, enabled: mode === 'kanban' })
  const scope = layoutInspectionScope(context, options.collectionReady)
  const intent = useInspectionIntent(options, scope)

  const write = (patch: ViewPresentationPatch) => context ? context.write(context.view, patch) : Promise.reject(new Error('unavailable'))
  function stage(property: string, patch: ViewPresentationPatch) {
    if (!scope) return Promise.reject(new Error('unavailable'))
    return intent.inspect(property, columnOrder => write({ ...patch, property, columnOrder }))
  }
  function onModeChange(nextMode: CollectionPresentationType) {
    return nextMode === 'list' ? write({ type: 'list' }) : stage(observed.property, { type: 'kanban' })
  }
  const canReorder = options.collectionReady && observed.inspectionComplete
  function onReorder(columnOrder: (string | null)[]) {
    if (!canReorder || intent.pending.current) return Promise.reject(new Error('unavailable'))
    return write({ columnOrder })
  }

  return { context, mode, observed, canReorder, onModeChange,
    onPropertyChange: (property: string) => stage(property, {}), onReorder }
}
