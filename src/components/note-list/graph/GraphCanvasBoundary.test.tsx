import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GraphCanvasBoundary } from './GraphCanvasBoundary'

function NoWebGl(): never {
  throw new Error('Sigma: WebGL 2 is not supported by your browser.')
}

describe('GraphCanvasBoundary', () => {
  it('replaces a canvas that cannot start with a notice instead of breaking the app', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const onUseList = vi.fn()
    render(
      <GraphCanvasBoundary locale="en" onUseList={onUseList}>
        <NoWebGl />
      </GraphCanvasBoundary>,
    )
    expect(screen.getByTestId('graph-unsupported')).toHaveTextContent("The graph can't be drawn here")
    fireEvent.click(screen.getByTestId('graph-unsupported-use-list'))
    expect(onUseList).toHaveBeenCalledOnce()
  })
})
