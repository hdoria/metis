import { SuggestionMenu } from '@blocknote/core/extensions'
import { PositionPopover, useBlockNoteEditor, useComponentsContext, useEditorState, useExtensionState } from '@blocknote/react'
import { flip, offset } from '@floating-ui/dom'
import { PencilSimple } from '@phosphor-icons/react'
import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { type AppLocale, createTranslator } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import { findByNotePath } from '../utils/notePathIdentity'
import { wikilinkTargetInOriginalForm } from '../utils/wikilinkTargetForm'
import { ActionTooltip } from './ui/action-tooltip'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { WikilinkSuggestionMenu, type WikilinkSuggestionItem } from './WikilinkSuggestionMenu'
import { findWikilinkBeforeCursor, replaceEditedWikilink, startWikilinkEdit, type WikilinkEditSession } from './wikilinkEditing'
import { _wikilinkEntriesRef, _wikilinkSourcePathRef } from './wikilinkRenderContext'

export type ChooseWikilinkTarget = (target: string) => boolean
type GetRetargetItems = (query: string, choose: ChooseWikilinkTarget) => Promise<WikilinkSuggestionItem[]>

function keepEditorFocus(event: { preventDefault: () => void }) {
  event.preventDefault()
}

type Editor = ReturnType<typeof useBlockNoteEditor>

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

function focusedWikilink(editor: Editor) {
  if (!editor.isEditable || !editor.isFocused()) return null
  return findWikilinkBeforeCursor(editor.prosemirrorState)
}

function useWikilinkEditSession(editor: Editor) {
  const [session, setSession] = useState<WikilinkEditSession | null>(null)
  const liveSession = useEditorState({
    editor,
    selector: ({ editor }) => editor.prosemirrorState.doc === session?.document ? session : null,
  })
  const onOpenChange = (open: boolean) => {
    const next = open ? startWikilinkEdit(editor.prosemirrorState) : null
    setSession(next)
    if (next) trackEvent('wikilink_edit_started', { link_kind: next.target.includes('#') ? 'heading' : 'note' })
  }
  const choose = useCallback<ChooseWikilinkTarget>((target) => {
    const view = editor.prosemirrorView
    if (!session || !view || !editor.isEditable) return false
    const entries = _wikilinkEntriesRef.current
    const formatted = wikilinkTargetInOriginalForm({
      entries,
      originalTarget: session.target,
      pickedTarget: target,
      sourceEntry: findByNotePath(entries, _wikilinkSourcePathRef.current),
    })
    const transaction = replaceEditedWikilink(view.state, session, formatted)
    setSession(null)
    if (transaction && formatted !== session.target) view.dispatch(transaction)
    return transaction !== null
  }, [editor, session])
  return { session: liveSession, onOpenChange, choose }
}

export function WikilinkEditController({ locale, getItems }: { locale: AppLocale; getItems: GetRetargetItems }) {
  const editor = useBlockNoteEditor()
  const Components = useComponentsContext()
  const label = createTranslator(locale)('editor.linkAction.edit')
  const { session, onOpenChange, choose } = useWikilinkEditSession(editor)
  const menuShown = useExtensionState(SuggestionMenu, { selector: (state) => Boolean(state?.show) })
  const link = useEditorState({ editor, selector: ({ editor }) => focusedWikilink(editor) })

  const anchor = session ?? (menuShown ? null : link)
  if (!Components) return null

  return (
    <PositionPopover
      position={anchor ? { from: anchor.pos, to: anchor.pos + 1 } : undefined}
      useFloatingOptions={{ open: !!anchor, placement: 'top-start', middleware: [offset(6), flip()] }}
      elementProps={{ style: { zIndex: 50 } }}
    >
      <Components.LinkToolbar.Root className="bn-toolbar bn-link-toolbar">
        <Popover open={!!session} onOpenChange={onOpenChange}>
          <ActionTooltip copy={{ label }}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={label}
                onMouseDown={keepEditorFocus} onPointerDown={keepEditorFocus}>
                <PencilSimple size={16} />
              </Button>
            </PopoverTrigger>
          </ActionTooltip>
          {session && <WikilinkRetargetPicker initialTarget={session.target} getItems={getItems} choose={choose} label={label} />}
        </Popover>
      </Components.LinkToolbar.Root>
    </PositionPopover>
  )
}
