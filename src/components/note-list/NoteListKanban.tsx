import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragPendingEvent } from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { DotsSixVertical, DotsThree } from '@phosphor-icons/react'
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { editableColumnOrder, kanbanColumnId, type KanbanCard, type KanbanColumn, type KanbanColumnKey } from '../../collections/kanbanGrouping'
import type { CardSnapshot } from '../../collections/kanbanTypes'
import { createTranslator, type AppLocale } from '../../lib/i18n'
import type { VaultEntry, ViewFile } from '../../types'
import { viewIdentityKey } from '../../utils/viewIdentity'
import { useKanbanAction } from './useKanbanAction'
import './noteListKanban.css'

export interface NoteListKanbanProps {
  view: ViewFile
  columns: readonly KanbanColumn[]
  property: string
  onOpenNote: (entry: VaultEntry) => void
  moveCard: (card: CardSnapshot, property: string, destination: string | null) => Promise<'written' | 'unchanged'>
  onReorder: (order: (string | null)[]) => Promise<void>
  canReorder: boolean
  selectedNote?: VaultEntry | null
  locale?: AppLocale
}

type Translate = ReturnType<typeof createTranslator>
type EditableColumnKey = Exclude<KanbanColumnKey, { kind: 'incompatible' }>

const silentDragAnnouncements = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
}

function columnLabels(columns: readonly KanbanColumn[], t: Translate) {
  const empty = t('noteList.kanban.emptyValue')
  const incompatible = t('noteList.kanban.incompatible')
  const used = new Set([empty, incompatible])
  const labels = new Map<string, string>()
  const values = columns.flatMap(({ key }) => key.kind === 'text' ? [key.value] : [])
  // Shorter literals claim their labels first so reordering a lane never renames it.
  for (const value of values.sort((a, b) => a.length - b.length)) {
    let label = value
    while (used.has(label)) label = t('noteList.kanban.literalValue', { value: label })
    labels.set(value, label)
    used.add(label)
  }
  return (key: KanbanColumnKey) => {
    if (key.kind === 'empty') return empty
    if (key.kind === 'incompatible') return incompatible
    return labels.get(key.value)!
  }
}

function destinationValue(key: EditableColumnKey) {
  return key.kind === 'text' ? key.value : null
}

function canMove(snapshot: CardSnapshot | null): snapshot is CardSnapshot {
  return Boolean(snapshot?.eligible && snapshot.revision && snapshot.source.kind !== 'incompatible')
}

const menuActivationKeys = new Set(['Enter', ' ', 'ArrowDown'])

