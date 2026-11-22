import { type KeyboardEvent, useRef } from 'react'
import type { GraphMode } from '../../../collections/collectionTypes'
import { type AppLocale, translate } from '../../../lib/i18n'
import { cn } from '@/lib/utils'

interface GraphModeSwitchProps {
  mode: GraphMode
  locale: AppLocale
  onChange: (mode: GraphMode) => void
}

const MODES: readonly { mode: GraphMode; labelKey: 'graph.mode.map' | 'graph.mode.links' | 'graph.mode.timeline'; testId: string }[] = [
  { mode: 'map', labelKey: 'graph.mode.map', testId: 'graph-mode-map' },
  { mode: 'links', labelKey: 'graph.mode.links', testId: 'graph-mode-links' },
  { mode: 'timeline', labelKey: 'graph.mode.timeline', testId: 'graph-mode-timeline' },
]

const STEP_BY_KEY: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * Header switch between the grouped map, the plain graph of every link and the timeline; saved with the view.
 * A radio group: only the selected option is in the tab order, and the arrow keys move the selection (and
 * focus) to the next or previous option, wrapping around.
 */
export function GraphModeSwitch({ mode, locale, onChange }: GraphModeSwitchProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, position: number) => {
    const step = STEP_BY_KEY[event.key]
    if (step === undefined) return
    event.preventDefault()
    const next = (position + step + MODES.length) % MODES.length
    const option = MODES[next]
    if (!option) return
    buttons.current[next]?.focus()
    onChange(option.mode)
  }
  return (
    <div
      role="radiogroup"
      aria-label={translate(locale, 'graph.mode.label')}
      className="inline-flex items-center rounded-md border border-border p-0.5"
      data-testid="graph-mode-switch"
    >
      {MODES.map((option, position) => {
        const selected = option.mode === mode
        return (
          <button
            key={option.mode}
            ref={(element) => {
              buttons.current[position] = element
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            data-testid={option.testId}
            className={cn(
              'h-5 whitespace-nowrap rounded-sm px-2 text-xs transition-colors',
              selected ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => !selected && onChange(option.mode)}
            onKeyDown={(event) => onKeyDown(event, position)}
          >
            {translate(locale, option.labelKey)}
          </button>
        )
      })}
    </div>
  )
}
