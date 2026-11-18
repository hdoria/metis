import { useId, useState, type ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CollectionPresentationType } from '../../collections/collectionTypes'
import { createTranslator, type AppLocale } from '../../lib/i18n'
import type { ViewFile } from '../../types'
import { viewIdentityKey } from '../../utils/viewIdentity'
import { useKanbanAction } from './useKanbanAction'
import './noteListKanban.css'

export interface KanbanToolbarProps {
  view: ViewFile
  mode: CollectionPresentationType
  property: string
  availableKeys: readonly string[]
  onModeChange: (mode: CollectionPresentationType) => Promise<void>
  onPropertyChange: (property: string) => Promise<void>
  disabled?: boolean
  locale?: AppLocale
}

type ToolbarControlsProps = Omit<KanbanToolbarProps, 'view'>

function ToolbarField({ label, value, blocked, onChange, children }: {
  label: string
  value: string
  blocked: boolean
  onChange: (value: string) => void
  children: ReactNode
}) {
  const labelId = useId()
  return (
    <div className="note-list-kanban-field">
      <span id={labelId}>{label}</span>
      <Select value={value} onValueChange={value => { if (!blocked) onChange(value) }}>
        <SelectTrigger size="sm" className="note-list-kanban-select" aria-labelledby={labelId} aria-disabled={blocked} data-no-drag
          onClick={event => { if (blocked) event.preventDefault() }}
          onPointerDown={event => { if (blocked) event.preventDefault() }}
          onKeyDown={event => { if (blocked && event.key !== 'Tab' && event.key !== 'Escape') event.preventDefault() }}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start" className="note-list-kanban-menu">
          {children}
        </SelectContent>
      </Select>
    </div>
  )
}

type Translator = ReturnType<typeof createTranslator>

function ModeField({ t, mode, blocked, onModeChange }: {
  t: Translator
  mode: CollectionPresentationType
  blocked: boolean
  onModeChange: (mode: CollectionPresentationType) => void
}) {
  return (
    <ToolbarField label={t('noteList.kanban.presentation')} value={mode} blocked={blocked} onChange={value => {
      if ((value === 'list' || value === 'kanban') && value !== mode) onModeChange(value)
    }}>
      <SelectItem value="list">{t('noteList.kanban.list')}</SelectItem>
      <SelectItem value="kanban">{t('noteList.kanban.board')}</SelectItem>
    </ToolbarField>
  )
}

function PropertyField({ t, property, availableKeys, blocked, onPropertyChange }: {
  t: Translator
  property: string
  availableKeys: readonly string[]
  blocked: boolean
  onPropertyChange: (property: string) => void
}) {
  const keys = availableKeys.includes(property) ? availableKeys : [property, ...availableKeys]
  return (
    <ToolbarField label={t('noteList.kanban.groupBy')} value={property} blocked={blocked} onChange={value => {
      if (value !== property && keys.includes(value)) onPropertyChange(value)
    }}>
      {keys.map(key => (
        <SelectItem key={key} value={key}>{key === 'status' ? t('noteList.sort.status') : key}</SelectItem>
      ))}
    </ToolbarField>
  )
}

function presentationKey(mode: CollectionPresentationType, property: string) {
  return JSON.stringify([mode, property])
}

function useToolbarPresentation(mode: CollectionPresentationType, property: string) {
  const current = presentationKey(mode, property)
  const [intent, setIntent] = useState({
    scope: 0, observed: current, requested: null as string | null,
  })

  if (current !== intent.observed) {
    // Acknowledgement advances the observed presentation within this action's scope.
    const scope = current === intent.requested ? intent.scope : intent.scope + 1
    setIntent({ scope, observed: current, requested: null })
  }

  function expect(nextMode: CollectionPresentationType, nextProperty: string) {
    setIntent({ ...intent, requested: presentationKey(nextMode, nextProperty) })
  }

  return { scope: intent.scope, expect }
}

function KanbanToolbarControls({
  mode, property, availableKeys, onModeChange, onPropertyChange, disabled, locale = 'en',
}: ToolbarControlsProps) {
  const t = createTranslator(locale)
  const presentation = useToolbarPresentation(mode, property)
  const action = useKanbanAction(presentation.scope)
  const blocked = Boolean(disabled || action.pending)
  function save(nextMode: CollectionPresentationType, nextProperty: string, change: () => Promise<void>) {
    void action.run(async () => {
      presentation.expect(nextMode, nextProperty)
      await change()
      return t('noteList.kanban.presentationSaved')
    }, t('noteList.kanban.presentationFailed'))
  }

  return (
    <div className="note-list-kanban-toolbar" data-no-drag>
      <div className="note-list-kanban-fields" aria-busy={action.pending}>
        <ModeField t={t} mode={mode} blocked={blocked} onModeChange={value => save(value, property, () => onModeChange(value))} />
        {mode === 'kanban' && (
          <PropertyField t={t} property={property} availableKeys={availableKeys} blocked={blocked}
            onPropertyChange={value => save(mode, value, () => onPropertyChange(value))} />
        )}
      </div>
      {action.pending && <p className="note-list-kanban-pending" aria-hidden="true">{t('noteList.kanban.saving')}</p>}
      <p role="status" aria-atomic="true" className={action.feedback?.failed ? 'note-list-kanban-error' : 'sr-only'}>
        {action.feedback?.message}
      </p>
    </div>
  )
}

export function KanbanToolbar({ view, ...props }: KanbanToolbarProps) {
  return <KanbanToolbarControls key={JSON.stringify([viewIdentityKey(view), view.sourceVaultPath])} {...props} />
}
