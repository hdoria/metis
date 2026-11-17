import { useState, type ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AiPanelMessageHistory } from './AiPanelChrome'

const aiMessageRender = vi.hoisted(() => vi.fn())

vi.mock('./AiMessage', () => ({
  AiMessage: (props: { id?: string; response: string }) => {
    aiMessageRender(props.id)
    return <div data-testid="ai-message">{props.response}</div>
  },
}))

const noop = () => {}
const initialMessages = [{
  userMessage: 'Explain the note',
  actions: [],
  response: 'First answer',
  id: 'msg-stable',
}]

type HistoryProps = ComponentProps<typeof AiPanelMessageHistory>

function renderHistory(overrides: Partial<HistoryProps> = {}) {
  let props: HistoryProps = {
    agentLabel: 'Claude Code',
    agentReadiness: 'ready',
    messages: initialMessages,
    isActive: false,
    onOpenNote: noop,
    onNavigateWikilink: noop,
    hasContext: true,
    ...overrides,
  }
  const result = render(<AiPanelMessageHistory {...props} />)
  const scroller = result.container.firstElementChild as HTMLDivElement
  let height = 1_000
  let top = 0
  Object.defineProperties(scroller, {
    clientHeight: { configurable: true, get: () => 300 },
    scrollHeight: { configurable: true, get: () => height },
    scrollTop: {
      configurable: true,
      get: () => top,
      set: (value: number) => { top = Math.max(0, Math.min(value, height - 300)) },
    },
  })
  return {
    ancestor: result.container,
    scroller,
    grow: () => { height += 400 },
    scrollTo: (position: number) => {
      scroller.scrollTop = position
      fireEvent.scroll(scroller)
    },
    update: (changes: Partial<HistoryProps>) => {
      props = { ...props, ...changes }
      result.rerender(<AiPanelMessageHistory {...props} />)
    },
  }
}

function HistoryRerenderHarness() {
  const [draft, setDraft] = useState('')
  const [messages] = useState([{
    userMessage: 'Explain the note',
    actions: [],
    response: 'Here is a long answer with [[Test Note]].',
    id: 'msg-stable',
  }])

  return (
    <>
      <button type="button" onClick={() => setDraft('typing')}>type</button>
      <span data-testid="draft">{draft}</span>
      <AiPanelMessageHistory
        agentLabel="Claude Code"
        agentReadiness="ready"
        messages={messages}
        isActive={false}
        onOpenNote={noop}
        onNavigateWikilink={noop}
        hasContext
      />
    </>
  )
}

describe('AiPanelChrome performance', () => {
  beforeEach(() => {
    aiMessageRender.mockClear()
    vi.mocked(Element.prototype.scrollIntoView).mockClear()
  })

  it('keeps stable message history from re-rendering while composer state changes', () => {
    render(<HistoryRerenderHarness />)
    expect(screen.getByTestId('ai-message')).toHaveTextContent('Here is a long answer')
    expect(aiMessageRender).toHaveBeenCalledTimes(1)
    aiMessageRender.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'type' }))

    expect(screen.getByTestId('draft')).toHaveTextContent('typing')
    expect(aiMessageRender).not.toHaveBeenCalled()
  })
})