function KanbanMenu({ label, menuLabel, disabled, triggerRef, children }: {
  label: string
  menuLabel?: string
  disabled: boolean
  triggerRef?: Ref<HTMLButtonElement>
  children: ReactNode
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button ref={triggerRef} type="button" variant="ghost" size="icon-xs" data-no-drag
          className="note-list-kanban-icon" aria-label={label} title={label} aria-disabled={disabled}
          onPointerDown={event => { if (disabled) event.preventDefault() }}
          onKeyDown={event => { if (disabled && menuActivationKeys.has(event.key)) event.preventDefault() }}>
          <DotsThree aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={menuLabel} className="note-list-kanban-menu">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface CardProps {
  card: KanbanCard
  labelFor: (key: KanbanColumnKey) => string
  editableKeys: readonly EditableColumnKey[]
  sourceKey: KanbanColumnKey
  busy: boolean
  dragging: boolean
  selected: boolean
  t: Translate
  onOpenNote: NoteListKanbanProps['onOpenNote']
  onMove: (card: KanbanCard, target: EditableColumnKey, origin: HTMLElement | null) => void
}

function MoveTargets({ keys, sourceKey, busy, select, labelFor }: {
  keys: readonly EditableColumnKey[]
  sourceKey: KanbanColumnKey
  busy: boolean
  select: (key: EditableColumnKey) => void
  labelFor: CardProps['labelFor']
}) {
  return keys.filter(key => key !== sourceKey).map(key => (
    <DropdownMenuItem key={kanbanColumnId(key)} disabled={busy} onSelect={() => select(key)}>
      {labelFor(key)}
    </DropdownMenuItem>
  ))
}

function KanbanNoteCard({ card, editableKeys, sourceKey, busy, dragging, selected, labelFor, t, onOpenNote, onMove }: CardProps) {
  const cardRef = useRef<HTMLLIElement>(null)
  const movable = editableKeys.length > 1 && canMove(card.snapshot)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform } = useDraggable({
    id: card.id, disabled: busy || !movable,
  })
  const setCardNode = useCallback((node: HTMLLIElement | null) => {
    cardRef.current = node
    setNodeRef(node)
  }, [setNodeRef])
  const name = card.entry.title
  const dragLabel = t('noteList.kanban.dragCard', { name })

  return (
    <li ref={setCardNode} className="note-list-kanban-card"
      data-card-id={card.id} data-selected={selected}
      data-dragging={dragging} style={dragging ? { transform: CSS.Translate.toString(transform) } : undefined}>
      <button type="button" className="note-list-kanban-open" data-kanban-open data-no-drag aria-current={selected || undefined}
        title={name} onClick={() => onOpenNote(card.entry)}>
        {name}
      </button>
      {movable && (
        <>
          <Button type="button" variant="ghost" size="icon-xs" ref={setActivatorNodeRef} data-no-drag
            className="note-list-kanban-icon note-list-kanban-handle" {...attributes} {...listeners}
            aria-roledescription={undefined} aria-label={dragLabel} title={dragLabel} tabIndex={-1}>
            <DotsSixVertical aria-hidden="true" />
          </Button>
          <KanbanMenu label={t('noteList.kanban.moveCard', { name })}
            menuLabel={t('noteList.kanban.moveToColumn')} disabled={busy}>
            <MoveTargets keys={editableKeys} sourceKey={sourceKey} busy={busy}
              select={key => onMove(card, key, cardRef.current)} labelFor={labelFor} />
          </KanbanMenu>
        </>
      )}
    </li>
  )
}

function KanbanLane({ column, busy, dragging, heading, menu, children }: {
  column: KanbanColumn
  busy: boolean
  dragging: boolean
  heading: string
  menu: ReactNode
  children: ReactNode
}) {
  const headingId = useId()
  const { setNodeRef, isOver } = useDroppable({
    id: kanbanColumnId(column.key),
    disabled: busy || column.key.kind === 'incompatible',
  })
  return (
    <section ref={setNodeRef} aria-labelledby={headingId} className="note-list-kanban-column" data-over={dragging && isOver}>
      <header className="note-list-kanban-column-header">
        <h3 id={headingId} title={heading}>{heading}</h3>
        <span className="note-list-kanban-count">{column.cards.length}</span>
        {menu}
      </header>
      {children}
    </section>
  )
}

function KanbanColumnActions({ name, index, count, busy, t, reorder }: {
  name: string
  index: number
  count: number
  busy: boolean
  t: Translate
  reorder: (next: number, trigger: HTMLButtonElement | null) => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <KanbanMenu label={t('noteList.kanban.columnActions', { name })} disabled={busy} triggerRef={trigger}>
      <DropdownMenuItem disabled={busy || index === 0} onSelect={() => reorder(index - 1, trigger.current)}>
        {t('noteList.kanban.moveLeft')}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={busy || index === count - 1} onSelect={() => reorder(index + 1, trigger.current)}>
        {t('noteList.kanban.moveRight')}
      </DropdownMenuItem>
    </KanbanMenu>
  )
}

function isSelectedCard(card: KanbanCard, selectedNote: VaultEntry | null | undefined) {
  return selectedNote?.path === card.entry.path && selectedNote.workspace?.path === card.entry.workspace?.path
}

interface DragSource {
  card: KanbanCard
  columnId: string
  cardRevision: string | null
}

function observedDragSource(columns: readonly KanbanColumn[], id: string | number): DragSource | null {
  const source = columns.find(column => column.cards.some(card => card.id === id))
  if (!source) return null
  const card = source.cards.find(candidate => candidate.id === id)
  if (!card || !canMove(card.snapshot)) return null
  return { card, columnId: kanbanColumnId(source.key), cardRevision: card.snapshot.revision }
}

function sameDragSource(source: DragSource, latest: DragSource | null) {
  return latest?.columnId === source.columnId && latest.cardRevision === source.cardRevision
}

function dropTarget(columns: readonly KanbanColumn[], source: DragSource, drop: DragEndEvent) {
  if (source.card.id !== drop.active.id || source.columnId === drop.over?.id) return undefined
  const target = columns.find(column => kanbanColumnId(column.key) === drop.over?.id)?.key
  return target?.kind === 'incompatible' ? undefined : target
}

function focusedDragOrigin(target: EventTarget | null) {
  const origin = target instanceof Element ? target.closest<HTMLElement>('li') : null
  if (origin && origin.contains(origin.ownerDocument.activeElement)) return origin
  return null
}

function pointerCancellation(event: Event) {
  if (!(event instanceof PointerEvent) || !(event.target instanceof Node)) return null
  const doc = event.target.ownerDocument
  const { pointerId, pointerType, isPrimary } = event
  // PointerSensor listens on the owner document even if its activator has unmounted.
  return () => doc?.dispatchEvent(new PointerEvent('pointercancel', { pointerId, pointerType, isPrimary }))
}

function useKanbanDrag(columns: readonly KanbanColumn[], viewRevision: string | undefined, move: CardProps['onMove']) {
  const intent = useRef<DragSource | null>(null)
  const cancelPointer = useRef<(() => void) | null>(null)
  const [activeDrag, setActiveDrag] = useState<DragSource | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, {
    activationConstraint: { distance: 6 },
    onActivation: ({ event }) => { cancelPointer.current = pointerCancellation(event) },
  }))

  useLayoutEffect(() => () => {
    intent.current = null
    const cancel = cancelPointer.current
    cancelPointer.current = null
    cancel?.()
  }, [viewRevision])

  function onDragPending({ id, offset }: DragPendingEvent) {
    if (!offset) intent.current = observedDragSource(columns, id)
  }

  function onDragStart() {
    setActiveDrag(intent.current)
  }

  function clearDrag() {
    intent.current = null
    cancelPointer.current = null
    setActiveDrag(null)
  }

  function onDragEnd(drop: DragEndEvent) {
    const observed = intent.current
    clearDrag()
    if (!observed || !sameDragSource(observed, observedDragSource(columns, drop.active.id))) return
    const target = dropTarget(columns, observed, drop)
    if (target) move(observed.card, target, focusedDragOrigin(drop.activatorEvent.target))
  }

  return {
    activeCardId: activeDrag?.card.id,
    events: { sensors, onDragPending, onDragStart, onDragAbort: clearDrag, onDragCancel: clearDrag, onDragEnd },
  }
}

