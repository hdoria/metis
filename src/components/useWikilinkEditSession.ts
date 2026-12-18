import type { BlockNoteEditor } from '@blocknote/core'
import { useEditorState } from '@blocknote/react'
import { useCallback, useState } from 'react'
import { trackEvent } from '../lib/telemetry'
import { findByNotePath } from '../utils/notePathIdentity'
import { wikilinkTargetInOriginalForm } from '../utils/wikilinkTargetForm'
import { replaceEditedWikilink, startWikilinkEdit, type WikilinkBeforeCursor, type WikilinkEditSession } from './wikilinkEditing'
import { _wikilinkEntriesRef, _wikilinkSourcePathRef } from './wikilinkRenderContext'

export type ChooseWikilinkTarget = (target: string) => boolean
type EditorDocument = WikilinkEditSession['document']
/** Opens the picker for `link`; `seenIn` is the note the link was found in, refused once the note moved on. */
export type StartWikilinkEdit = (link: WikilinkBeforeCursor | null, seenIn?: EditorDocument) => boolean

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

function createEditSession(editor: BlockNoteEditor, link: WikilinkBeforeCursor | null, seenIn?: EditorDocument) {
  const state = editor.prosemirrorState
  if (!editor.isEditable) return null
  if (seenIn && seenIn !== state.doc) return null
  return startWikilinkEdit(state, link)
}

export function useWikilinkEditSession(editor: BlockNoteEditor) {
  const [session, setSession] = useState<WikilinkEditSession | null>(null)
  const liveSession = useEditorState({
    editor,
    selector: ({ editor }) => editor.prosemirrorState.doc === session?.document ? session : null,
    equalityFn: (a, b) => a === b,
  })
  const start = useCallback<StartWikilinkEdit>((link, seenIn) => {
    const next = createEditSession(editor, link, seenIn)
    if (!next) return false
    setSession(next)
    trackEvent('wikilink_edit_started', { link_kind: next.target.includes('#') ? 'heading' : 'note' })
    return true
  }, [editor])
  const close = useCallback(() => setSession(null), [])
  const choose = useCallback<ChooseWikilinkTarget>((target) => {
    setSession(null)
    return session !== null && applySelectedTarget(editor, session, target)
  }, [editor, session])

  return { session: liveSession, start, close, choose }
}