describe('AiPanelMessageHistory scrolling', () => {
  beforeEach(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockClear()
  })

  it('opens an existing transcript at the end without scrolling ancestors', () => {
    const scrollHeight = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1_000)
    const clientHeight = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300)
    try {
      const { container } = render(<AiPanelMessageHistory
        agentLabel="Claude Code"
        agentReadiness="ready"
        messages={initialMessages}
        isActive={false}
        hasContext
      />)

      // jsdom does not clamp scrollTop; the browser clamps this to the bottom.
      expect(container.firstElementChild?.scrollTop).toBe(1_000)
      expect(container.scrollTop).toBe(0)
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    } finally {
      scrollHeight.mockRestore()
      clientHeight.mockRestore()
    }
  })

  it.each([700, 677, 676])('follows appended messages from scrollTop %i before content grows', (position) => {
    const history = renderHistory()
    history.ancestor.scrollTop = 50
    history.scrollTo(position)
    history.grow()

    history.update({ messages: [...initialMessages, { ...initialMessages[0], id: 'msg-next' }] })

    expect(history.scroller.scrollTop).toBe(1_100)
    expect(history.ancestor.scrollTop).toBe(50)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('keeps following repeated streaming growth without requiring a user scroll', () => {
    const history = renderHistory()
    history.scrollTo(676)
    history.grow()
    history.update({ messages: [{ ...initialMessages[0], response: 'Streaming answer' }] })
    expect(history.scroller.scrollTop).toBe(1_100)

    history.grow()
    history.update({ messages: [{ ...initialMessages[0], response: 'Streaming answer continues' }] })

    expect(history.scroller.scrollTop).toBe(1_500)
  })

  it.each([675, 10])('preserves the reader at scrollTop %i while a response grows', (position) => {
    const history = renderHistory()
    history.scrollTo(position)
    history.grow()

    history.update({ messages: [{ ...initialMessages[0], response: 'Updated answer' }] })

    expect(history.scroller.scrollTop).toBe(position)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('resumes following when the reader returns to the inclusive threshold', () => {
    const history = renderHistory()
    history.scrollTo(700)
    history.grow()
    history.update({ messages: [{ ...initialMessages[0], response: 'Second answer' }] })
    expect(history.scroller.scrollTop).toBe(1_100)

    history.scrollTo(10)
    history.grow()
    history.update({ messages: [{ ...initialMessages[0], response: 'Third answer' }] })
    expect(history.scroller.scrollTop).toBe(10)

    history.scrollTo(1_476)
    history.grow()
    history.update({ messages: [{ ...initialMessages[0], response: 'Fourth answer' }] })

    expect(history.scroller.scrollTop).toBe(1_900)
  })

  it('does not force scrolling on activity-only changes even when following', () => {
    const history = renderHistory()
    history.scrollTo(676)
    history.grow()

    history.update({ isActive: true })
    history.update({ isActive: false })

    expect(history.scroller.scrollTop).toBe(676)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('does not force scrolling for unstable callbacks and reports to the latest callback', () => {
    const previousCallback = vi.fn()
    const latestCallback = vi.fn()
    const history = renderHistory({ onScrollStateChange: previousCallback })
    history.scrollTo(676)
    previousCallback.mockClear()
    history.grow()

    history.update({
      onScrollStateChange: latestCallback,
      onOpenNote: () => {},
      onNavigateWikilink: () => {},
    })

    expect(history.scroller.scrollTop).toBe(676)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    expect(latestCallback).toHaveBeenLastCalledWith(true)
    expect(previousCallback).not.toHaveBeenCalled()
    history.scrollTo(10)
    expect(latestCallback).toHaveBeenLastCalledWith(true)
    expect(previousCallback).not.toHaveBeenCalled()
  })

  it.each([
    { position: 0, scrolled: false, afterGrowth: 0 },
    { position: 10, scrolled: true, afterGrowth: 10 },
    { position: 676, scrolled: true, afterGrowth: 1_100 },
  ])('notifies an attached subscriber at $position without changing follow state', ({ position, scrolled, afterGrowth }) => {
    const history = renderHistory()
    history.scrollTo(position)
    history.grow()
    const onScrollStateChange = vi.fn()

    history.update({ onScrollStateChange })

    expect(onScrollStateChange).toHaveBeenLastCalledWith(scrolled)
    expect(history.scroller.scrollTop).toBe(position)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()

    history.update({ messages: [{ ...initialMessages[0], response: 'Updated answer' }] })
    expect(history.scroller.scrollTop).toBe(afterGrowth)
  })

  it('reports scrollTop greater than one, independently of proximity to the bottom', () => {
    const onScrollStateChange = vi.fn()
    const history = renderHistory({ onScrollStateChange })

    history.scrollTo(0)
    expect(onScrollStateChange).toHaveBeenLastCalledWith(false)
    history.scrollTo(1)
    expect(onScrollStateChange).toHaveBeenLastCalledWith(false)
    history.scrollTo(2)
    expect(onScrollStateChange).toHaveBeenLastCalledWith(true)
    history.scrollTo(700)
    expect(onScrollStateChange).toHaveBeenLastCalledWith(true)
  })
})
