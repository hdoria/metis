import './GraphTimeline.css'
import { type KeyboardEvent, type MouseEvent, type PointerEvent, useMemo, useRef, useState } from 'react'
import type { GraphSettings } from '../../../collections/collectionTypes'
import type { GraphLayoutBindings } from '../../../collections/layoutRegistry'
import { type AppLocale, translate } from '../../../lib/i18n'
import type { VaultEntry } from '../../../types'
import { NO_GROUP } from './graphCommunities'
import { GraphEmptyState } from './GraphEmptyState'
import type { GraphData } from './graphModel'
import type { TimelineDot, TimelineLane, TimelineModel } from './graphTimelineModel'
import { useElementWidth, useLaneColors, useRevealOpenDot, useTimelineModel } from './graphTimelineHooks'
import {
  dotY,
  monthTicks,
  TIMELINE_AXIS_HEIGHT,
  TIMELINE_DOT_RADIUS,
  TIMELINE_LABEL_WIDTH,
  TIMELINE_LANE_HEIGHT,
  timelineScale,
} from './graphTimelineLayout'
import { trimmedTimeline } from './graphTimelineRange'

export interface GraphTimelineProps {
  data: GraphData
  settings: GraphSettings
  graph: GraphLayoutBindings
  selectedNotePath: string | null
  locale: AppLocale
  onOpen: (entry: VaultEntry, event: MouseEvent) => void
}

type ChartProps = Omit<GraphTimelineProps, 'data' | 'settings'> & { model: TimelineModel; hiddenCount: number; onShowEarlier: () => void }

interface Hover {
  dot: TimelineDot
  rect: DOMRect
}

const FALLBACK_COLOR = 'currentColor'
/** A tooltip this close to the top of the screen opens below its dot instead. */
const TOOLTIP_FLIP_MARGIN = 72

function laneTitle(lane: TimelineLane, locale: AppLocale): string {
  return lane.group === NO_GROUP ? translate(locale, 'graph.timeline.noTopic') : lane.title
}

function dateLabel({ time, kind }: Pick<TimelineDot, 'time' | 'kind'>, locale: AppLocale): string {
  const options: Intl.DateTimeFormatOptions = kind === 'month' ? { month: 'long', year: 'numeric' } : { dateStyle: 'medium' }
  const text = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(time)
  return kind === 'week' ? translate(locale, 'graph.timeline.weekOf', { date: text }) : text
}

function LaneLabels({ lanes, colors, locale }: { lanes: readonly TimelineLane[]; colors: ReadonlyMap<number, string>; locale: AppLocale }) {
  return (
    <div className="graph-timeline__labels" style={{ width: TIMELINE_LABEL_WIDTH }}>
      {lanes.map((lane, position) => (
        <div key={lane.group} className="graph-timeline__label" data-odd={position % 2 === 1} style={{ height: TIMELINE_LANE_HEIGHT }} title={laneTitle(lane, locale)} data-testid="graph-timeline-lane">
          <span className="graph-timeline__swatch" style={{ background: colors.get(lane.slot) ?? FALLBACK_COLOR }} />
          <span className="graph-timeline__lane-name">{laneTitle(lane, locale)}</span>
          <span className="graph-timeline__lane-count">{lane.count}</span>
        </div>
      ))}
    </div>
  )
}

interface EarlierProps {
  count: number
  locale: AppLocale
  onShow: () => void
}

/** Stands in the corner of the axis for the early notes the trimmed range leaves out; a click brings them back. */
function EarlierMarker({ count, locale, onShow }: EarlierProps) {
  const text = translate(locale, count === 1 ? 'graph.timeline.earlierOne' : 'graph.timeline.earlierOther', { count })
  return (
    <button type="button" className="graph-timeline__earlier" data-testid="graph-timeline-earlier" title={text} onClick={onShow}>
      {text}
    </button>
  )
}

function Tooltip({ hover, lanes, locale }: { hover: Hover; lanes: readonly TimelineLane[]; locale: AppLocale }) {
  const { dot, rect } = hover
  const below = rect.top < TOOLTIP_FLIP_MARGIN
  const lane = lanes[dot.lane]
  return (
    <div
      className="graph-timeline__tooltip"
      role="tooltip"
      data-testid="graph-timeline-tooltip"
      style={{ left: rect.left + rect.width / 2, top: below ? rect.bottom + 6 : rect.top - 6, transform: below ? 'translateX(-50%)' : 'translate(-50%, -100%)' }}
    >
      <strong>{dot.entry.title}</strong>
      <span>{dateLabel(dot, locale)}{lane ? ` · ${laneTitle(lane, locale)}` : ''}</span>
    </div>
  )
}

function useDotLookup(model: TimelineModel) {
  const byPath = useMemo(() => new Map(model.dots.map((dot) => [dot.id, dot])), [model.dots])
  return (target: EventTarget): TimelineDot | undefined => {
    const path = target instanceof Element ? target.closest('[data-note-path]')?.getAttribute('data-note-path') : null
    return path ? byPath.get(path) : undefined
  }
}

type ChartScale = ReturnType<typeof timelineScale>

interface LanesProps {
  model: TimelineModel
  scale: ChartScale
  ticks: ReturnType<typeof monthTicks>
  colors: ReadonlyMap<number, string>
  selectedNotePath: string | null
  onPointerOver: (event: PointerEvent) => void
  onPointerLeave: () => void
}

