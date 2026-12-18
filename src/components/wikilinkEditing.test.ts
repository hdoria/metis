import { BlockNoteEditor } from '@blocknote/core'
import { TextSelection } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'
import { schema } from './editorSchema'
import { findWikilinkAtCursor, findWikilinkAtPosition, findWikilinkBeforeCursor, isWikilinkAt, replaceEditedWikilink, startWikilinkEdit } from './wikilinkEditing'

function selectionAfterLink() {
  const editor = BlockNoteEditor.create({ schema })
  editor.replaceBlocks(editor.document, [{
    type: 'paragraph',
    content: ['See ', { type: 'wikilink', props: { target: 'Plan|Read this' } }, ' today'],
  }])
  const state = editor._tiptapEditor.state
  let linkPosition = 0
  state.doc.descendants((node, pos) => {
    if (node.type.name === 'wikilink') linkPosition = pos
  })
  return state.apply(state.tr.setSelection(TextSelection.create(state.doc, linkPosition + 1)))
}

describe('editing a wikilink', () => {
  it('only offers the edit with the cursor immediately after a link', () => {
    const state = selectionAfterLink()
    expect(findWikilinkBeforeCursor(state)?.target).toBe('Plan|Read this')
    const earlier = TextSelection.create(state.doc, state.selection.from - 2)
    expect(findWikilinkBeforeCursor(state.apply(state.tr.setSelection(earlier)))).toBeNull()
  })

  it('keeps the original link until the pick and updates it in one transaction', () => {
    const state = selectionAfterLink()
    const session = startWikilinkEdit(state)!
    expect(state.doc.nodeAt(session.pos)?.attrs.target).toBe('Plan|Read this')
    const transaction = replaceEditedWikilink(state, session, 'New Plan#Agenda|Read this')!
    expect(transaction.steps).toHaveLength(1)
    const next = state.apply(transaction)
    expect(next.doc.nodeAt(session.pos)?.attrs.target).toBe('New Plan#Agenda|Read this')
    expect(next.doc.textContent).toBe(state.doc.textContent)
  })

  it('does not edit a note that changed or was replaced while the picker was open', () => {
    const state = selectionAfterLink()
    const session = startWikilinkEdit(state)!
    const changed = state.apply(state.tr.insertText('!'))
    expect(replaceEditedWikilink(changed, session, 'New Plan')).toBeNull()
    expect(replaceEditedWikilink(selectionAfterLink(), session, 'New Plan')).toBeNull()
  })

  it('finds the link on either side of the cursor for the keyboard', () => {
    const state = selectionAfterLink()
    const pos = state.selection.from - 1
    expect(findWikilinkAtCursor(state)).toEqual({ pos, target: 'Plan|Read this' })
    const before = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)))
    expect(findWikilinkAtCursor(before)).toEqual({ pos, target: 'Plan|Read this' })
    const away = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos - 2)))
    expect(findWikilinkAtCursor(away)).toBeNull()
    expect(findWikilinkAtPosition(state.doc, state.doc.content.size + 5)).toBeNull()
  })

  it('starts an edit for a hovered link wherever the cursor is', () => {
    const state = selectionAfterLink()
    const link = { pos: state.selection.from - 1, target: 'Plan|Read this' }
    const away = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1)))
    expect(startWikilinkEdit(away, link)).toEqual({ ...link, document: away.doc })
  })

  it('refuses a link snapshot that no longer matches the note', () => {
    const state = selectionAfterLink()
    const link = { pos: state.selection.from - 1, target: 'Plan|Read this' }
    expect(startWikilinkEdit(state, { ...link, target: 'Other' })).toBeNull()
    expect(startWikilinkEdit(state, { ...link, pos: link.pos - 1 })).toBeNull()
    expect(isWikilinkAt(state.doc, { ...link, pos: state.doc.content.size })).toBe(false)
    const shifted = state.apply(state.tr.insertText('Added ', link.pos - 'See '.length))
    expect(startWikilinkEdit(shifted, link)).toBeNull()
    expect(startWikilinkEdit(shifted, findWikilinkAtPosition(shifted.doc, link.pos + 6))?.target).toBe('Plan|Read this')
  })
})
