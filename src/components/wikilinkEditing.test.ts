import { BlockNoteEditor } from '@blocknote/core'
import { TextSelection } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'
import { schema } from './editorSchema'
import { findWikilinkBeforeCursor, replaceEditedWikilink, startWikilinkEdit } from './wikilinkEditing'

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
})
