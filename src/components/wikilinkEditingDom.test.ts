import { BlockNoteEditor } from '@blocknote/core'
import { TextSelection } from '@tiptap/pm/state'
import { afterEach, describe, expect, it } from 'vitest'
import { schema } from './editorSchema'
import { isInToolbarGap, wikilinkElementIn, wikilinkForElement } from './wikilinkEditingDom'
import { isWikilinkEditShortcut, wikilinkForKeyboard } from './wikilinkEditingKeyboard'

const mounted: HTMLElement[] = []

function mountEditor() {
  const editor = BlockNoteEditor.create({ schema })
  const root = document.createElement('div')
  document.body.append(root)
  mounted.push(root)
  editor.mount(root)
  editor.replaceBlocks(editor.document, [{
    type: 'paragraph',
    content: ['Left ', { type: 'wikilink', props: { target: 'Note B' } }, ' middle ', { type: 'wikilink', props: { target: 'Alpha Project' } }, ' right'],
  }])
  const view = editor.prosemirrorView!
  // Without React the inline node views stay empty: render what WikilinkInline renders into them.
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'wikilink') return
    const rendered = document.createElement('span')
    rendered.className = 'wikilink'
    rendered.dataset.target = String(node.attrs.target)
    rendered.textContent = String(node.attrs.target)
    view.nodeDOM(pos)?.appendChild(rendered)
  })
  const link = (target: string) => view.dom.querySelector<HTMLElement>(`.wikilink[data-target="${target}"]`)!
  return { editor, view, link }
}

function caretIn(node: Node, offset: number) {
  const selection = window.getSelection()!
  selection.collapse(node, offset)
  return selection
}

afterEach(() => {
  for (const root of mounted.splice(0)) root.remove()
})

describe('wikilink edit shortcut', () => {
  it('is Cmd or Ctrl with Shift and K only', () => {
    const base = { key: 'K', metaKey: false, ctrlKey: false, shiftKey: true, altKey: false }
    expect(isWikilinkEditShortcut({ ...base, metaKey: true })).toBe(true)
    expect(isWikilinkEditShortcut({ ...base, ctrlKey: true, key: 'k' })).toBe(true)
    expect(isWikilinkEditShortcut(base)).toBe(false)
    expect(isWikilinkEditShortcut({ ...base, metaKey: true, shiftKey: false })).toBe(false)
    expect(isWikilinkEditShortcut({ ...base, metaKey: true, altKey: true })).toBe(false)
  })
})

describe('finding the hovered wikilink', () => {
  it('maps the hovered element to the link in the note', () => {
    const { view, link } = mountEditor()
    const element = wikilinkElementIn(view, link('Alpha Project'))!
    const found = wikilinkForElement(view, element)!
    expect(found.target).toBe('Alpha Project')
    expect(view.state.doc.nodeAt(found.pos)?.attrs.target).toBe('Alpha Project')
  })

  it('ignores links rendered by another editor', () => {
    const first = mountEditor()
    const second = mountEditor()
    expect(wikilinkElementIn(first.view, second.link('Note B'))).toBeNull()
    expect(wikilinkElementIn(first.view, first.view.dom)).toBeNull()
    expect(wikilinkElementIn(first.view, null)).toBeNull()
  })
})

describe('finding the wikilink for the keyboard', () => {
  it('uses the editor cursor before or after a link', () => {
    const { view } = mountEditor()
    let pos = -1
    view.state.doc.descendants((node, at) => {
      if (node.attrs.target === 'Note B') pos = at
    })
    for (const at of [pos, pos + 1]) {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)))
      expect(wikilinkForKeyboard(view, null)).toEqual({ pos, target: 'Note B' })
    }
  })

  it('falls back to a DOM caret inside the rendered link', () => {
    const { view, link } = mountEditor()
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)))
    const found = wikilinkForKeyboard(view, caretIn(link('Alpha Project'), 0))
    expect(found?.target).toBe('Alpha Project')
  })

  it('ignores a caret outside this editor or away from links', () => {
    const { view } = mountEditor()
    const other = mountEditor()
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)))
    expect(wikilinkForKeyboard(view, caretIn(other.link('Note B'), 0))).toBeNull()
    expect(wikilinkForKeyboard(view, null)).toBeNull()
  })
})

describe('the gap between a hovered link and its toolbar', () => {
  const link = { top: 100, bottom: 120, left: 50, right: 150 }
  const above = { top: 60, bottom: 94, left: 40, right: 80 }
  const below = { top: 126, bottom: 160, left: 40, right: 80 }

  it('keeps the hover between the link and the toolbar above it', () => {
    expect(isInToolbarGap({ x: 60, y: 97 }, link, above)).toBe(true)
    expect(isInToolbarGap({ x: 200, y: 97 }, link, above)).toBe(false)
    expect(isInToolbarGap({ x: 60, y: 130 }, link, above)).toBe(false)
  })

  it('keeps the hover when the toolbar flipped below the link', () => {
    expect(isInToolbarGap({ x: 60, y: 123 }, link, below)).toBe(true)
    expect(isInToolbarGap({ x: 60, y: 97 }, link, below)).toBe(false)
  })

  it('drops the hover without bounds', () => {
    expect(isInToolbarGap({ x: 60, y: 97 }, undefined, above)).toBe(false)
    expect(isInToolbarGap({ x: 60, y: 97 }, link, undefined)).toBe(false)
  })
})
