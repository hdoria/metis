import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type { SetStateAction } from 'react'
import { createVaultBackend } from '../lib/vaultBackend'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri'
import { captureDocumentLineage, mayNeedDocumentBase, nativeDocumentRequiresRevision, recordDocumentEdit, type DocumentBase } from '../lib/vaultBackend/contentRevision'
import { cacheNoteContent } from './noteContentCache'
import { notePathsMatch } from '../utils/notePathIdentity'
import { useSaveNote, type NativeSaveAttempt, type NativeSaveRetry } from './useSaveNote'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { canWritePathToVault } from '../utils/vaultPathContainment'
import { errorMessage } from '../utils/vaultErrors'
import type { VaultEntry } from '../types'

interface Tab {
  entry: VaultEntry
  content: string
}

interface EditorSaveConfig {
  onContentConfirmed?: (path: string, content: string) => void
  getDocumentBase?: (path: string) => DocumentBase | undefined
  updateVaultContent: (path: string, content: string) => void
  setTabs: (fn: SetStateAction<Tab[]>) => void
  setToastMessage: (msg: string | null) => void
  onAfterSave?: () => void
  /** Called immediately before content is persisted to disk. */
  onBeforePersist?: (path: string) => void
  /** Called after content is persisted — used to clear unsaved state and live-reload themes. */
  onNotePersisted?: (path: string, content: string) => void
  /** Resolve stale paths (for example after a note rename) before persisting buffered content. */
  resolvePath?: (path: string) => string
  /** Wait for an in-flight path change to settle before persisting buffered content. */
  resolvePathBeforeSave?: (path: string) => Promise<string>
  /** False when editor state is present but no vault is available to receive writes. */
  canPersist?: boolean
  /** Clears pending debounced content when the persistence target changes. */
  persistenceScope?: string | readonly string[]
  disabledSaveMessage?: string
  locale?: AppLocale
}

/**
 * Hook that manages editor content persistence with auto-save.
 * Content is auto-saved after a short idle window. Cmd+S flushes immediately.
 */
const noop = () => {}

export const AUTO_SAVE_DEBOUNCE_MS = 1_500
const AUTO_SAVE_BUSY_DELAYS_MS = [250, 500, 1_000, 2_000, 4_000] as const
export const MISSING_ACTIVE_VAULT_SAVE_MESSAGE = 'Select or restore a vault before saving.'
type Translator = ReturnType<typeof createTranslator>
type SaveNoteAttempt = ReturnType<typeof useSaveNote>['saveNoteAttempt']

interface AutoSaveCycle {
  timer?: ReturnType<typeof setTimeout>
}

type AutoSaveRef = MutableRefObject<AutoSaveCycle | null>
type FlushPending = (pathFilter?: string, attempt?: NativeSaveAttempt) => Promise<boolean>

interface PendingContent {
  base?: DocumentBase
  path: string
  content: string
}

interface InFlightPendingSave {
  pending: PendingContent
  promise: Promise<boolean>
  attempt?: NativeSaveAttempt
}

interface PersistPendingContentParams {
  pending: PendingContent
  pendingContentRef: MutableRefObject<PendingContent | null>
  saveNote: SaveNoteAttempt
  attempt?: NativeSaveAttempt
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onNotePersisted?: EditorSaveConfig['onNotePersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<string | readonly string[] | undefined>
}

interface PersistResolvedContentParams {
  base?: DocumentBase
  path: string
  content: string
  saveNote: SaveNoteAttempt
  attempt?: NativeSaveAttempt
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<string | readonly string[] | undefined>
}



interface EditorSaveCommandsParams {
  getDocumentBase?: EditorSaveConfig['getDocumentBase']
  pendingContentRef: MutableRefObject<PendingContent | null>
  autoSaveTimerRef: AutoSaveRef
  setTabs: EditorSaveConfig['setTabs']
  setToastMessage: EditorSaveConfig['setToastMessage']
  saveNote: SaveNoteAttempt
  onAfterSave: () => void
  onAfterSaveRef: MutableRefObject<() => void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onNotePersisted?: EditorSaveConfig['onNotePersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<string | readonly string[] | undefined>
  persistenceScope?: EditorSaveConfig['persistenceScope']
  disabledSaveMessage: string
  t: Translator
}

function isInvalidPathSaveError(message: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('os error 123') ||
    normalized.includes('filename, directory name, or volume label syntax is incorrect') ||
    normalized.includes('path is invalid on this platform')
  )
}

function formatSaveFailureMessage(error: unknown, t: Translator): string {
  const message = errorMessage(error)
  if (message === 'stale' || message === 'missing') {
    return t('save.error.failed', { error: [t('status.sync.conflict'), t('command.settings.reloadVault')].join('. ') })
  }
  if (message === 'git_conflict') return t('status.sync.resolveConflicts')
  if (isInvalidPathSaveError(message)) return t('save.error.invalidPath')
  return t('save.error.failed', { error: message })
}

function useLatestValueRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  }, [value])
  return ref
}

