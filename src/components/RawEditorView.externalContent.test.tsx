import { act, render, screen } from '@testing-library/react'
import type { EditorView } from '@codemirror/view'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RawEditorView } from './RawEditorView'

const path = '/vault/note/draft.md'

function setup(content = 'original') {
  const onContentChange = vi.fn()
  const props = { path, entries: [], onSave: vi.fn(), onContentChange }
  const view = render(<RawEditorView {...props} content={content} />)
  const cm = (screen.getByTestId('raw-editor-codemirror') as HTMLElement & { __cmView: EditorView }).__cmView
  const type = (text: string) => act(() => { cm.dispatch({ changes: { from: 0, to: cm.state.doc.length, insert: text } }) })
  const parentHolds = (text: string) => view.rerender(<RawEditorView {...props} content={text} />)
  const settle = () => act(() => { vi.advanceTimersByTime(600) })
  return { onContentChange, type, parentHolds, settle }
}

describe('RawEditorView external content', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('does not deliver a draft again once the parent already holds it', () => {
    const { onContentChange, type, parentHolds, settle } = setup()
    type('draft')
    parentHolds('draft')
    settle()
    expect(onContentChange).not.toHaveBeenCalled()
  })

  it('does not bring flushed typing back after a reload replaces it', () => {
    const { onContentChange, type, parentHolds, settle } = setup()
    type('draft v2')
    parentHolds('draft v2')
    parentHolds('reloaded from disk')
    settle()
    expect(onContentChange).not.toHaveBeenCalled()
  })

  it('still delivers typing the parent does not hold yet', () => {
    const { onContentChange, type, parentHolds, settle } = setup()
    type('link [[X]]')
    parentHolds('link [[X]]')
    type('link [[X]] abc')
    parentHolds('link [[X]]')
    settle()
    expect(onContentChange).toHaveBeenLastCalledWith(path, 'link [[X]] abc')
  })

  it('keeps newer typing when an older delivery of its own catches up', () => {
    const { onContentChange, type, parentHolds, settle } = setup()
    type('a')
    settle()
    expect(onContentChange).toHaveBeenLastCalledWith(path, 'a')
    type('ab')
    parentHolds('a')
    settle()
    expect(onContentChange).toHaveBeenLastCalledWith(path, 'ab')
  })
})
