import { type RefObject, useLayoutEffect, useMemo, useState } from 'react'
import type { GraphData } from './graphModel'
import { visibleGraph } from './graphModel'
import type { GraphSettings } from '../../../collections/collectionTypes'
import { useCommunities } from './graphMapHooks'
import { readGraphPalette, useThemeSignature } from './graphPalette'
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
  const communities = useCommunities(topics, true)
  return useMemo(() => {
    if (!communities) return { lanes: [], dots: [], start: 0, end: 0 }
    return buildTimeline({ all, communities, groupNames: settings.groupNames })
  }, [all, communities, settings.groupNames])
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