function resolveBufferedPath(path: string, resolvePath?: EditorSaveConfig['resolvePath']): string {
  return resolvePath?.(path) ?? path
}

async function resolvePersistPath(
  path: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave'],
): Promise<string> {
  const currentPath = resolveBufferedPath(path, resolvePath)
  return resolvePathBeforeSave ? resolvePathBeforeSave(currentPath) : currentPath
}

function matchesPendingPath(
  pending: PendingContent | null,
  pathFilter?: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): pending is PendingContent {
  if (!pending) return false
  if (!pathFilter) return true
  return notePathsMatch(resolveBufferedPath(pending.path, resolvePath), resolveBufferedPath(pathFilter, resolvePath))
}

function matchesPendingContent(
  pending: PendingContent | null,
  path: string,
  content: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): pending is PendingContent {
  return matchesPendingPath(pending, path, resolvePath) && pending.content === content
}

/** The same text for the same note as the draft already pending: a repeat, not an edit. */
function isRepeatedDelivery(
  pending: PendingContent | null,
  path: string,
  content: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): boolean {
  return matchesPendingContent(pending, path, content, resolvePath)
}

function matchesPendingSnapshot(
  pending: PendingContent,
  snapshot: PendingContent,
  resolvePath?: EditorSaveConfig['resolvePath'],
): boolean {
  return pending.base === snapshot.base && matchesPendingContent(pending, snapshot.path, snapshot.content, resolvePath)
}

function reusableInFlightSave(
  inFlightSave: InFlightPendingSave | null,
  pending: PendingContent,
  resolvePath?: EditorSaveConfig['resolvePath'],
  attempt?: NativeSaveAttempt,
): Promise<boolean> | null {
  if (!inFlightSave) return null
  const previous = inFlightSave.attempt
  if (previous?.retry && !previous.submitted) return null
  if (attempt && inFlightSave.pending !== pending) return null
  return matchesPendingSnapshot(inFlightSave.pending, pending, resolvePath) ? inFlightSave.promise : null
}

async function persistResolvedContent(options: PersistResolvedContentParams): Promise<string | null> {
  const {
    path,
    content,
    saveNote,
    onBeforePersist,
    resolvePath,
    resolvePathBeforeSave,
    persistenceScopeRef,
  } = options
  const targetPath = await resolvePersistPath(path, resolvePath, resolvePathBeforeSave)
  if (!canWritePathToVault(targetPath, persistenceScopeRef.current ?? '')) return null
  if (options.attempt?.retry?.canWrite(targetPath) === false) return null
  onBeforePersist?.(targetPath)
  return await saveNote({ path: targetPath, content, base: options.base, attempt: options.attempt }) ? targetPath : null
}

function applyTabContent(setTabs: EditorSaveConfig['setTabs'], path: string, content: string): void {
  setTabs((prev: Tab[]) => {
    let changed = false
    const next = prev.map((t) => {
      if (t.entry.path !== path) return t
      if (t.content === content) return t
      changed = true
      return { ...t, content }
    })
    return changed ? next : prev
  })
}

async function persistPendingContent(options: PersistPendingContentParams): Promise<boolean> {
  const { pending, pendingContentRef, saveNote, onBeforePersist, onNotePersisted, resolvePath, resolvePathBeforeSave, persistenceScopeRef } = options
  const { path, content } = pending
  const targetPath = await persistResolvedContent({
    path,
    content,
    base: pending.base,
    saveNote,
    attempt: options.attempt,
    onBeforePersist,
    resolvePath,
    resolvePathBeforeSave,
    persistenceScopeRef,
  })
  if (targetPath === null) {
    return false
  }
  if (pendingContentRef.current !== pending) {
    return false
  }
  pendingContentRef.current = null
  onNotePersisted?.(targetPath, content)
  return true
}

