import type { BlockNoteEditor } from '@blocknote/core'
import { useEditorState } from '@blocknote/react'
import { useCallback, useState } from 'react'
import { trackEvent } from '../lib/telemetry'
import { findByNotePath } from '../utils/notePathIdentity'
import { wikilinkTargetInOriginalForm } from '../utils/wikilinkTargetForm'
import { replaceEditedWikilink, startWikilinkEdit, type WikilinkEditSession } from './wikilinkEditing'
import { _wikilinkEntriesRef, _wikilinkSourcePathRef } from './wikilinkRenderContext'

export type ChooseWikilinkTarget = (target: string) => boolean

function applySelectedTarget(editor: BlockNoteEditor, session: WikilinkEditSession, target: string): boolean {
  const view = editor.prosemirrorView
  if (!view || !editor.isEditable) return false

  const entries = _wikilinkEntriesRef.current
  const formatted = wikilinkTargetInOriginalForm({
    entries,
    originalTarget: session.target,
    pickedTarget: target,
    sourceEntry: findByNotePath(entries, _wikilinkSourcePathRef.current),
  })
  const transaction = replaceEditedWikilink(view.state, session, formatted)
  if (!transaction) return false
  if (formatted !== session.target) view.dispatch(transaction)
  return true
}

export function useWikilinkEditSession(editor: BlockNoteEditor) {
  const [session, setSession] = useState<WikilinkEditSession | null>(null)
  const liveSession = useEditorState({
    editor,
    selector: ({ editor }) => editor.prosemirrorState.doc === session?.document ? session : null,
  })
  const onOpenChange = (open: boolean) => {
    const next = open ? startWikilinkEdit(editor.prosemirrorState) : null
    setSession(next)
    if (next) trackEvent('wikilink_edit_started', { link_kind: next.target.includes('#') ? 'heading' : 'note' })
  }
  const choose = useCallback<ChooseWikilinkTarget>((target) => {
    setSession(null)
    return session !== null && applySelectedTarget(editor, session, target)
  }, [editor, session])

  return { session: liveSession, onOpenChange, choose }
}
