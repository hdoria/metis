import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { kanbanCardKey, type KanbanCard, type KanbanColumn } from '../../collections/kanbanGrouping'
import type { CardSnapshot } from '../../collections/kanbanTypes'
import { makeEntry } from '../../test-utils/noteListTestUtils'
import type { ViewFile } from '../../types'
import { KanbanToolbar } from './KanbanToolbar'
import { NoteListKanban, type NoteListKanbanProps } from './NoteListKanban'

const view: ViewFile = {
  rootPath: '/disposable/vault',
  filename: 'work.yml',
  revision: 'view-1',
  definition: { name: 'Work', icon: null, color: null, filters: { all: [] }, sort: null },
}

function card(title: string, source: CardSnapshot['source'], eligible = true): KanbanCard {
  const path = title + '.md'
  const vaultPath = '/disposable/owner/'
  return {
    id: kanbanCardKey(vaultPath, path),
    entry: makeEntry({ path, title, filename: path }),
    snapshot: {
      path, vaultPath, revision: 'note-1', source, sourceKey: 'Status',
      eligible, reason: eligible ? null : 'read_only', candidateTextKeys: ['Status'],
      displayModeOverride: null,
    },
  }
}

const first = card('First note', { kind: 'text', value: 'Open' })
const second = card('Read-only note', { kind: 'text', value: 'Open' }, false)
const incompatible = card('Other note', { kind: 'incompatible' }, false)
const columns: KanbanColumn[] = [
  { key: { kind: 'text', value: 'Open' }, cards: [first, second] },
  { key: { kind: 'text', value: 'Closed' }, cards: [] },
  { key: { kind: 'empty' }, cards: [] },
  { key: { kind: 'incompatible' }, cards: [incompatible] },
]

function boardProps(overrides: Partial<NoteListKanbanProps> = {}) {
  return {
    view, columns, property: 'status', canReorder: true, onOpenNote: vi.fn(),
    moveCard: vi.fn<NoteListKanbanProps['moveCard']>().mockResolvedValue('written'),
    onReorder: vi.fn<NoteListKanbanProps['onReorder']>().mockResolvedValue(undefined),
    ...overrides,
  }
}

async function keyboardAction(trigger: HTMLElement, name: string) {
  trigger.focus()
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const item = await screen.findByRole('menuitem', { name })
  item.focus()
  fireEvent.keyDown(item, { key: 'Enter' })
}

async function selectOption(trigger: HTMLElement, name: string) {
  trigger.focus()
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const item = await screen.findByRole('option', { name })
  item.focus()
  await act(async () => { fireEvent.keyDown(item, { key: 'Enter' }) })
}

function boardFeedback() {
  return within(screen.getByRole('region', { name: 'Kanban' })).getByRole('status')
}

function geometry() {
  const names = ['Open', 'Closed', 'No value', 'Incompatible']
  for (const [index, name] of names.entries()) {
    vi.spyOn(screen.getByRole('region', { name, exact: true }), 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(220 * index, 0, 200, 150))
  }
  vi.spyOn(screen.getByRole('button', { name: 'First note' }).closest('li')!, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(20, 25, 160, 36))
}

function startDrag() {
  const handle = screen.getByRole('button', { name: 'Drag First note' })
  fireEvent.pointerDown(handle, { isPrimary: true, button: 0, clientX: 150, clientY: 40 })
  fireEvent.pointerMove(document, { clientX: 170, clientY: 40 })
}

function dropAt(clientX: number) {
  fireEvent.pointerMove(document, { clientX, clientY: 40 })
  fireEvent.pointerUp(document, { clientX, clientY: 40 })
}