interface AutoSaveOptions {
  autoSaveTimerRef: AutoSaveRef
  pendingContentRef: MutableRefObject<PendingContent | null>
  canPersistRef: MutableRefObject<boolean>
  resolvePath?: EditorSaveConfig['resolvePath']
  flushPending: FlushPending
  onAfterSaveRef: MutableRefObject<() => void>
  setToastMessage: EditorSaveConfig['setToastMessage']
  t: Translator
}

function reportAutoSaveError(error: unknown, { setToastMessage, t }: AutoSaveOptions) {
  console.error('Auto-save failed:', error)
  setToastMessage(formatSaveFailureMessage(error, t))
}

function guardAutoSaveRetry(
  retry: NativeSaveRetry,
  isCurrent: () => boolean,
  pendingPath: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): NativeSaveRetry {
  return {
    ...retry,
    canWrite: path => isCurrent() && retry.canWrite(path) && (!resolvePath || notePathsMatch(path, resolvePath(pendingPath))),
  }
}

async function submitAutoSave(options: AutoSaveOptions, path: string, isCurrent: () => boolean, retry?: NativeSaveRetry) {
  let retryTarget: NativeSaveRetry | undefined
  try {
    const saved = await options.flushPending(path, { retry, onBusy: target => { retryTarget = target } })
    if (saved) options.onAfterSaveRef.current()
  } catch (error) {
    if (!retryTarget && isCurrent()) reportAutoSaveError(error, options)
    return retryTarget
  }
}

function scheduleAutoSave(pending: PendingContent, options: AutoSaveOptions): void {
  const { autoSaveTimerRef, pendingContentRef, canPersistRef, resolvePath, setToastMessage, t } = options
  const cycle: AutoSaveCycle = {}
  autoSaveTimerRef.current = cycle
  const isCurrent = () => autoSaveTimerRef.current === cycle && pendingContentRef.current === pending && canPersistRef.current

  const arm = (delay: number, retryIndex: number, retry?: NativeSaveRetry) => {
    cycle.timer = setTimeout(async () => {
      delete cycle.timer
      if (!isCurrent()) return
      const retryTarget = await submitAutoSave(options, pending.path, isCurrent, retry)
      if (!retryTarget || !isCurrent()) return
      const retryDelay = AUTO_SAVE_BUSY_DELAYS_MS[retryIndex]
      if (retryDelay === undefined) return setToastMessage(t('save.error.autoBusy'))
      arm(retryDelay, retryIndex + 1, guardAutoSaveRetry(retryTarget, isCurrent, pending.path, resolvePath))
    }, delay)
  }

  arm(AUTO_SAVE_DEBOUNCE_MS, 0)
}

function useOnAfterSaveRef(onAfterSave: () => void) {
  const onAfterSaveRef = useRef(onAfterSave)
  useEffect(() => {
    onAfterSaveRef.current = onAfterSave
  }, [onAfterSave])
  return onAfterSaveRef
}

function persistInEditOrder(
  predecessor: InFlightPendingSave | null,
  pending: PendingContent,
  resolvePath: EditorSaveConfig['resolvePath'],
  persist: () => Promise<boolean>,
) {
  if (predecessor && matchesPendingPath(predecessor.pending, pending.path, resolvePath)) {
    return predecessor.promise.catch(() => false).then(persist)
  }
  return persist()
}

