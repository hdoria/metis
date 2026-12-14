import type { Node as EditorDocument } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'

export interface WikilinkBeforeCursor {
  pos: number
  target: string
}

export interface WikilinkEditSession extends WikilinkBeforeCursor {
  document: EditorDocument
}

export function findWikilinkBeforeCursor(state: EditorState): WikilinkBeforeCursor | null {
  const { selection } = state
  if (!selection.empty) return null

  const node = selection.$from.nodeBefore
  if (node?.type.name !== 'wikilink') return null

  const target: unknown = node.attrs.target
  if (typeof target !== 'string' || target.length === 0) return null
  return { pos: selection.from - node.nodeSize, target }
}

export function startWikilinkEdit(state: EditorState): WikilinkEditSession | null {
  const link = findWikilinkBeforeCursor(state)
  return link ? { ...link, document: state.doc } : null
}

/** Keep the link in the document until the picker confirms a replacement. */
export function replaceEditedWikilink(state: EditorState, session: WikilinkEditSession, target: string): Transaction | null {
  if (state.doc !== session.document) return null
  const node = state.doc.nodeAt(session.pos)
  if (node?.type.name !== 'wikilink' || node.attrs.target !== session.target) return null
  return state.tr.setNodeMarkup(session.pos, undefined, { ...node.attrs, target })
}
