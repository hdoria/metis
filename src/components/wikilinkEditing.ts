import type { Node as EditorNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'

export interface WikilinkBeforeCursor {
  pos: number
  target: string
}

export interface WikilinkEditSession extends WikilinkBeforeCursor {
  document: EditorNode
}

function wikilinkTarget(node: EditorNode | null | undefined): string | null {
  if (node?.type.name !== 'wikilink') return null
  const target: unknown = node.attrs.target
  return typeof target === 'string' && target.length > 0 ? target : null
}

export function findWikilinkBeforeCursor(state: EditorState): WikilinkBeforeCursor | null {
  const { selection } = state
  if (!selection.empty) return null

  const node = selection.$from.nodeBefore
  const target = wikilinkTarget(node)
  return node && target ? { pos: selection.from - node.nodeSize, target } : null
}

/** The wikilink right after or right before `pos`, preferring the one after. */
export function findWikilinkAtPosition(document: EditorNode, pos: number): WikilinkBeforeCursor | null {
  if (pos < 0 || pos > document.content.size) return null
  const $pos = document.resolve(pos)
  const after = wikilinkTarget($pos.nodeAfter)
  if (after) return { pos, target: after }
  const before = $pos.nodeBefore
  const target = wikilinkTarget(before)
  return before && target ? { pos: pos - before.nodeSize, target } : null
}

/** A wikilink touching a collapsed cursor on either side, for the keyboard shortcut. */
export function findWikilinkAtCursor(state: EditorState): WikilinkBeforeCursor | null {
  return state.selection.empty ? findWikilinkAtPosition(state.doc, state.selection.from) : null
}

export function isWikilinkAt(document: EditorNode, link: WikilinkBeforeCursor): boolean {
  if (link.pos < 0 || link.pos >= document.content.size) return false
  return wikilinkTarget(document.nodeAt(link.pos)) === link.target
}

/** Snapshots the note so a pick made after it changed is refused instead of landing on the wrong node. */
export function startWikilinkEdit(
  state: EditorState,
  link: WikilinkBeforeCursor | null = findWikilinkBeforeCursor(state),
): WikilinkEditSession | null {
  if (!link || !isWikilinkAt(state.doc, link)) return null
  return { pos: link.pos, target: link.target, document: state.doc }
}

/** Keep the link in the document until the picker confirms a replacement. */
export function replaceEditedWikilink(state: EditorState, session: WikilinkEditSession, target: string): Transaction | null {
  if (state.doc !== session.document) return null
  const node = state.doc.nodeAt(session.pos)
  if (node?.type.name !== 'wikilink' || node.attrs.target !== session.target) return null
  return state.tr.setNodeMarkup(session.pos, undefined, { ...node.attrs, target })
}