it('sends explicit presentation and property choices through the observed callbacks', async () => {
  const onModeChange = vi.fn().mockResolvedValue(undefined)
  const onPropertyChange = vi.fn().mockResolvedValue(undefined)
  const props = { view, property: 'status', availableKeys: ['status', 'Stage'], onModeChange, onPropertyChange }
  const { rerender } = render(<KanbanToolbar {...props} mode="list" />)
  expect(onModeChange).not.toHaveBeenCalled()
  expect(screen.queryByRole('combobox', { name: 'Group by' })).toBeNull()
  await selectOption(screen.getByRole('combobox', { name: 'Presentation' }), 'Kanban')
  expect(onModeChange).toHaveBeenCalledWith('kanban')
  expect(screen.getByRole('combobox', { name: 'Presentation' })).toHaveTextContent('List')

  rerender(<KanbanToolbar {...props} mode="kanban" />)
  await selectOption(screen.getByRole('combobox', { name: 'Group by' }), 'Stage')
  expect(onPropertyChange).toHaveBeenCalledExactlyOnceWith('Stage')
  await selectOption(screen.getByRole('combobox', { name: 'Presentation' }), 'List')
  expect(onModeChange.mock.calls).toEqual([['kanban'], ['list']])
})

it('opens a note through its independent title control', () => {
  const props = boardProps({ selectedNote: first.entry })
  render(<NoteListKanban {...props} />)
  const open = screen.getByRole('button', { name: 'First note' })
  expect(open).toHaveAttribute('aria-current', 'true')
  fireEvent.click(open)
  expect(props.onOpenNote).toHaveBeenCalledExactlyOnceWith(first.entry)
  expect(props.moveCard).not.toHaveBeenCalled()
})

it('confirms a pointer drop using the observed card without invoking open', async () => {
  const props = boardProps()
  render(<NoteListKanban {...props} />)
  geometry()
  startDrag()
  dropAt(260)

  await waitFor(() => expect(props.moveCard).toHaveBeenCalledExactlyOnceWith(first.snapshot, 'status', 'Closed'))
  expect(props.onOpenNote).not.toHaveBeenCalled()
  expect(await screen.findByText('Moved First note to Closed.')).toBeInTheDocument()
})

it.each([
  ['Escape', undefined],
  ['same column', 175],
  ['outside the board', 950],
  ['incompatible column', 720],
] as const)('does not submit a pointer drag cancelled by %s', (_reason, dropX) => {
  const props = boardProps()
  render(<NoteListKanban {...props} />)
  geometry()
  startDrag()
  if (dropX === undefined) {
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })
    expect(screen.queryByText(/Picked up|Dropped|Dragging was cancelled/i)).toBeNull()
    dropAt(260)
  } else {
    dropAt(dropX)
  }
  expect(props.onOpenNote).not.toHaveBeenCalled()
  expect(props.moveCard).not.toHaveBeenCalled()
  expect(boardFeedback()).toBeEmptyDOMElement()
})

it.each([
  ['root', { view: { ...view, rootPath: '/disposable/other' } }],
  ['filename', { view: { ...view, filename: 'other.yml' } }],
  ['revision', { view: { ...view, revision: 'view-2' } }],
  ['property', { property: 'Stage' }],
] as const)('discards a gesture if the View %s changes', (_reason, change) => {
  const props = boardProps()
  const { rerender } = render(<NoteListKanban {...props} />)
  geometry()
  startDrag()
  fireEvent.pointerMove(document, { clientX: 260, clientY: 40 })
  rerender(<NoteListKanban {...props} {...change} />)
  dropAt(260)
  expect(props.moveCard).not.toHaveBeenCalled()
  expect(boardFeedback()).toBeEmptyDOMElement()
})

it('invalidates pointer intent even while the activation distance is still pending', () => {
  const props = boardProps()
  const { rerender } = render(<NoteListKanban {...props} />)
  geometry()
  const handle = screen.getByRole('button', { name: 'Drag First note' })
  fireEvent.pointerDown(handle, { isPrimary: true, button: 0, clientX: 150, clientY: 40 })
  rerender(<NoteListKanban {...props} view={{ ...view, revision: 'view-2' }} />)
  fireEvent.pointerMove(document, { clientX: 175, clientY: 40 })
  dropAt(260)
  expect(props.moveCard).not.toHaveBeenCalled()
})

