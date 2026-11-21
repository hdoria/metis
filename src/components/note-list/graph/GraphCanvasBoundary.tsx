import { Graph } from '@phosphor-icons/react'
import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { type AppLocale, translate } from '../../../lib/i18n'

interface GraphCanvasBoundaryProps {
  locale: AppLocale
  onUseList: () => void
  children: ReactNode
}

interface GraphCanvasBoundaryState {
  failed: boolean
}

/**
 * The canvas needs WebGL 2. Where it can't start (no GPU, an old webview), the graph says so and offers
 * the list instead of taking the whole window down with it.
 */
export class GraphCanvasBoundary extends Component<GraphCanvasBoundaryProps, GraphCanvasBoundaryState> {
  state: GraphCanvasBoundaryState = { failed: false }

  static getDerivedStateFromError(): GraphCanvasBoundaryState {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    const { locale, onUseList } = this.props
    return (
      <div className="graph-empty flex min-h-0 flex-1 items-center justify-center p-8" data-testid="graph-unsupported">
        <div className="flex max-w-md flex-col items-center gap-3 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Graph size={20} />
          </span>
          <h3 className="m-0 text-[15px] font-semibold text-foreground">{translate(locale, 'graph.unsupported.title')}</h3>
          <p className="m-0 text-[13px] text-muted-foreground">{translate(locale, 'graph.unsupported.body')}</p>
          <Button type="button" variant="ghost" size="sm" onClick={onUseList} data-testid="graph-unsupported-use-list">
            {translate(locale, 'layout.useList')}
          </Button>
        </div>
      </div>
    )
  }
}
