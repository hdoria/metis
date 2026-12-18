import type { BlockNoteEditor } from '@blocknote/core'
import { useEffect } from 'react'
import type { StartWikilinkEdit } from './useWikilinkEditSession'
import { isWikilinkEditShortcut, wikilinkForKeyboard } from './wikilinkEditingKeyboard'

export function useWikilinkEditShortcut(editor: BlockNoteEditor, start: StartWikilinkEdit) {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const view = editor.prosemirrorView
      if (!view || event.isComposing) return
      if (!isWikilinkEditShortcut(event)) return
      if (!(event.target instanceof Node) || !view.dom.contains(event.target)) return
      if (start(wikilinkForKeyboard(view, window.getSelection()), view.state.doc)) event.preventDefault()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [editor, start])
}
