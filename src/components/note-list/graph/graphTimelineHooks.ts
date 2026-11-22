import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { detectCommunities, type GraphCommunities, structureKey } from './graphCommunities'
import type { GraphData, VisibleGraph } from './graphModel'
import { visibleGraph } from './graphModel'
import type { GraphSettings } from '../../../collections/collectionTypes'
import { readGraphPalette, useThemeSignature } from './graphPalette'
import { uncoveredCanvasWidth } from './graphCanvasInput'
import { REVEAL_MARGIN_PX, revealScrollLeft, TIMELINE_LABEL_WIDTH } from './graphTimelineLayout'
import { buildTimeline, type TimelineLane, type TimelineModel } from './graphTimelineModel'

/** Width used until the chart is measured, and where there is no layout to measure. */
const FALLBACK_WIDTH = 800

/** The width of an element, kept up to date as it is resized. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width || FALLBACK_WIDTH
}

/**
 * The topic groups of the notes the Map draws, detected on the main thread: the timeline has no layout
 * worker. Detection runs again only when those notes or their links change, matched to the previous result
 * so lanes keep their colors.
 */
function useTopicGroups(topics: VisibleGraph): GraphCommunities {
  const key = useMemo(() => structureKey(topics), [topics])
  const previous = useRef<GraphCommunities | null>(null)
  return useMemo(() => {
    const found = detectCommunities(topics, previous.current)
    previous.current = found
    return found
    // Keyed on the structure, not the object: a note save rebuilds `topics` without changing its groups.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

interface TimelineInput {
  data: GraphData
  settings: GraphSettings
}

/**
 * The timeline of the dated notes. The lanes are the Map's groups: detected over the same notes the Map draws
 * (the dated ones left out), so a topic has the same members, name and color in both views.
 */
export function useTimelineModel({ data, settings }: TimelineInput): TimelineModel {
  const all = useMemo(() => visibleGraph(data, { ...settings, showDatedNotes: true }), [data, settings])
  const topics = useMemo(() => visibleGraph(data, { ...settings, showDatedNotes: false }), [data, settings])
  const communities = useTopicGroups(topics)
  return useMemo(() => buildTimeline({ all, communities, groupNames: settings.groupNames }), [all, communities, settings.groupNames])
}

/** The Map's color of each lane's group, read from the theme (the document root holds the tokens); it changes with the theme. */
export function useLaneColors(lanes: readonly TimelineLane[]): ReadonlyMap<number, string> {
  const theme = useThemeSignature()
  return useMemo(() => {
    const palette = readGraphPalette(document.documentElement, {})
    const colors = new Map(lanes.map((lane) => [lane.slot, palette.groupColor(lane.slot)]))
    palette.dispose()
    return colors
    // `theme` is not read: its change is what makes the tokens resolve to other colors.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lanes, theme])
}

interface RevealSource {
  scroller: RefObject<HTMLElement | null>
  /** Where the open note's dot sits in the chart (without the label column); null when it has none. */
  dotX: number | null
  panelOpen: boolean
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const INSET_PROPERTY = '--graph-timeline-inset'

/**
 * When the editor panel opens over the open note's dot, or the note changes, scrolls the chart sideways to bring
 * the dot into the uncovered part. A chart that fits its width has nothing to scroll, so while the panel is open
 * the scroller gets the width the panel covers, and a margin, as empty room after the chart (the CSS variable the spacers read).
 */
export function useRevealOpenDot({ scroller, dotX, panelOpen }: RevealSource) {
  useEffect(() => {
    const element = scroller.current
    if (!element || !panelOpen) return
    const visibleWidth = uncoveredCanvasWidth(element)
    element.style.setProperty(INSET_PROPERTY, `${Math.max(0, element.clientWidth - visibleWidth) + REVEAL_MARGIN_PX}px`)
    if (dotX !== null) {
      const left = revealScrollLeft({ dotX: TIMELINE_LABEL_WIDTH + dotX, scrollLeft: element.scrollLeft, visibleWidth })
      if (left !== null) element.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }
    return () => {
      element.style.removeProperty(INSET_PROPERTY)
    }
  }, [scroller, dotX, panelOpen])
}
