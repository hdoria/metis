import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import * as codeMirror from '../hooks/useCodeMirror'
import * as rawUtils from '../utils/rawEditorUtils'
import { RawEditorView } from './RawEditorView'

const props = {
  content: 'Original small note',
  path: '/disposable-vault/first.md',
  entries: [],
  onContentChange: vi.fn(),
  onSave: vi.fn(),
}
function editor(): EditorView {
  return (screen.getByTestId('raw-editor-codemirror') as HTMLElement & { __cmView: EditorView }).__cmView
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('RawEditorView large document guard', () => {
  it.each([
    ['long line', 'x'.repeat(100_000)],
    ['total size', 'x\n'.repeat(500_000)],
  ])('shows a localized fallback before editor hooks or YAML parsing for %s', (_name, content) => {
    const hook = vi.spyOn(codeMirror, 'useCodeMirror')
    const yaml = vi.spyOn(rawUtils, 'detectYamlError')
    const onContentChange = vi.fn()
    render(<RawEditorView {...props} content={content} locale="pt-BR" onContentChange={onContentChange} />)
    expect(screen.getByRole('status')).toHaveTextContent('Este arquivo é grande demais')
    expect(screen.getByRole('status')).toHaveTextContent('Métis')
    expect(screen.queryByTestId('raw-editor-codemirror')).not.toBeInTheDocument()
    expect(hook).not.toHaveBeenCalled()
    expect(yaml).not.toHaveBeenCalled()
    expect(onContentChange).not.toHaveBeenCalled()
  })

  it('defaults the fallback to English', () => {
    render(<RawEditorView {...props} content={'x'.repeat(100_000)} />)
    expect(screen.getByRole('heading')).toHaveTextContent('This file is too large')
  })

  it.each([false, true])('flushes old pending edits to their own path before the large note and restores editing (same path: %s)', (samePath) => {
    vi.useFakeTimers()
    const onContentChange = vi.fn()
    const latestContentRef = { current: null as string | null }
    const { rerender, unmount } = render(<RawEditorView key={props.path} {...props} latestContentRef={latestContentRef} onContentChange={onContentChange} />)
    act(() => editor().dispatch({ changes: { from: 0, to: editor().state.doc.length, insert: 'Edited first note' } }))
    expect(latestContentRef.current).toBe('Edited first note')
    expect(onContentChange).not.toHaveBeenCalled()

    const largePath = samePath ? props.path : '/disposable-vault/large.md'
    rerender(<RawEditorView key={largePath} {...props} path={largePath} content={'x'.repeat(100_000)} latestContentRef={latestContentRef} onContentChange={onContentChange} />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(onContentChange).toHaveBeenCalledExactlyOnceWith(props.path, 'Edited first note')
    act(() => vi.advanceTimersByTime(1_000))
    expect(onContentChange).toHaveBeenCalledTimes(1)

    const nextPath = samePath ? props.path : '/disposable-vault/next.md'
    rerender(<RawEditorView key={nextPath} {...props} path={nextPath} content="Next small note" latestContentRef={latestContentRef} onContentChange={onContentChange} />)
    expect(editor().state.doc.toString()).toBe('Next small note')
    act(() => editor().dispatch({ changes: { from: editor().state.doc.length, insert: ' edited' } }))
    unmount()
    expect(onContentChange).toHaveBeenLastCalledWith(nextPath, 'Next small note edited')
    expect(onContentChange).toHaveBeenCalledTimes(2)
  })

  it('keeps pending edits on their original path with the production note identity key', () => {
    vi.useFakeTimers()
    const onContentChange = vi.fn()
    const { rerender } = render(<RawEditorView key={props.path} {...props} onContentChange={onContentChange} />)
    act(() => editor().dispatch({ changes: { from: 0, insert: 'Pending ' } }))
    rerender(<RawEditorView key="/disposable-vault/next.md" {...props} path="/disposable-vault/next.md" content="Next small note" onContentChange={onContentChange} />)
    act(() => vi.advanceTimersByTime(500))
    expect(onContentChange).toHaveBeenCalledExactlyOnceWith(props.path, 'Pending Original small note')
    expect(editor().state.doc.toString()).toBe('Next small note')
  })

  it('syncs ordinary incoming content on the same path without an editor remount', () => {
    const { rerender } = render(<RawEditorView {...props} />)
    const view = editor()
    rerender(<RawEditorView {...props} content="Externally updated small note" />)
    expect(editor()).toBe(view)
    expect(editor().state.doc.toString()).toBe('Externally updated small note')
  })

  it('restores read-only semantics after leaving a large document', () => {
    const { rerender } = render(<RawEditorView {...props} content={'x'.repeat(100_000)} readOnly />)
    rerender(<RawEditorView {...props} content="Read-only small note" readOnly />)
    expect(editor().state.facet(EditorState.readOnly)).toBe(true)
    expect(editor().contentDOM).toHaveAttribute('contenteditable', 'false')
  })
})
