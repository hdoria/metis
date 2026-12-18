import type { EditorView } from '@tiptap/pm/view'
import { findWikilinkAtCursor, findWikilinkAtPosition, type WikilinkBeforeCursor } from './wikilinkEditing'

const WIKILINK_SELECTOR = '.wikilink[data-target]'

export interface Bounds {
  top: number
  bottom: number
  left: number
  right: number
}

export function isWikilinkEditShortcut(event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>) {
  return (event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k'
}

/** The rendered wikilink under `target`, only when it belongs to this editor. */
export function wikilinkElementIn(view: Pick<EditorView, 'dom'>, target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const element = target.closest<HTMLElement>(WIKILINK_SELECTOR)
  return element && view.dom.contains(element) ? element : null
}

export function wikilinkForElement(view: Pick<EditorView, 'posAtDOM' | 'state'>, element: HTMLElement): WikilinkBeforeCursor | null {
  try {
    return findWikilinkAtPosition(view.state.doc, view.posAtDOM(element, 0))
  } catch {
    return null
  }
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

/**
 * The wikilink a keyboard user means: the editor selection first, then the DOM caret,
 * which can sit inside the link's rendered element where the editor does not map it.
 */
export function wikilinkForKeyboard(view: Pick<EditorView, 'dom' | 'posAtDOM' | 'state'>, selection: Selection | null): WikilinkBeforeCursor | null {
  const fromState = findWikilinkAtCursor(view.state)
  if (fromState) return fromState
  const anchor = selection?.isCollapsed ? selection.anchorNode : null
  if (!selection || !anchor || !view.dom.contains(anchor)) return null

  const enclosing = wikilinkElementIn(view, anchor instanceof Element ? anchor : anchor.parentElement)
  const element = enclosing ?? adjacentWikilinkElement(anchor, selection.anchorOffset)
  return element && view.dom.contains(element) ? wikilinkForElement(view, element) : null
}

/** True while the pointer is in the strip between a hovered link and its toolbar, above or flipped below it. */
export function isInToolbarGap(point: { x: number; y: number }, link: Bounds | undefined, toolbar: Bounds | undefined): boolean {
  if (!link || !toolbar) return false
  const [gapTop, gapBottom] = toolbar.bottom <= link.top ? [toolbar.bottom, link.top] : [link.bottom, toolbar.top]
  return point.y >= gapTop && point.y <= gapBottom
    && point.x >= Math.min(link.left, toolbar.left) && point.x <= Math.max(link.right, toolbar.right)
}
