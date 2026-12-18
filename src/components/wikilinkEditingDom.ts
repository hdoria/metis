import type { EditorView } from '@tiptap/pm/view'
import { findWikilinkAtPosition, type WikilinkBeforeCursor } from './wikilinkEditing'

const WIKILINK_SELECTOR = '.wikilink[data-target]'

export interface Bounds {
  top: number
  bottom: number
  left: number
  right: number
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

/** True while the pointer is in the strip between a hovered link and its toolbar, above or flipped below it. */
export function isInToolbarGap(point: { x: number; y: number }, link: Bounds | undefined, toolbar: Bounds | undefined): boolean {
  if (!link || !toolbar) return false
  const [gapTop, gapBottom] = toolbar.bottom <= link.top ? [toolbar.bottom, link.top] : [link.bottom, toolbar.top]
  return inside(point.y, gapTop, gapBottom)
    && inside(point.x, Math.min(link.left, toolbar.left), Math.max(link.right, toolbar.right))
}

function inside(value: number, start: number, end: number): boolean {
  return value >= start && value <= end
}