it('uses keyboard menu moves and announces only a confirmed write in the active locale', async () => {
  const result = Promise.withResolvers<'written'>()
  const props = boardProps({ locale: 'pt-BR' })
  vi.mocked(props.moveCard).mockReturnValue(result.promise)
  render(<NoteListKanban {...props} />)
  expect(screen.getByRole('button', { name: 'Arrastar First note' }))
    .toHaveAccessibleDescription('Use o menu Mover para coluna para mover uma nota com o teclado.')
  expect(screen.getByRole('button', { name: 'Arrastar First note' })).not.toHaveAttribute('aria-roledescription')
  await keyboardAction(screen.getByRole('button', { name: 'Mover First note' }), 'Closed')
  expect(props.moveCard).toHaveBeenCalledExactlyOnceWith(first.snapshot, 'status', 'Closed')
  expect(boardFeedback()).toBeEmptyDOMElement()
  expect(screen.getByRole('region', { name: 'Kanban' })).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('button', { name: 'Mover First note' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'First note' })).toBeEnabled()
  await act(async () => result.resolve('written'))
  expect(boardFeedback()).toHaveTextContent('First note movida para Closed.')
})

it('keeps literal column values distinct from sentinel labels and only exposes valid moves', async () => {
  const props = boardProps({
    columns: [...columns.slice(0, 2), { key: { kind: 'text', value: 'No value' }, cards: [] },
      { key: { kind: 'text', value: 'Incompatible' }, cards: [] }, ...columns.slice(2)],
  })
  render(<NoteListKanban {...props} />)
  for (const title of ['Read-only note', 'Other note']) {
    expect(screen.getByRole('button', { name: title })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Move ' + title })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Drag ' + title })).toBeNull()
  }
  const trigger = screen.getByRole('button', { name: 'Move First note' })
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const menu = await screen.findByRole('menu')
  expect(within(menu).queryByRole('menuitem', { name: 'Open', exact: true })).toBeNull()
  expect(within(menu).queryByRole('menuitem', { name: 'Incompatible', exact: true })).toBeNull()
  expect(within(menu).getByRole('menuitem', { name: 'Value: Incompatible' })).toBeEnabled()
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Value: No value' }))
  expect(props.moveCard).toHaveBeenCalledExactlyOnceWith(first.snapshot, 'status', 'No value')
})

it.each([
  ['en', 'No value', 'Value: ', 'Move First note'],
  ['pt-BR', 'Sem valor', 'Valor: ', 'Mover First note'],
] as const)('distinguishes sibling qualification chains in %s, including in move feedback', async (locale, empty, prefix, move) => {
  const labels = [empty, prefix + empty, prefix + prefix + empty]
  const literals: KanbanColumn[] = labels.map(value => ({ key: { kind: 'text', value }, cards: [] }))
  const props = boardProps({ locale, columns: [...columns, ...literals.reverse()] })
  render(<NoteListKanban {...props} />)
  for (const label of [empty, ...labels.map(value => prefix + value)]) {
    expect(screen.getByRole('heading', { name: label, exact: true })).toBeVisible()
  }
  const destination = labels[1]
  await keyboardAction(screen.getByRole('button', { name: move }), prefix + destination)
  expect(props.moveCard).toHaveBeenCalledExactlyOnceWith(first.snapshot, 'status', destination)
  await waitFor(() => expect(boardFeedback()).toHaveTextContent(prefix + destination))
})

it('orders editable columns including the empty value and omits incompatible', async () => {
  const props = boardProps()
  render(<NoteListKanban {...props} />)
  expect(screen.queryByRole('button', { name: 'Column actions for Incompatible' })).toBeNull()
  await keyboardAction(screen.getByRole('button', { name: 'Column actions for No value' }), 'Move left')
  expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(['Open', null, 'Closed'])
  expect(await screen.findByText('Moved column No value.')).toBeInTheDocument()
})

it('leaves notes reachable if incomplete inspection makes reorder unavailable', () => {
  const props = boardProps({ canReorder: false })
  render(<NoteListKanban {...props} />)
  expect(screen.queryByRole('button', { name: 'Column actions for Open' })).toBeNull()
  expect(screen.getByRole('button', { name: 'First note' })).toBeEnabled()
})