/** The lane stripes, the month lines and one dot per dated note. Memoised by its inputs, so hovering does not redraw the dots. */
function LanesSvg({ model, scale, ticks, colors, selectedNotePath, onPointerOver, onPointerLeave }: LanesProps) {
  const height = model.lanes.length * TIMELINE_LANE_HEIGHT
  const dots = useMemo(
    () =>
      model.dots.map((dot) => (
        <circle
          key={dot.id}
          className="graph-timeline__dot"
          data-note-path={dot.id}
          data-kind={dot.kind}
          data-selected={dot.id === selectedNotePath ? 'true' : undefined}
          cx={scale.x(dot.time)}
          cy={dotY(dot.lane, dot.id)}
          r={TIMELINE_DOT_RADIUS[dot.kind]}
          fill={colors.get(model.lanes[dot.lane]?.slot ?? NO_GROUP) ?? FALLBACK_COLOR}
        />
      )),
    [model, scale, colors, selectedNotePath],
  )
  return (
    <svg className="graph-timeline__lanes" width={scale.plotWidth} height={height} data-testid="graph-timeline-lanes" onPointerOver={onPointerOver} onPointerLeave={onPointerLeave}>
      {model.lanes.map((lane, position) => (
        <rect key={lane.group} className="graph-timeline__stripe" data-odd={position % 2 === 1} y={position * TIMELINE_LANE_HEIGHT} width={scale.plotWidth} height={TIMELINE_LANE_HEIGHT} />
      ))}
      {ticks.map((tick) => (
        <line key={tick.time} className="graph-timeline__gridline" x1={tick.x} x2={tick.x} y2={height} />
      ))}
      {dots}
    </svg>
  )
}

function AxisSvg({ ticks, width }: { ticks: ReturnType<typeof monthTicks>; width: number }) {
  return (
    <svg className="graph-timeline__axis" width={width} height={TIMELINE_AXIS_HEIGHT} aria-hidden="true">
      {ticks.map((tick) => (
        <g key={tick.time}>
          <line className="graph-timeline__tick" x1={tick.x} x2={tick.x} y1={TIMELINE_AXIS_HEIGHT - 8} y2={TIMELINE_AXIS_HEIGHT} />
          <text className="graph-timeline__tick-label" x={tick.x + 4} y={TIMELINE_AXIS_HEIGHT - 10}>
            {tick.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

function TimelineChart({ model, hiddenCount, onShowEarlier, graph, selectedNotePath, locale, onOpen }: ChartProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const width = useElementWidth(scroller)
  const colors = useLaneColors(model.lanes)
  const scale = useMemo(() => timelineScale({ start: model.start, end: model.end, available: width - TIMELINE_LABEL_WIDTH }), [model.start, model.end, width])
  const ticks = useMemo(() => monthTicks({ start: model.start, end: model.end, scale, locale }), [model.start, model.end, scale, locale])
  const dotAt = useDotLookup(model)
  const selected = model.dots.find((dot) => dot.id === selectedNotePath)
  useRevealOpenDot({ scroller, dotX: selected ? scale.x(selected.time) : null, panelOpen: graph.panelOpen })
  const [hover, setHover] = useState<Hover | null>(null)
  const onPointerOver = (event: PointerEvent) => {
    const dot = dotAt(event.target)
    setHover(dot ? { dot, rect: (event.target as Element).getBoundingClientRect() } : null)
  }
  const onClick = (event: MouseEvent) => {
    const dot = dotAt(event.target)
    if (dot) onOpen(dot.entry, event)
    else graph.onBackgroundClick()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') graph.onBackgroundClick()
  }
  return (
    <div className="graph-layout graph-timeline" data-testid="graph-timeline" data-dot-count={model.dots.length} data-lane-count={model.lanes.length}>
      <div
        ref={scroller}
        className="graph-timeline__scroller"
        role="region"
        tabIndex={0}
        aria-label={translate(locale, 'graph.timeline.label', { count: model.dots.length })}
        data-layout-panel-keep=""
        onClick={onClick}
        onKeyDown={onKeyDown}
        onScroll={() => setHover(null)}
      >
        <div className="graph-timeline__head" style={{ height: TIMELINE_AXIS_HEIGHT }}>
          <div className="graph-timeline__corner" style={{ width: TIMELINE_LABEL_WIDTH }}>
            {hiddenCount > 0 && <EarlierMarker count={hiddenCount} locale={locale} onShow={onShowEarlier} />}
          </div>
          <AxisSvg ticks={ticks} width={scale.plotWidth} />
          <div className="graph-timeline__inset" />
        </div>
        <div className="graph-timeline__body">
          <LaneLabels lanes={model.lanes} colors={colors} locale={locale} />
          <LanesSvg model={model} scale={scale} ticks={ticks} colors={colors} selectedNotePath={selectedNotePath} onPointerOver={onPointerOver} onPointerLeave={() => setHover(null)} />
          <div className="graph-timeline__inset" />
        </div>
      </div>
      {hover && <Tooltip hover={hover} lanes={model.lanes} locale={locale} />}
    </div>
  )
}

/** Timeline mode: the dated notes over time, in a lane per topic of the Map. Plain SVG; no WebGL. */
export default function GraphTimeline({ data, settings, ...chart }: GraphTimelineProps) {
  const model = useTimelineModel({ data, settings })
  const [expanded, setExpanded] = useState(false)
  const trim = expanded ? null : model.trim
  const shown = useMemo(() => (trim ? trimmedTimeline(model, trim) : model), [model, trim])
  if (model.dots.length === 0) return <GraphEmptyState graph={chart.graph} locale={chart.locale} filtered={false} timeline />
  return <TimelineChart {...chart} model={shown} hiddenCount={trim?.hidden ?? 0} onShowEarlier={() => setExpanded(true)} />
}
