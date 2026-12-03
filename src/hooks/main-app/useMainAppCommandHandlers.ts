import { useCallback, useMemo, useState } from 'react'
import { translate } from '../../lib/i18n'
import type { VaultEntry } from '../../types'
import { canCustomizeColumnsForSelection, runNativeTextHistoryCommand } from '../../utils/appOrchestration'
import { hasNoteIconValue } from '../../utils/noteIcon'
import { useAppCommandAiActions } from '../useAppCommandAiActions'
import { useInboxOrganizeAdvance } from '../useInboxOrganizeAdvance'
import type { MainAppRetargeting } from './useMainAppWindow'

export type MainAppCommandHandlers = ReturnType<typeof useMainAppCommandHandlers>

function useRetargetingCommands({ noteRetargetingUi }: MainAppRetargeting) {
  const changeNoteTypeCommand = useMemo(
    () => noteRetargetingUi.canChangeActiveNoteType ? noteRetargetingUi.openChangeNoteTypeDialog : undefined,
    [noteRetargetingUi.canChangeActiveNoteType, noteRetargetingUi.openChangeNoteTypeDialog],
  )
  const moveNoteToFolderCommand = useMemo(
    () => noteRetargetingUi.canMoveActiveNoteToFolder ? noteRetargetingUi.openMoveNoteToFolderDialog : undefined,
    [noteRetargetingUi.canMoveActiveNoteToFolder, noteRetargetingUi.openMoveNoteToFolderDialog],
  )
  return { changeNoteTypeCommand, moveNoteToFolderCommand }
}

function useOrganizeCommands(ctx: MainAppRetargeting) {
  const { notes, effectiveSelection, explicitOrganizationEnabled } = ctx
  const handleToggleOrganizedWithInboxAdvance = useInboxOrganizeAdvance({
    activeTabPath: notes.activeTabPath,
    activeTabPathRef: notes.activeTabPathRef,
    autoAdvanceEnabled: ctx.settings.auto_advance_inbox_after_organize === true,
    entries: ctx.visibleEntries,
    onSelectNote: notes.handleSelectNote,
    onToggleOrganized: ctx.entryActions.handleToggleOrganized,
    requestedActiveTabPathRef: notes.requestedActiveTabPathRef,
    selection: effectiveSelection,
    visibleNotesRef: ctx.visibleNotesRef,
  })
  const toggleOrganizedCommand = explicitOrganizationEnabled ? handleToggleOrganizedWithInboxAdvance : undefined
  const canCustomizeNoteListColumns = useMemo(() => (
    canCustomizeColumnsForSelection(effectiveSelection, explicitOrganizationEnabled)
  ), [effectiveSelection, explicitOrganizationEnabled])
  return { toggleOrganizedCommand, canCustomizeNoteListColumns }
}

function useRestoreDeletedNoteCommand({ activeDeletedFile, handleDiscardFile }: MainAppRetargeting) {
  return useMemo(() => {
    if (!activeDeletedFile) return undefined
    return () => {
      void handleDiscardFile(activeDeletedFile.relativePath)
    }
  }, [activeDeletedFile, handleDiscardFile])
}

interface DraftRecovery {
  entry: VaultEntry
  confirm: () => Promise<boolean>
}

// Métis: a manual reload first offers to recover the active note's unsaved draft.
function useDraftRecoveryDialog({ vault, setToastMessage, appLocale }: MainAppRetargeting) {
  const [draftRecovery, setDraftRecovery] = useState<DraftRecovery | null>(null)
  const cancelDraftRecovery = useCallback(() => setDraftRecovery(null), [])
  const confirmDraftRecovery = async () => {
    setDraftRecovery(null)
    if (!draftRecovery) return
    try {
      if (await draftRecovery.confirm()) vault.clearUnsaved(draftRecovery.entry.path)
    } catch (error) {
      setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) }))
    }
  }
  return { draftRecovery, setDraftRecovery, cancelDraftRecovery, confirmDraftRecovery }
}

function useManualVaultReload(ctx: MainAppRetargeting) {
  const { vault, setToastMessage, notes, appSave, hasEditorDraft, resolvedPath } = ctx
  const { draftRecovery, setDraftRecovery, cancelDraftRecovery, confirmDraftRecovery } = useDraftRecoveryDialog(ctx)
  const reloadVaultForCommand = vault.reloadVault
  const handleManualVaultReload = useCallback(async () => {
    const path = notes.activeTabPathRef.current
    const entry = notes.tabs.find((tab) => tab.entry.path === path)?.entry
    if (path && entry) {
      const confirm = await appSave.prepareDraftRecovery({
        path,
        vaultPath: entry.workspace?.path ?? resolvedPath,
        flushBuffers: () => {
          hasEditorDraft(path)
        },
        isActive: () => notes.activeTabPathRef.current === path,
      })
      if (confirm) {
        setDraftRecovery({ entry, confirm })
        return
      }
    }
    const entries = await reloadVaultForCommand()
    setToastMessage(`Vault reloaded (${entries.length} ${entries.length === 1 ? 'entry' : 'entries'})`)
  }, [appSave, hasEditorDraft, notes, reloadVaultForCommand, resolvedPath, setDraftRecovery, setToastMessage])
  return { handleManualVaultReload, draftRecovery, cancelDraftRecovery, confirmDraftRecovery }
}

function useHistoryCommands({ notes }: MainAppRetargeting) {
  const undoCommand = useCallback(() => {
    if (runNativeTextHistoryCommand('undo')) return
    void notes.handleUndo()
  }, [notes])
  const redoCommand = useCallback(() => {
    if (runNativeTextHistoryCommand('redo')) return
    void notes.handleRedo()
  }, [notes])
  return { undoCommand, redoCommand }
}

export function useMainAppCommandHandlers(ctx: MainAppRetargeting) {
  const { vaultSwitcher, restoreVaultAiGuidance, notes, vault } = ctx
  const removeActiveVaultCommand = useCallback(() => {
    vaultSwitcher.removeVault(vaultSwitcher.vaultPath)
  }, [vaultSwitcher])
  const restoreVaultAiGuidanceCommand = useCallback(() => {
    void restoreVaultAiGuidance()
  }, [restoreVaultAiGuidance])
  const retargetingCommands = useRetargetingCommands(ctx)
  const activeNoteHasIcon = useMemo(() => {
    const entry = vault.entries.find((candidate) => candidate.path === notes.activeTabPath)
    return hasNoteIconValue(entry?.icon)
  }, [notes.activeTabPath, vault.entries])
  const organizeCommands = useOrganizeCommands(ctx)
  const restoreDeletedNoteCommand = useRestoreDeletedNoteCommand(ctx)
  const manualVaultReload = useManualVaultReload(ctx)
  return {
    ...ctx, ...retargetingCommands, ...organizeCommands, removeActiveVaultCommand, restoreVaultAiGuidanceCommand,
    activeNoteHasIcon, restoreDeletedNoteCommand, ...manualVaultReload,
  }
}

export function useMainAppCommandAiActions(ctx: MainAppCommandHandlers) {
  const commandAiActions = useAppCommandAiActions(
    ctx.aiFeaturesEnabled,
    ctx.dialogs,
    ctx.aiAgentsStatus,
    ctx.vaultAiGuidanceStatus,
    ctx.restoreVaultAiGuidanceCommand,
    ctx.aiAgentPreferences,
  )
  const historyCommands = useHistoryCommands(ctx)
  return { commandAiActions, ...historyCommands }
}