it('keeps focus at the initiating menu on failure and keeps unchanged moves silent', async () => {
  const props = boardProps()
  vi.mocked(props.moveCard).mockRejectedValueOnce(new Error('private path')).mockResolvedValueOnce('unchanged')
  render(<NoteListKanban {...props} />)
  const trigger = screen.getByRole('button', { name: 'Move First note' })
  await keyboardAction(trigger, 'Closed')
  await waitFor(() => expect(boardFeedback()).toHaveTextContent('Could not move First note.'))
  expect(screen.queryByText(/private path/)).toBeNull()
  await waitFor(() => expect(trigger).toHaveFocus())
  await keyboardAction(trigger, 'No value')
  await waitFor(() => expect(boardFeedback()).toBeEmptyDOMElement())
})

it.each([true, false])('repairs focus after a confirmed move is filtered out (survivor: %s)', async survives => {
  const props = boardProps()
  const { rerender } = render(<NoteListKanban {...props} />)
  const trigger = screen.getByRole('button', { name: 'Move First note' })
  await keyboardAction(trigger, 'Closed')
  await waitFor(() => expect(trigger).toHaveFocus())
  await waitFor(() => expect(boardFeedback()).toHaveTextContent('Moved First note'))
  rerender(<NoteListKanban {...props} columns={columns.map((column, index) => ({
    ...column, cards: index === 0 && survives ? [second] : [],
  }))} />)
  const target = survives
    ? screen.getByRole('button', { name: 'Read-only note' })
    : screen.getByRole('heading', { name: 'Kanban' })
  expect(target).toHaveFocus()
})

it('does not take focus back after the user has moved elsewhere during a pending write', async () => {
  const result = Promise.withResolvers<'written'>()
  const props = boardProps()
  vi.mocked(props.moveCard).mockReturnValue(result.promise)
  const { rerender } = render(<><button>Search notes</button><NoteListKanban {...props} /></>)
  await keyboardAction(screen.getByRole('button', { name: 'Move First note' }), 'Closed')
  const search = screen.getByRole('button', { name: 'Search notes' })
  search.focus()
  rerender(<><button>Search notes</button><NoteListKanban {...props} columns={columns.slice(1)} /></>)
  await act(async () => result.resolve('written'))
  expect(search).toHaveFocus()
})

it.each([
  ['move', { view: { ...view, rootPath: '/disposable/other' } }],
  ['reorder', { view: { ...view, rootPath: '/disposable/other' } }],
  ['move', { property: 'Stage' }],
  ['reorder', { property: 'Stage' }],
] as const)('ignores late %s feedback in a different context (%j)', async (kind, change) => {
  const result = Promise.withResolvers<'written'>()
  const props = boardProps()
  vi.mocked(props.moveCard).mockReturnValue(result.promise)
  vi.mocked(props.onReorder).mockReturnValue(result.promise.then(() => undefined))
  const { rerender } = render(<NoteListKanban {...props} />)
  if (kind === 'move') {
    await keyboardAction(screen.getByRole('button', { name: 'Move First note' }), 'Closed')
  } else {
    await keyboardAction(screen.getByRole('button', { name: 'Column actions for No value' }), 'Move left')
  }
  expect(screen.getByRole('region', { name: 'Kanban' })).toHaveAttribute('aria-busy', 'true')
  rerender(<NoteListKanban {...props} {...change} columns={columns.slice(1)} />)
  const target = screen.getByRole('button', { name: 'Other note' })
  target.focus()
  await act(async () => result.resolve('written'))
  expect(target).toHaveFocus()
  expect(screen.getByRole('region', { name: 'Kanban' })).not.toHaveAttribute('aria-busy', 'true')
  expect(boardFeedback()).toBeEmptyDOMElement()
})

