import type { EditorView } from '@tiptap/pm/view'
import { findWikilinkAtCursor, type WikilinkBeforeCursor } from './wikilinkEditing'
import { wikilinkElementIn, wikilinkForElement } from './wikilinkEditingDom'

const WIKILINK_SELECTOR = '.wikilink[data-target]'

export function isWikilinkEditShortcut(event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>) {
  return (event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k'
}

function wikilinkElementFrom(node: Node | null): HTMLElement | null {
  if (!(node instanceof Element)) return null
  return node.matches(WIKILINK_SELECTOR) ? node as HTMLElement : node.querySelector<HTMLElement>(WIKILINK_SELECTOR)
}

/** Siblings of a DOM caret that only blank text separates from it. */
function adjacentWikilinkElement(anchor: Node, offset: number): HTMLElement | null {
  if (anchor instanceof Element) {
    return wikilinkElementFrom(anchor.childNodes.item(offset - 1)) ?? wikilinkElementFrom(anchor.childNodes.item(offset))
  }
  const text = anchor.textContent ?? ''
  const before = text.slice(0, offset).trim() ? null : anchor.previousSibling
  const after = text.slice(offset).trim() ? null : anchor.nextSibling
  return wikilinkElementFrom(before) ?? wikilinkElementFrom(after)
}

function wikilinkAtDomCaret(view: Pick<EditorView, 'dom' | 'posAtDOM' | 'state'>, selection: Selection) {
  const { anchorNode: anchor, anchorOffset } = selection
  if (!anchor || !view.dom.contains(anchor)) return null
  const enclosing = wikilinkElementIn(view, anchor instanceof Element ? anchor : anchor.parentElement)
  const element = enclosing ?? adjacentWikilinkElement(anchor, anchorOffset)
  return element ? wikilinkForElement(view, element) : null
}

export function wikilinkForKeyboard(view: Pick<EditorView, 'dom' | 'posAtDOM' | 'state'>, selection: Selection | null): WikilinkBeforeCursor | null {
  const fromState = findWikilinkAtCursor(view.state)
  return fromState ?? (selection?.isCollapsed ? wikilinkAtDomCaret(view, selection) : null)
}

/** Cmd/Ctrl+Shift+K opens the picker for the wikilink touching the caret. */
