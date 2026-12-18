import type { BlockNoteEditor } from '@blocknote/core'
import { useEditorState } from '@blocknote/react'
import { useEffect, useState } from 'react'
import { isWikilinkAt, type WikilinkBeforeCursor, type WikilinkEditSession } from './wikilinkEditing'
import { isInToolbarGap, wikilinkElementIn, wikilinkForElement } from './wikilinkEditingDom'

export const EDIT_TOOLBAR_CLASS = 'metis-wikilink-edit-toolbar'
const TOOLBAR_SELECTOR = `.${EDIT_TOOLBAR_CLASS}`

interface HoveredWikilink {
  link: WikilinkBeforeCursor
  document: WikilinkEditSession['document']
  element: HTMLElement
}

function hoveredLink(editor: BlockNoteEditor, target: EventTarget | null): HoveredWikilink | null {
  const view = editor.prosemirrorView
  if (!view || !editor.isEditable) return null
  const element = wikilinkElementIn(view, target)
  if (!element) return null
  const link = wikilinkForElement(view, element)
  return link ? { link, element, document: view.state.doc } : null
}

function pointerNearToolbar(event: PointerEvent, hover: HoveredWikilink | null) {
  if (!hover) return false
  if (event.target instanceof Element && event.target.closest(TOOLBAR_SELECTOR)) return true
  const toolbar = document.querySelector<HTMLElement>(TOOLBAR_SELECTOR)
  return isInToolbarGap(
    { x: event.clientX, y: event.clientY },
    hover.element.getBoundingClientRect(),
    toolbar?.getBoundingClientRect(),
  )
}

function nextHover(editor: BlockNoteEditor, event: PointerEvent, current: HoveredWikilink | null) {
  const next = hoveredLink(editor, event.target)
  if (!next) return pointerNearToolbar(event, current) ? current : null
  if (current?.element === next.element && current.document === next.document) return current
  return next
}

function liveHover(editor: Pick<BlockNoteEditor, 'isEditable' | 'prosemirrorState'>, hover: HoveredWikilink | null) {
  if (!hover || !editor.isEditable) return null
  const { doc } = editor.prosemirrorState
  if (doc !== hover.document) return null
  return isWikilinkAt(doc, hover.link) ? hover : null
}

export function useHoveredWikilink(editor: BlockNoteEditor) {
  const [hovered, setHovered] = useState<HoveredWikilink | null>(null)
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      setHovered(current => nextHover(editor, event, current))
    }
    document.addEventListener('pointermove', onPointerMove)
    return () => document.removeEventListener('pointermove', onPointerMove)
  }, [editor])
  return useEditorState({
    editor,
    selector: ({ editor }) => liveHover(editor, hovered),
    equalityFn: (a, b) => a === b,
  })
}