it('announces a reorder if its own acknowledgement advances the same View revision', async () => {
  const result = Promise.withResolvers<void>()
  const props = boardProps()
  vi.mocked(props.onReorder).mockReturnValue(result.promise)
  const { rerender } = render(<NoteListKanban {...props} />)
  await keyboardAction(screen.getByRole('button', { name: 'Column actions for No value' }), 'Move left')
  rerender(<NoteListKanban {...props} view={{ ...view, revision: 'view-2' }}
    columns={[columns[0], columns[2], columns[1], columns[3]]} />)
  await act(async () => result.resolve())
  expect(boardFeedback()).toHaveTextContent('Moved column No value.')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Column actions for No value' })).toHaveFocus())
})

it('holds toolbar choices while busy and lets a failed choice be retried', async () => {
  const result = Promise.withResolvers<void>()
  const onModeChange = vi.fn().mockReturnValueOnce(result.promise).mockResolvedValue(undefined)
  const props = { view, mode: 'list' as const, property: 'status', availableKeys: ['status'],
    onModeChange, onPropertyChange: vi.fn() }
  const { rerender } = render(<KanbanToolbar {...props} disabled />)
  const choice = screen.getByRole('combobox', { name: 'Presentation' })
  expect(choice).toHaveAttribute('aria-disabled', 'true')
  fireEvent.keyDown(choice, { key: 'ArrowDown' })
  fireEvent.click(choice)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(onModeChange).not.toHaveBeenCalled()
  rerender(<KanbanToolbar {...props} />)
  await selectOption(choice, 'Kanban')
  expect(choice).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  await act(async () => result.reject(new Error('private path')))
  expect(screen.getByRole('status')).toHaveTextContent('Could not update the presentation.')
  expect(screen.queryByText(/private path/)).toBeNull()
  await selectOption(choice, 'Kanban')
  expect(onModeChange).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('status')).toHaveTextContent('Presentation updated.')
})

it('keeps the scroll area keyboard reachable when empty lanes have no action', () => {
  const props = boardProps({ canReorder: false, columns: columns.slice(1, 3) })
  render(<NoteListKanban {...props} />)
  const scrollArea = screen.getByRole('group', { name: 'Kanban' })
  expect(scrollArea).toHaveAttribute('tabindex', '0')
})

it('keeps its focus target through reinspection after a filtered move', async () => {
  const props = boardProps()
  const { rerender } = render(<NoteListKanban {...props} />)
  const trigger = screen.getByRole('button', { name: 'Move First note' })
  await keyboardAction(trigger, 'Closed')
  await waitFor(() => expect(trigger).toHaveFocus())
  await waitFor(() => expect(boardFeedback()).toHaveTextContent('Moved First note'))

  const pending = columns.map(column => ({
    ...column, cards: column.key.kind === 'incompatible' ? [{ ...second, snapshot: null }] : [],
  }))
  rerender(<NoteListKanban {...props} columns={pending} canReorder={false} />)
  const current = columns.map(column => ({
    ...column, cards: column.key.kind === 'text' && column.key.value === 'Open' ? [second] : [],
  }))
  rerender(<NoteListKanban {...props} columns={current} />)
  expect(screen.getByRole('heading', { name: 'Kanban' })).toHaveFocus()
})

it('preserves focus when a confirmed rightward reorder moves the focused column node', async () => {
  const result = Promise.withResolvers<void>()
  const props = boardProps()
  vi.mocked(props.onReorder).mockReturnValue(result.promise)
  const { rerender } = render(<NoteListKanban {...props} />)
  const trigger = screen.getByRole('button', { name: 'Column actions for Open' })
  await keyboardAction(trigger, 'Move right')
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(['Closed', 'Open', null])
  rerender(<NoteListKanban {...props} view={{ ...view, revision: 'view-2' }}
    columns={[columns[1], columns[0], columns[2], columns[3]]} />)
  // Chromium blurs a focused element when its ancestor is moved via DOM insertion; JSDOM retains it.
  trigger.blur()
  await act(async () => result.resolve())
  expect(trigger).toHaveFocus()
})

