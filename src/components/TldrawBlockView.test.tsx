import { prepareNotePdfExport } from '../utils/notePdfPreparation'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TldrawBlockView } from './TldrawBlockView'

const moduleLoaded = vi.hoisted(() => vi.fn())
const renderWhiteboard = vi.hoisted(() => vi.fn<(props: ComponentProps<typeof import('./TldrawWhiteboard').TldrawWhiteboard>) => null>(() => null))
vi.mock('./TldrawWhiteboard', () => { moduleLoaded(); return { TldrawWhiteboard: renderWhiteboard } })

class Observer {
  static instances: Observer[] = []
  observe = vi.fn()
  disconnect = vi.fn()
  constructor(public callback: IntersectionObserverCallback, public options: IntersectionObserverInit) {
    Observer.instances.push(this)
  }
  intersect(isIntersecting = true) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }
}
const saved = { boardId: 'board-1', height: '420', width: '640', snapshot: '{"records":{"shape:1":{"type":"draw"}}}' }
function renderBlock() {
  const updateBlock = vi.fn()
  return { ...render(<TldrawBlockView block={{ id: 'board-block', props: saved }} editor={{ getBlock: vi.fn(() => ({ id: 'board-block', props: saved })), updateBlock }} />), updateBlock }
}
beforeEach(() => { vi.stubGlobal('IntersectionObserver', Observer) })
afterEach(() => {
  cleanup()
  Observer.instances = []
  vi.unstubAllGlobals()
  renderWhiteboard.mockClear()
})

describe('whiteboard rendering', () => {
  it('reserves the saved dimensions without loading or mutating an offscreen drawing', () => {
    const { container, updateBlock } = renderBlock()
    const placeholder = container.querySelector<HTMLElement>('.tldraw-whiteboard--loading')!
    expect(placeholder.style.getPropertyValue('--tldraw-whiteboard-height')).toBe('420px')
    expect(placeholder.style.getPropertyValue('--tldraw-whiteboard-width')).toBe('640px')
    expect(renderWhiteboard).not.toHaveBeenCalled()
    expect(moduleLoaded).not.toHaveBeenCalled()
    expect(updateBlock).not.toHaveBeenCalled()
    expect(Observer.instances[0]?.options.rootMargin).toBe('600px 0px')
  })
  it('activates at proximity, preserves the snapshot, and stays mounted after leaving', async () => {
    const { updateBlock, unmount } = renderBlock()
    const observer = Observer.instances[0]!
    act(() => observer.intersect())
    await waitFor(() => expect(renderWhiteboard).toHaveBeenCalled())
    expect(renderWhiteboard.mock.lastCall?.[0]).toMatchObject(saved)
    const renders = renderWhiteboard.mock.calls.length
    act(() => observer.intersect(false))
    expect(renderWhiteboard.mock.calls.length).toBe(renders)
    expect(updateBlock).not.toHaveBeenCalled()
    expect(observer.disconnect).toHaveBeenCalled()
    unmount()
    expect(observer.disconnect).toHaveBeenCalled()
  })
  it('disconnects an observer when an idle board unmounts', () => {
    const { unmount } = renderBlock()
    unmount()
    expect(Observer.instances[0]?.disconnect).toHaveBeenCalled()
    expect(renderWhiteboard).not.toHaveBeenCalled()
  })
  it('prepares a never-visible board and waits for the actual ready signal, reusing it later', async () => {
    const { container, updateBlock } = renderBlock()
    let finished = false
    const exporting = prepareNotePdfExport(container).then(() => { finished = true })
    await waitFor(() => expect(renderWhiteboard).toHaveBeenCalled())
    expect(finished).toBe(false)
    act(() => renderWhiteboard.mock.lastCall?.[0].onReady?.())
    await exporting
    expect(finished).toBe(true)
    await prepareNotePdfExport(container)
    expect(updateBlock).not.toHaveBeenCalled()
  })
  it('rejects preparation when the loaded editor reports a runtime failure', async () => {
    const { container } = renderBlock()
    const exporting = prepareNotePdfExport(container)
    const rejected = expect(exporting).rejects.toThrow('renderer failed')
    await waitFor(() => expect(renderWhiteboard).toHaveBeenCalled())
    act(() => renderWhiteboard.mock.lastCall?.[0].onReadyError?.(new Error('renderer failed')))
    await rejected
    await expect(prepareNotePdfExport(container)).rejects.toThrow('renderer failed')
  })

  it('rejects pending export preparation if the board unmounts before readiness', async () => {
    const { container, unmount } = renderBlock()
    const exporting = prepareNotePdfExport(container)
    const rejection = expect(exporting).rejects.toThrow('unmounted')
    unmount()
    await rejection
  })

  it('waits again when the block switches to another saved board', async () => {
    const { container, rerender } = renderBlock()
    act(() => Observer.instances[0]!.intersect())
    await waitFor(() => expect(renderWhiteboard).toHaveBeenCalled())
    act(() => renderWhiteboard.mock.lastCall?.[0].onReady?.())
    rerender(<TldrawBlockView block={{ id: 'board-block', props: { ...saved, boardId: 'board-2' } }} editor={{ getBlock: vi.fn(), updateBlock: vi.fn() }} />)
    let finished = false
    const exporting = prepareNotePdfExport(container).then(() => { finished = true })
    await waitFor(() => expect(renderWhiteboard.mock.lastCall?.[0].boardId).toBe('board-2'))
    expect(finished).toBe(false)
    act(() => renderWhiteboard.mock.lastCall?.[0].onReady?.())
    await exporting
  })

  it('loads normally without IntersectionObserver', async () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    renderBlock()
    await waitFor(() => expect(renderWhiteboard).toHaveBeenCalled())
  })
})

it('rejects export preparation when the deferred whiteboard module fails to load', async () => {
  vi.resetModules()
  vi.doMock('./TldrawWhiteboard', () => { throw new Error('module download failed') })
  const { TldrawBlockView: DeferredBlock } = await import('./TldrawBlockView')
  const { prepareNotePdfExport: prepare } = await import('../utils/notePdfPreparation')
  const { container } = render(<DeferredBlock block={{ id: 'failed-board', props: saved }} editor={{ getBlock: vi.fn(), updateBlock: vi.fn() }} />)
  await expect(prepare(container)).rejects.toThrow('could not load')
  await expect(prepare(container)).rejects.toThrow('could not load')
})