interface ActionFocus {
  origin: HTMLElement
  kind: 'card' | 'column'
  settled: boolean
  stop: () => void
}

function focusReplacement(region: HTMLElement | null, origin: HTMLElement) {
  if (!region) return null
  const buttons = [...region.querySelectorAll<HTMLButtonElement>('[data-kanban-open]')]
  return buttons.find(button => button.closest('li')?.dataset.cardId === origin.dataset.cardId) ?? buttons[0]
}

function watchActionFocus(origin: HTMLElement, kind: ActionFocus['kind'], onStop: () => void): ActionFocus {
  const doc = origin.ownerDocument
  function stop() {
    doc.removeEventListener('focusin', onFocus)
    doc.defaultView?.removeEventListener('blur', stop)
    onStop()
  }
  function onFocus(event: FocusEvent) {
    if (event.target instanceof Node && !origin.contains(event.target)) stop()
  }
  doc.addEventListener('focusin', onFocus)
  doc.defaultView?.addEventListener('blur', stop)
  return { origin, kind, settled: false, stop }
}

function shouldRepairFocus(request: ActionFocus | null): request is ActionFocus {
  if (!request?.settled) return false
  const { origin, kind } = request
  const doc = origin.ownerDocument
  return doc.activeElement === doc.body && (kind === 'column' || !origin.isConnected)
}

function focusTargetAfterAction(request: ActionFocus, region: HTMLElement | null, heading: HTMLElement | null, inspected: boolean) {
  if (request.kind === 'column' && request.origin.isConnected) return request.origin
  // A surviving card may be reparented again when the pending snapshots arrive.
  const replacement = inspected ? focusReplacement(region, request.origin) : null
  return replacement ?? heading
}

function useKanbanFocus(inspectionComplete: boolean) {
  const focus = useRef<ActionFocus | null>(null)
  const region = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => () => focus.current?.stop(), [])
  useLayoutEffect(() => {
    const request = focus.current
    if (!shouldRepairFocus(request)) return
    request.stop()
    focusTargetAfterAction(request, region.current, heading.current, inspectionComplete)?.focus()
  })

  function track(origin: HTMLElement | null, kind: ActionFocus['kind']) {
    focus.current?.stop()
    if (!origin) return undefined
    const request = watchActionFocus(origin, kind, () => { focus.current = null })
    focus.current = request
    return () => {
      if (focus.current === request) request.settled = true
    }
  }

  return { region, heading, track }
}

