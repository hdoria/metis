import type { BlockNoteEditor } from '@blocknote/core'
import { SuggestionMenu } from '@blocknote/core/extensions'
import { PositionPopover, useBlockNoteEditor, useComponentsContext, useEditorState, useExtensionState } from '@blocknote/react'
import { flip, offset } from '@floating-ui/dom'
import { PencilSimple } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { type AppLocale, createTranslator } from '../lib/i18n'
import { ActionTooltip } from './ui/action-tooltip'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { WikilinkSuggestionMenu, type WikilinkSuggestionItem } from './WikilinkSuggestionMenu'
import { useWikilinkEditSession, type ChooseWikilinkTarget, type StartWikilinkEdit } from './useWikilinkEditSession'
import { findWikilinkBeforeCursor, isWikilinkAt, type WikilinkBeforeCursor, type WikilinkEditSession } from './wikilinkEditing'
import { isInToolbarGap, isWikilinkEditShortcut, wikilinkElementIn, wikilinkForElement, wikilinkForKeyboard } from './wikilinkEditingDom'

type GetRetargetItems = (query: string, choose: ChooseWikilinkTarget) => Promise<WikilinkSuggestionItem[]>

function keepEditorFocus(event: { preventDefault: () => void }) {
  event.preventDefault()
}

function useRetargetSearch(query: string, getItems: GetRetargetItems, choose: ChooseWikilinkTarget) {
  const [result, setResult] = useState<{ query: string; items: WikilinkSuggestionItem[] } | null>(null)
  useEffect(() => {
    let active = true
    void getItems(query, choose).catch(() => []).then((items) => {
      if (active) setResult({ query, items })
    })
    return () => { active = false }
  }, [choose, getItems, query])
  return result?.query === query ? result.items : null
}

const RESULT_MOVEMENT = new Map([['ArrowDown', 1], ['ArrowUp', -1]])

function moveOrPickResult(event: KeyboardEvent<HTMLInputElement>, items: WikilinkSuggestionItem[], index: number, move: (index: number) => void) {
  if (items.length === 0 || event.nativeEvent.isComposing) return
  if (event.key === 'Enter') {
    event.preventDefault()
    items.at(index)?.onItemClick()
    return
  }
  const step = RESULT_MOVEMENT.get(event.key)
  if (step === undefined) return
  event.preventDefault()
  move((index + step + items.length) % items.length)
}

function WikilinkRetargetPicker({ initialTarget, label, getItems, choose }: {
  initialTarget: string
  label: string
  getItems: GetRetargetItems
  choose: ChooseWikilinkTarget
}) {
  const [query, setQuery] = useState(initialTarget.split('|', 1).at(0) ?? '')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const items = useRetargetSearch(query, getItems, choose)

  return (
    <PopoverContent align="start" className="w-80 p-1">
      <Input aria-label={label} value={query} onKeyDown={(event) => moveOrPickResult(event, items ?? [], selectedIndex, setSelectedIndex)} onChange={(event) => {
        setSelectedIndex(0)
        setQuery(event.target.value)
      }} />
      {items && <WikilinkSuggestionMenu items={items} loadingState="loaded" selectedIndex={selectedIndex} />}
    </PopoverContent>
  )
}

type Editor = BlockNoteEditor
type EditorDocument = WikilinkEditSession['document']
interface HoveredWikilink {
  link: WikilinkBeforeCursor
  document: EditorDocument
}

const EDIT_TOOLBAR_CLASS = 'metis-wikilink-edit-toolbar'

function focusedWikilink(editor: Pick<Editor, 'isEditable' | 'isFocused' | 'prosemirrorState'>) {
  if (!editor.isEditable || !editor.isFocused()) return null
  return findWikilinkBeforeCursor(editor.prosemirrorState)
}

/** The hover while the note still is the one the link was hovered in. */
function liveHoveredWikilink(editor: Pick<Editor, 'isEditable' | 'prosemirrorState'>, hovered: HoveredWikilink | null) {
  const { doc } = editor.prosemirrorState
  if (!hovered || !editor.isEditable || doc !== hovered.document || !isWikilinkAt(doc, hovered.link)) return null
  return hovered
}