function usePendingContentFlush(options: {
  pendingContentRef: MutableRefObject<PendingContent | null>
  saveNote: SaveNoteAttempt
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onNotePersisted?: EditorSaveConfig['onNotePersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<string | readonly string[] | undefined>
}) {
  const { pendingContentRef, saveNote, onBeforePersist, onNotePersisted, resolvePath, resolvePathBeforeSave, canPersistRef, persistenceScopeRef } = options
  const inFlight = useRef(new Set<InFlightPendingSave>())
  // Resolve aliases at lookup time: a registered save may still be waiting for a rename.
  const savesFor = useCallback((path: string) => Array.from(inFlight.current)
    .filter(save => matchesPendingPath(save.pending, path, resolvePath)), [resolvePath])

  const flushPending = useCallback(
    async (pathFilter?: string, attempt?: NativeSaveAttempt): Promise<boolean> => {
    const pending = pendingContentRef.current
    if (!matchesPendingPath(pending, pathFilter, resolvePath)) return false
    if (!canPersistRef.current) return false

    const predecessor = savesFor(pending.path).at(-1) ?? null
    const inFlightSave = reusableInFlightSave(predecessor, pending, resolvePath, attempt)
    if (inFlightSave) return inFlightSave

    const persist = () => persistPendingContent({
      pending,
      pendingContentRef,
      saveNote,
      attempt,
      onBeforePersist,
      onNotePersisted,
      resolvePath,
      resolvePathBeforeSave,
      persistenceScopeRef,
    })
    const promise = persistInEditOrder(predecessor, pending, resolvePath, persist)
    const running = { pending, promise, attempt }
    inFlight.current.add(running)

    try {
      return await promise
    } finally {
      inFlight.current.delete(running)
    }
    },
    [
      savesFor,
      canPersistRef,
      onBeforePersist,
      onNotePersisted,
      pendingContentRef,
      persistenceScopeRef,
      resolvePath,
      resolvePathBeforeSave,
      saveNote,
    ],
  )
  const drainForMutation = useMutationDrain(options, savesFor, flushPending)
  return { flushPending, drainForMutation }
}

function useMutationDrain(
  { pendingContentRef, resolvePath }: Pick<EditorSaveCommandsParams, 'pendingContentRef' | 'resolvePath'>,
  savesFor: (path: string) => InFlightPendingSave[],
  flushPending: (path: string) => Promise<boolean>,
) {
  // A renderer save is already in flight while it is still resolving a rename.
  return useCallback(async (path: string) => {
    const snapshot = pendingContentRef.current
    const previous = savesFor(path)
    await Promise.all(previous.map(save => save.promise))
    if (!matchesPendingPath(snapshot, path, resolvePath)) return false
    if (pendingContentRef.current !== snapshot) {
      if (matchesPendingPath(pendingContentRef.current, path, resolvePath)) throw new Error('stale')
      return previous.length > 0
    }
    if (!await flushPending(path)) throw new Error('stale')
    return true
  }, [savesFor, flushPending, pendingContentRef, resolvePath])
}

function cancelAutoSaveCycle(autoSaveTimerRef: AutoSaveRef) {
  clearTimeout(autoSaveTimerRef.current?.timer)
  autoSaveTimerRef.current = null
}

function useCancelAutoSave(autoSaveTimerRef: AutoSaveRef) {
  const cancelAutoSave = useCallback(() => {
    cancelAutoSaveCycle(autoSaveTimerRef)
  }, [autoSaveTimerRef])

  useEffect(() => () => cancelAutoSave(), [cancelAutoSave])
  return cancelAutoSave
}

function usePendingContentScopeReset({
  cancelAutoSave,
  pendingContentRef,
  persistenceScope,
}: {
  cancelAutoSave: () => void
  pendingContentRef: MutableRefObject<PendingContent | null>
  persistenceScope?: string | readonly string[]
}) {
  const previousScopeRef = useRef(persistenceScope)

  useLayoutEffect(() => {
    if (previousScopeRef.current === persistenceScope) return
    previousScopeRef.current = persistenceScope
    pendingContentRef.current = null
    cancelAutoSave()
  }, [cancelAutoSave, pendingContentRef, persistenceScope])
}

function pausedSaveResult({
  canPersistRef,
  pendingContentRef,
  unsavedFallback,
  setToastMessage,
  disabledSaveMessage,
  t,
}: {
  canPersistRef: MutableRefObject<boolean>
  pendingContentRef: MutableRefObject<PendingContent | null>
  unsavedFallback?: PendingContent
  setToastMessage: EditorSaveConfig['setToastMessage']
  disabledSaveMessage: string
  t: Translator
}): boolean | null {
  if (canPersistRef.current) return null
  const hasUnsavedContent = pendingContentRef.current !== null || unsavedFallback !== undefined
  setToastMessage(hasUnsavedContent ? disabledSaveMessage : t('save.toast.nothingToSave'))
  return !hasUnsavedContent
}

async function persistImmediateSave(options: {
  flushPending: () => Promise<boolean>
  setToastMessage: EditorSaveConfig['setToastMessage']
  onAfterSave: () => void
  t: Translator
}): Promise<boolean> {
  const { flushPending, setToastMessage, onAfterSave, t } = options
  try {
    const saved = await flushPending()
    setToastMessage(saved ? t('save.toast.saved') : t('save.toast.nothingToSave'))
    onAfterSave()
    return true
  } catch (err) {
    console.error('Save failed:', err)
    setToastMessage(formatSaveFailureMessage(err, t))
    return false
  }
}

function useSavePendingCommands(
  cancelAutoSave: () => void,
  canPersistRef: MutableRefObject<boolean>,
  flushPending: (pathFilter?: string) => Promise<boolean>,
) {
  const savePendingForPath = useCallback(
    (path: string): Promise<boolean> => {
      cancelAutoSave()
      return canPersistRef.current ? flushPending(path) : Promise.resolve(false)
    },
    [canPersistRef, cancelAutoSave, flushPending],
  )
  const savePending = useCallback((): Promise<boolean> => {
    cancelAutoSave()
    return canPersistRef.current ? flushPending() : Promise.resolve(false)
  }, [canPersistRef, cancelAutoSave, flushPending])
  return { savePendingForPath, savePending }
}

function useFlushLatestDraft(
  pendingContentRef: MutableRefObject<PendingContent | null>,
  flushPending: (pathFilter?: string) => Promise<boolean>,
  resolvePath?: EditorSaveConfig['resolvePath'],
) {
  return useCallback(async (path?: string) => {
    let snapshot = pendingContentRef.current
    const target = path ?? snapshot?.path
    if (!matchesPendingPath(snapshot, target, resolvePath)) return false
    do {
      if (await flushPending(target)) return true
      if (pendingContentRef.current === snapshot) return false
      snapshot = pendingContentRef.current
    } while (matchesPendingPath(snapshot, target, resolvePath))
    return true
  }, [flushPending, pendingContentRef, resolvePath])
}

function useImmediateSaveCommands(options: {
  pendingContentRef: MutableRefObject<PendingContent | null>
  cancelAutoSave: () => void
  flushPending: (pathFilter?: string) => Promise<boolean>
  setToastMessage: EditorSaveConfig['setToastMessage']
  onAfterSave: () => void
  resolvePath?: EditorSaveConfig['resolvePath']
  canPersistRef: MutableRefObject<boolean>
  disabledSaveMessage: string
  t: Translator
}) {
  const { pendingContentRef, cancelAutoSave, flushPending, setToastMessage, onAfterSave, resolvePath, canPersistRef, disabledSaveMessage, t } = options
  const flushLatest = useFlushLatestDraft(pendingContentRef, flushPending, resolvePath)
  const handleSave = useCallback(
    async (unsavedFallback?: PendingContent): Promise<boolean> => {
    cancelAutoSave()
    const pausedResult = pausedSaveResult({
      canPersistRef,
      pendingContentRef,
      unsavedFallback,
      setToastMessage,
      disabledSaveMessage,
      t,
    })
    if (pausedResult !== null) return pausedResult
    if (!pendingContentRef.current && unsavedFallback) pendingContentRef.current = unsavedFallback
    return persistImmediateSave({
      flushPending: flushLatest,
      setToastMessage,
      onAfterSave,
      t,
    })
    },
    [
      canPersistRef,
      cancelAutoSave,
      disabledSaveMessage,
      flushLatest,
      onAfterSave,
      pendingContentRef,
      setToastMessage,
      t,
    ],
  )

  const { savePendingForPath, savePending } = useSavePendingCommands(cancelAutoSave, canPersistRef, flushLatest)

  return { handleSave, savePendingForPath, savePending }
}

function useContentChangeCommand(options: {
  getDocumentBase?: EditorSaveConfig['getDocumentBase']
  pendingContentRef: MutableRefObject<PendingContent | null>
  autoSaveTimerRef: AutoSaveRef
  setTabs: EditorSaveConfig['setTabs']
  setToastMessage: EditorSaveConfig['setToastMessage']
  cancelAutoSave: () => void
  flushPending: FlushPending
  onAfterSaveRef: MutableRefObject<() => void>
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<string | readonly string[] | undefined>
  resolvePath?: EditorSaveConfig['resolvePath']
  t: Translator
}) {
  const { getDocumentBase, pendingContentRef, autoSaveTimerRef, setTabs, setToastMessage, cancelAutoSave, flushPending, onAfterSaveRef, canPersistRef, persistenceScopeRef, resolvePath, t } = options
  return useCallback(
    (path: string, content: string) => {
    const currentPath = resolveBufferedPath(path, resolvePath)
    if (!canWritePathToVault(currentPath, persistenceScopeRef.current ?? '')) return
    const previous = pendingContentRef.current
    // An editor can deliver the same buffer twice (a save flush, then its own debounce). That is not an edit:
    // counting it would void a recovery the user is confirming and rearm a save that already failed.
    if (isRepeatedDelivery(previous, currentPath, content, resolvePath)) return
    const base = previous && matchesPendingPath(previous, currentPath, resolvePath) ? previous.base : getDocumentBase?.(currentPath)
    recordDocumentEdit(base)
    const pending = { path: currentPath, content, base }
    pendingContentRef.current = pending
    applyTabContent(setTabs, currentPath, content)
    cancelAutoSave()
    if (!canPersistRef.current) return
      scheduleAutoSave(pending, {
        autoSaveTimerRef,
        pendingContentRef,
        canPersistRef,
        resolvePath,
        flushPending,
        onAfterSaveRef,
        setToastMessage,
        t,
      })
    },
    [
      autoSaveTimerRef,
      getDocumentBase,
      canPersistRef,
      cancelAutoSave,
      flushPending,
      onAfterSaveRef,
      pendingContentRef,
      persistenceScopeRef,
      resolvePath,
      setTabs,
      setToastMessage,
      t,
    ],
  )
}

function useEditorSaveCommands(options: EditorSaveCommandsParams) {
  const { pendingContentRef, autoSaveTimerRef, setTabs, setToastMessage, saveNote, onAfterSave, onAfterSaveRef, onBeforePersist, onNotePersisted, resolvePath, resolvePathBeforeSave, canPersistRef, persistenceScopeRef, persistenceScope, disabledSaveMessage, t } = options
  const { flushPending, drainForMutation } = usePendingContentFlush({
    pendingContentRef,
    saveNote,
    onBeforePersist,
    onNotePersisted,
    resolvePath,
    resolvePathBeforeSave,
    canPersistRef,
    persistenceScopeRef,
  })
  const cancelAutoSave = useCancelAutoSave(autoSaveTimerRef)
  usePendingContentScopeReset({
    cancelAutoSave,
    pendingContentRef,
    persistenceScope,
  })
  const { handleSave, savePendingForPath, savePending } = useImmediateSaveCommands({
    pendingContentRef,
    cancelAutoSave,
    flushPending,
    setToastMessage,
    onAfterSave,
    resolvePath,
    canPersistRef,
    disabledSaveMessage,
    t,
  })
  const handleContentChange = useContentChangeCommand({
    getDocumentBase: options.getDocumentBase,
    pendingContentRef,
    autoSaveTimerRef,
    setTabs,
    setToastMessage,
    cancelAutoSave,
    flushPending,
    onAfterSaveRef,
    canPersistRef,
    persistenceScopeRef,
    resolvePath,
    t,
  })

  return { handleSave, handleContentChange, savePendingForPath, savePending, drainForMutation }
}

export interface RecoveryTarget {
  path: string
  vaultPath?: string
  isActive: () => boolean
  flushBuffers: () => void
}

function draftNeedsRecovery(path: string, { base, pending, resolvePath }: {
  base?: DocumentBase
  pending: PendingContent | null
  resolvePath?: EditorSaveConfig['resolvePath']
}) {
  return base?.rejected || (!base && matchesPendingPath(pending, path, resolvePath))
}

interface ReloadDraftOptions {
  path: string
  owner?: string
  current: () => boolean
  flushBuffers: () => void
  pendingRef: MutableRefObject<PendingContent | null>
  timerRef: AutoSaveRef
  setTabs: EditorSaveConfig['setTabs']
}

async function reloadDraft({ path, owner, current, flushBuffers, pendingRef, timerRef, setTabs }: ReloadDraftOptions) {
  flushBuffers()
  if (!current()) return false
  cancelAutoSaveCycle(timerRef)
  const { content } = await createVaultBackend(owner).files.read(path)
  flushBuffers()
  if (!current()) return false
  cancelAutoSaveCycle(timerRef)
  pendingRef.current = null
  setTabs(tabs => tabs.map(tab => notePathsMatch(tab.entry.path, path)
    ? { ...tab, content, base: { content, vaultPath: owner } } : tab))
  cacheNoteContent(path, content)
  return true
}

function captureRecoveryDraft(
  target: RecoveryTarget,
  pendingRef: MutableRefObject<PendingContent | null>,
  base?: DocumentBase,
  getDocumentBase?: EditorSaveConfig['getDocumentBase'],
) {
  const pending = pendingRef.current
  const sameLineage = captureDocumentLineage(base)
  return () => target.isActive() && pendingRef.current === pending && sameLineage(getDocumentBase?.(target.path))
}

function useDraftRecovery(
  options: EditorSaveConfig,
  pendingRef: MutableRefObject<PendingContent | null>,
  timerRef: AutoSaveRef,
) {
  return useCallback(async (target: RecoveryTarget) => {
    const { path, vaultPath, flushBuffers } = target
    if (!isTauri() || !mayNeedDocumentBase(path)) return null
    flushBuffers()
    const pending = pendingRef.current
    const base = options.getDocumentBase?.(path)
    if (!draftNeedsRecovery(path, { base, pending, resolvePath: options.resolvePath })) return null
    const current = captureRecoveryDraft(target, pendingRef, base, options.getDocumentBase)
    const owner = base?.vaultPath ?? vaultPath
    if (!await nativeDocumentRequiresRevision(path, owner, invoke) || !current()) return null
    return () => reloadDraft({ path, owner, current, flushBuffers, pendingRef, timerRef, setTabs: options.setTabs })
  }, [options, pendingRef, timerRef])
}

export function useEditorSave(options: EditorSaveConfig) {
  const { updateVaultContent, setTabs, setToastMessage, onAfterSave = noop, onBeforePersist, onNotePersisted, resolvePath, resolvePathBeforeSave, canPersist = true, persistenceScope, disabledSaveMessage, locale = 'en' } = options
  const pendingContentRef = useRef<PendingContent | null>(null)
  const autoSaveTimerRef = useRef<AutoSaveCycle | null>(null)
  const canPersistRef = useLatestValueRef(canPersist)
  const persistenceScopeRef = useLatestValueRef(persistenceScope)
  const t = useMemo(() => createTranslator(locale), [locale])
  const disabledSaveText = disabledSaveMessage ?? t('save.toast.missingActiveVault')

  const updateTabAndContent = useCallback(
    (path: string, content: string) => {
      if (pendingContentRef.current && !matchesPendingContent(pendingContentRef.current, path, content, resolvePath)) {
      return
    }
    updateVaultContent(path, content)
    applyTabContent(setTabs, path, content)
    },
    [resolvePath, updateVaultContent, setTabs],
  )

  const { saveNoteAttempt: saveNote } = useSaveNote(updateTabAndContent, options.onContentConfirmed)
  const onAfterSaveRef = useOnAfterSaveRef(onAfterSave)

  const commands = useEditorSaveCommands({
    getDocumentBase: options.getDocumentBase,
    pendingContentRef,
    autoSaveTimerRef,
    setTabs,
    setToastMessage,
    saveNote,
    onAfterSave,
    onAfterSaveRef,
    onBeforePersist,
    onNotePersisted,
    resolvePath,
    resolvePathBeforeSave,
    canPersistRef,
    persistenceScopeRef,
    persistenceScope,
    disabledSaveMessage: disabledSaveText,
    t,
  })
  const hasPendingForPath = useCallback((path: string) =>
    matchesPendingPath(pendingContentRef.current, path, resolvePath), [resolvePath])
  const prepareDraftRecovery = useDraftRecovery(options, pendingContentRef, autoSaveTimerRef)
  return { ...commands, hasPendingForPath, prepareDraftRecovery }
}