it.each(['move', 'reorder'] as const)('leaves Tab and Shift+Tab available during a pending %s', async kind => {
  const result = Promise.withResolvers<'written'>()
  const props = boardProps()
  vi.mocked(props.moveCard).mockReturnValue(result.promise)
  vi.mocked(props.onReorder).mockReturnValue(result.promise.then(() => undefined))
  render(<NoteListKanban {...props} />)
  const trigger = screen.getByRole('button', {
    name: kind === 'move' ? 'Move First note' : 'Column actions for No value',
  })
  await keyboardAction(trigger, kind === 'move' ? 'Closed' : 'Move left')
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(trigger).toHaveAttribute('aria-disabled', 'true')

  // JSDOM reports default prevention; actual browser Tab traversal is checked separately.
  expect(fireEvent.keyDown(trigger, { key: 'Tab', code: 'Tab' })).toBe(true)
  expect(fireEvent.keyDown(trigger, { key: 'Tab', code: 'Tab', shiftKey: true })).toBe(true)
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  expect(screen.queryByRole('menu')).toBeNull()
  await act(async () => result.resolve('written'))
})

it.each(['relocated', 'removed', 'user moved focus'] as const)(
  'keeps logical focus when a rejected move reloads the card (%s)',
  async outcome => {
    const result = Promise.withResolvers<'written'>()
    const props = boardProps()
    vi.mocked(props.moveCard).mockReturnValue(result.promise)
    const renderBoard = (overrides: Partial<NoteListKanbanProps> = {}) => (
      <><button>Search notes</button><NoteListKanban {...props} {...overrides} /></>
    )
    const { rerender } = render(renderBoard())
    const trigger = screen.getByRole('button', { name: 'Move First note' })
    await keyboardAction(trigger, 'Closed')
    await waitFor(() => expect(trigger).toHaveFocus())
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    const search = screen.getByRole('button', { name: 'Search notes' })
    if (outcome === 'user moved focus') search.focus()

    const relocated = outcome === 'relocated'
    rerender(renderBoard({ columns: columns.map((column, index) => ({
      ...column,
      cards: index === 1 && relocated ? [first] : [],
    })) }))
    expect(trigger).not.toBeInTheDocument()
    await act(async () => result.reject(new Error('private reload path')))
    expect(boardFeedback()).toHaveTextContent('Could not move First note.')
    const target = relocated ? screen.getByRole('button', { name: 'First note' })
      : outcome === 'removed' ? screen.getByRole('heading', { name: 'Kanban' }) : search
    expect(target).toHaveFocus()
  },
)

it.each(['pending', 'active'] as const)('terminates the actual pointer sensor when revision changes (%s)', async phase => {
  const props = boardProps()
  const { rerender } = render(<NoteListKanban {...props} />)
  geometry()
  const handle = screen.getByRole('button', { name: 'Drag First note' })
  fireEvent.pointerDown(handle, { isPrimary: true, button: 0, clientX: 150, clientY: 40 })
  if (phase === 'active') {
    fireEvent.pointerMove(document, { clientX: 170, clientY: 40 })
    expect(handle).toHaveAttribute('aria-pressed', 'true')
  }

  rerender(<NoteListKanban {...props} view={{ ...view, revision: 'view-2' }} />)
  const currentHandle = screen.getByRole('button', { name: 'Drag First note' })
  expect(currentHandle).not.toHaveAttribute('aria-pressed', 'true')
  expect(fireEvent.pointerMove(document, { clientX: 210, clientY: 40, cancelable: true })).toBe(true)
  expect(fireEvent.pointerMove(document, { clientX: 260, clientY: 40, cancelable: true })).toBe(true)
  expect(currentHandle).not.toHaveAttribute('aria-pressed', 'true')
  // An activated sensor keeps DndKit's normal, short trailing-click guard after cancellation.
  if (phase === 'pending') {
    fireEvent.click(screen.getByRole('button', { name: 'First note' }))
    expect(props.onOpenNote).toHaveBeenCalledExactlyOnceWith(first.entry)
  }
  fireEvent.pointerUp(document, { clientX: 260, clientY: 40 })
  expect(props.moveCard).not.toHaveBeenCalled()

  geometry()
  startDrag()
  dropAt(260)
  await waitFor(() => expect(props.moveCard).toHaveBeenCalledExactlyOnceWith(first.snapshot, 'status', 'Closed'))
})

