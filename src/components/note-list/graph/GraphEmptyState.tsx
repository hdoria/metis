import { Graph } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import type { GraphLayoutBindings } from '../../../collections/layoutRegistry'
import { DEFAULT_GRAPH_FILTERS } from '../../../collections/graphSettings'
import { type AppLocale, translate } from '../../../lib/i18n'

interface GraphEmptyStateProps {
  graph: GraphLayoutBindings
  locale: AppLocale
  /** True when the list has links but the filters hide every note. */
  filtered: boolean
  /** Timeline mode: the list has no dated notes to place (or the filters hide them). */
  timeline?: boolean
}

type EmptyKeys = readonly ['graph.empty.title' | 'graph.empty.filteredTitle' | 'graph.timeline.emptyTitle', 'graph.empty.body' | 'graph.empty.filteredBody' | 'graph.timeline.emptyBody']

function emptyKeys({ filtered, timeline }: { filtered: boolean; timeline: boolean }): EmptyKeys {
  if (timeline) return ['graph.timeline.emptyTitle', 'graph.timeline.emptyBody']
  return filtered ? ['graph.empty.filteredTitle', 'graph.empty.filteredBody'] : ['graph.empty.title', 'graph.empty.body']
}

/** Never a blank canvas: explains why there is nothing to draw and offers the ways forward. */
export function GraphEmptyState({ graph, locale, filtered, timeline = false }: GraphEmptyStateProps) {
  const [titleKey, bodyKey] = emptyKeys({ filtered, timeline })
  return (
    <div className="graph-empty flex min-h-0 flex-1 items-center justify-center p-8" data-testid={timeline ? 'graph-timeline-empty' : filtered ? 'graph-empty-filtered' : 'graph-empty'}>
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Graph size={20} />
        </span>
        <h3 className="m-0 text-[15px] font-semibold text-foreground">
          {translate(locale, titleKey)}
        </h3>
        <p className="m-0 text-[13px] text-muted-foreground">
          {translate(locale, bodyKey)}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {filtered && (
            <Button type="button" variant="outline" size="sm" onClick={() => graph.onSettingsChange(DEFAULT_GRAPH_FILTERS)} data-testid="graph-empty-reset">
              {translate(locale, 'graph.empty.resetFilters')}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={graph.onUseList} data-testid="graph-empty-use-list">
            {translate(locale, 'layout.useList')}
          </Button>
        </div>
      </div>
    </div>
  )
}