function toolbarElement() {
  return document.querySelector<HTMLElement>(`.${EDIT_TOOLBAR_CLASS}`) ?? undefined
}

/** Tracks the wikilink under the pointer, kept while the pointer crosses to the toolbar. */
function useHoveredWikilink(editor: Editor) {
  const [hovered, setHovered] = useState<HoveredWikilink | null>(null)
  const hoveredElement = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const view = editor.prosemirrorView
      const element = view && editor.isEditable ? wikilinkElementIn(view, event.target) : null
      const link = view && element ? wikilinkForElement(view, element) : null
      if (view && element && link) {
        hoveredElement.current = element
        setHovered((current) => current?.document === view.state.doc && current.link.pos === link.pos && current.link.target === link.target
          ? current
          : { link, document: view.state.doc })
        return
      }
      if (event.target instanceof Element && event.target.closest(`.${EDIT_TOOLBAR_CLASS}`)) return
      const point = { x: event.clientX, y: event.clientY }
      if (isInToolbarGap(point, hoveredElement.current?.getBoundingClientRect(), toolbarElement()?.getBoundingClientRect())) return
      hoveredElement.current = null
      setHovered(null)
    }
    document.addEventListener('pointermove', onPointerMove)
    return () => document.removeEventListener('pointermove', onPointerMove)
  }, [editor])
  return useEditorState({
    editor,
    selector: ({ editor }) => liveHoveredWikilink(editor, hovered),
    equalityFn: (a, b) => a === b,
  })
}

/** Cmd/Ctrl+Shift+K opens the picker for the wikilink touching the caret. */
function useWikilinkEditShortcut(editor: Editor, start: StartWikilinkEdit) {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const view = editor.prosemirrorView
      if (!view || event.isComposing || !isWikilinkEditShortcut(event)) return
      if (!(event.target instanceof Node) || !view.dom.contains(event.target)) return
      if (start(wikilinkForKeyboard(view, window.getSelection()), view.state.doc)) event.preventDefault()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [editor, start])
}

export function WikilinkEditController({ locale, getItems }: { locale: AppLocale; getItems: GetRetargetItems }) {
  const editor = useBlockNoteEditor()
  const Components = useComponentsContext()
  const label = createTranslator(locale)('editor.linkAction.edit')
  const { session, start, close, choose } = useWikilinkEditSession(editor)
  const menuShown = useExtensionState(SuggestionMenu, { selector: (state) => Boolean(state?.show) })
  const cursorLink = useEditorState({ editor, selector: ({ editor }) => focusedWikilink(editor) })
  const hovered = useHoveredWikilink(editor)
  useWikilinkEditShortcut(editor, start)

  const activeLink = hovered ? hovered.link : cursorLink
  const anchor = session ?? (menuShown ? null : activeLink)
  const onOpenChange = (open: boolean) => {
    if (!open) close()
    else start(activeLink, hovered ? hovered.document : undefined)
  }
  if (!Components) return null

  return (
    <PositionPopover
      position={anchor ? { from: anchor.pos, to: anchor.pos + 1 } : undefined}
      useFloatingOptions={{ open: !!anchor, placement: 'top-start', middleware: [offset(6), flip()] }}
      elementProps={{ style: { zIndex: 50 } }}
    >
      <Components.LinkToolbar.Root className={`bn-toolbar bn-link-toolbar ${EDIT_TOOLBAR_CLASS}`}>
        <Popover open={!!session} onOpenChange={onOpenChange}>
          <ActionTooltip copy={{ label }}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={label}
                onMouseDown={keepEditorFocus} onPointerDown={keepEditorFocus}>
                <PencilSimple size={16} />
              </Button>
            </PopoverTrigger>
          </ActionTooltip>
          {session && <WikilinkRetargetPicker key={`${session.pos}:${session.target}`} initialTarget={session.target} getItems={getItems} choose={choose} label={label} />}
        </Popover>
      </Components.LinkToolbar.Root>
    </PositionPopover>
  )
}
