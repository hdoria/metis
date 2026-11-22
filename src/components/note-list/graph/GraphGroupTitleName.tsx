import { type KeyboardEvent, type PointerEvent, type SyntheticEvent, useEffect, useRef, useState } from 'react'
import { type AppLocale, translate } from '../../../lib/i18n'
import { MAX_GROUP_NAME_LENGTH } from './graphGroupNames'

interface GraphGroupTitleNameProps {
  name: string
  locale: AppLocale
  /** Called with the typed name when it differs from the current one; empty restores the automatic name. */
  onRename: (rename: { name: string }) => void
}

/** What ended an edit: the typed text, or null when it was cancelled. */
interface NameEdit {
  typed: string | null
}

interface NameInputProps {
  name: string
  label: string
  onDone: (edit: NameEdit) => void
}

/** The title is a child of the canvas, so none of its clicks or keys may reach the canvas handlers. */
const keepToTitle = (event: SyntheticEvent) => event.stopPropagation()

function NameInput({ name, label, onDone }: NameInputProps) {
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  const finish = (edit: NameEdit) => {
    if (finished.current) return
    finished.current = true
    onDone(edit)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation()
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') finish({ typed: event.currentTarget.value })
    else if (event.key === 'Escape') finish({ typed: null })
  }
  return (
    <input
      ref={input}
      className="graph-map-title__input"
      data-testid="graph-map-title-input"
      aria-label={label}
      defaultValue={name}
      maxLength={MAX_GROUP_NAME_LENGTH}
      spellCheck={false}
      onKeyDown={onKeyDown}
      onKeyUp={keepToTitle}
      onPointerDown={keepToTitle}
      onClick={keepToTitle}
      onBlur={(event) => finish({ typed: event.currentTarget.value })}
    />
  )
}

/** A group's name above its outline. Click it to rename: Enter saves, Escape cancels, an empty name restores the automatic one. */
export function GraphGroupTitleName({ name, locale, onRename }: GraphGroupTitleNameProps) {
  const [editing, setEditing] = useState(false)
  const label = translate(locale, 'graph.map.renameGroup')
  if (editing) {
    const done = ({ typed }: NameEdit) => {
      setEditing(false)
      if (typed !== null && typed.trim() !== name) onRename({ name: typed })
    }
    return <NameInput name={name} label={label} onDone={done} />
  }
  return (
    <button
      type="button"
      className="graph-map-title__name graph-map-title__name--editable"
      data-testid="graph-map-title-name"
      aria-label={`${label}: ${name}`}
      onPointerDown={(event: PointerEvent) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        setEditing(true)
      }}
      onKeyDown={keepToTitle}
    >
      {name}
    </button>
  )
}