function KanbanBoard({
  view, columns, property, canReorder, selectedNote, locale = 'en', onOpenNote, moveCard, onReorder,
}: NoteListKanbanProps) {
  const headingId = useId()
  const t = createTranslator(locale)
  const focus = useKanbanFocus(canReorder)
  const action = useKanbanAction()
  const editable = columns.filter(column => column.key.kind !== 'incompatible')
  const editableKeys = columns.map(column => column.key).filter(key => key.kind !== 'incompatible')
  const order = editableColumnOrder(columns)
  const labelFor = columnLabels(columns, t)

  function move(card: KanbanCard, key: EditableColumnKey, origin: HTMLElement | null) {
    const snapshot = card.snapshot
    if (!canMove(snapshot)) return
    const name = card.entry.title
    const column = labelFor(key)
    void action.run(async () => {
      const finish = focus.track(origin, 'card')
      try {
        const outcome = await moveCard(snapshot, property, destinationValue(key))
        return outcome === 'written' ? t('noteList.kanban.cardMoved', { name, column }) : undefined
      } finally {
        finish?.()
      }
    }, t('noteList.kanban.moveFailed', { name }))
  }

  const drag = useKanbanDrag(columns, view.revision, move)

  function reorder(from: number, to: number, name: string, trigger: HTMLButtonElement | null) {
    if (!canReorder || to < 0 || to >= order.length) return
    const next = arrayMove(order, from, to)
    void action.run(async () => {
      const finish = focus.track(trigger, 'column')
      try {
        await onReorder(next)
        return t('noteList.kanban.columnMoved', { name })
      } finally {
        finish?.()
      }
    }, t('noteList.kanban.reorderFailed', { name }))
  }

  function renderColumn(column: KanbanColumn) {
    const index = editable.indexOf(column)
    const name = labelFor(column.key)
    const menu = canReorder && index >= 0 && editable.length > 1
      ? <KanbanColumnActions name={name} index={index} count={editable.length} busy={action.pending}
          t={t} reorder={(next, trigger) => reorder(index, next, name, trigger)} />
      : null
    return (
      <KanbanLane key={kanbanColumnId(column.key)} column={column} heading={name} busy={action.pending} dragging={drag.activeCardId !== undefined} menu={menu}>
        {column.cards.length === 0
          ? <p className="note-list-kanban-empty">{t('noteList.empty.noNotes')}</p>
          : <ul className="note-list-kanban-cards">
            {column.cards.map(card => (
              <KanbanNoteCard key={card.id} card={card} labelFor={labelFor} editableKeys={editableKeys} sourceKey={column.key} busy={action.pending}
                dragging={drag.activeCardId === card.id} selected={isSelectedCard(card, selectedNote)} t={t} onOpenNote={onOpenNote} onMove={move} />
            ))}
          </ul>}
      </KanbanLane>
    )
  }

  return (
    <DndContext {...drag.events} collisionDetection={pointerWithin} autoScroll={drag.activeCardId !== undefined}
      accessibility={{ announcements: silentDragAnnouncements,
        screenReaderInstructions: { draggable: t('noteList.kanban.dragInstructions') } }}>
      <section ref={focus.region} className="note-list-kanban" data-no-drag aria-labelledby={headingId} aria-busy={action.pending}>
        <h2 ref={focus.heading} id={headingId} tabIndex={-1} className="sr-only focus:not-sr-only note-list-kanban-heading">{t('noteList.kanban.board')}</h2>
        {action.pending && <p className="note-list-kanban-pending" aria-hidden="true">{t('noteList.kanban.saving')}</p>}
        <p role="status" aria-atomic="true" className={action.feedback?.failed ? 'note-list-kanban-error' : 'sr-only'}>
          {action.feedback?.message}
        </p>
        <div className="note-list-kanban-scroll" role="group" aria-labelledby={headingId} tabIndex={0}>
          {columns.map(renderColumn)}
        </div>
      </section>
    </DndContext>
  )
}

export function NoteListKanban(props: NoteListKanbanProps) {
  const { view, property } = props
  return <KanbanBoard key={JSON.stringify([viewIdentityKey(view), view.sourceVaultPath, property])} {...props} />
}