function toolbarOptions() {
  return {
    view, mode: 'kanban' as const, property: 'status', availableKeys: ['status', 'Stage', 'Priority'],
    onModeChange: vi.fn().mockResolvedValue(undefined), onPropertyChange: vi.fn(),
  }
}

it.each(['success', 'failure'] as const)('drops pending toolbar %s after an unrelated property is published', async result => {
  const firstChoice = Promise.withResolvers<void>()
  const secondChoice = Promise.withResolvers<void>()
  const props = toolbarOptions()
  props.onPropertyChange.mockReturnValueOnce(firstChoice.promise).mockReturnValueOnce(secondChoice.promise)
  const { rerender } = render(<KanbanToolbar {...props} />)
  const groupBy = () => screen.getByRole('combobox', { name: 'Group by' })
  await selectOption(groupBy(), 'Stage')
  expect(groupBy()).toHaveAttribute('aria-disabled', 'true')
  rerender(<KanbanToolbar {...props} view={{ ...view, revision: 'view-2' }} property="Priority" />)
  expect(groupBy()).toHaveTextContent('Priority')
  expect(groupBy()).not.toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()

  await selectOption(groupBy(), 'Status')
  expect(props.onPropertyChange.mock.calls).toEqual([['Stage'], ['status']])
  await act(async () => { if (result === 'success') firstChoice.resolve(); else firstChoice.reject(new Error('private result')) })
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(groupBy()).toHaveAttribute('aria-disabled', 'true')
  await act(async () => secondChoice.resolve())
  expect(screen.getByRole('status')).toHaveTextContent('Presentation updated.')
})

it('announces toolbar success after the requested property is published before confirmation', async () => {
  const result = Promise.withResolvers<void>()
  const props = toolbarOptions()
  props.onPropertyChange.mockReturnValue(result.promise)
  const { rerender } = render(<KanbanToolbar {...props} />)
  await selectOption(screen.getByRole('combobox', { name: 'Group by' }), 'Stage')
  rerender(<KanbanToolbar {...props} view={{ ...view, revision: 'view-2' }} property="Stage" />)
  expect(screen.getByRole('combobox', { name: 'Group by' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  await act(async () => result.resolve())
  expect(screen.getByRole('status')).toHaveTextContent('Presentation updated.')
})

it.each(['success', 'failure'] as const)('drops old toolbar %s when an observed change is reverted', async outcome => {
  const oldChoice = Promise.withResolvers<void>()
  const newChoice = Promise.withResolvers<void>()
  const props = toolbarOptions()
  props.onPropertyChange.mockReturnValueOnce(oldChoice.promise).mockReturnValueOnce(newChoice.promise)
  const { rerender } = render(<KanbanToolbar {...props} />)
  const groupBy = () => screen.getByRole('combobox', { name: 'Group by' })

  await selectOption(groupBy(), 'Stage')
  rerender(<KanbanToolbar {...props} view={{ ...view, revision: 'view-2' }} property="Stage" />)
  expect(groupBy()).toHaveTextContent('Stage')
  expect(groupBy()).toHaveAttribute('aria-disabled', 'true')

  rerender(<KanbanToolbar {...props} view={{ ...view, revision: 'view-3' }} />)
  expect(groupBy()).toHaveTextContent('Status')
  expect(groupBy()).not.toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()

  await selectOption(groupBy(), 'Priority')
  expect(props.onPropertyChange.mock.calls).toEqual([['Stage'], ['Priority']])
  await act(async () => {
    if (outcome === 'success') oldChoice.resolve()
    else oldChoice.reject(new Error('old request'))
  })
  expect(groupBy()).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()

  await act(async () => newChoice.resolve())
  expect(screen.getByRole('status')).toHaveTextContent('Presentation updated.')
})
