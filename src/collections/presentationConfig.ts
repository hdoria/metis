import type { ViewDefinition, ViewFile } from '../types'
import {
  COLLECTION_PRESENTATION_LIST,
  COLLECTION_PRESENTATION_KANBAN,
  type CollectionPresentationType,
  type KanbanSettings,
  type CollectionPresentationConfig,
  type ListCollectionPresentationConfig,
} from './collectionTypes'

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function listPresentation(source: UnknownRecord, fallback: ListCollectionPresentationConfig): ListCollectionPresentationConfig {
  return {
    type: COLLECTION_PRESENTATION_LIST,
    sort: nullableString(source.sort) ?? fallback.sort,
    properties: stringArray(source.properties).length > 0 ? stringArray(source.properties) : fallback.properties,
  }
}

export function kanbanPropertyIdentity(property: string): string {
  return property === 'Status' ? 'status' : property
}

export function defaultKanbanSettings(): KanbanSettings {
  return { property: 'status', columnOrder: [] }
}

function validColumn(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.trim() !== '' && !/[\r\n]/.test(value))
}

function kanbanSettings(value: unknown): KanbanSettings | null {
  if (value === undefined) return defaultKanbanSettings()
  if (!isRecord(value)) return null
  const { property = 'status', columnOrder = [] } = value
  if (typeof property !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(property)) return null
  if (!Array.isArray(columnOrder) || !columnOrder.every(validColumn)) return null
  return { property: kanbanPropertyIdentity(property), columnOrder }
}

export function defaultListPresentation(): ListCollectionPresentationConfig {
  return { type: COLLECTION_PRESENTATION_LIST, sort: null, properties: [] }
}

export function presentationFromViewDefinition(definition: ViewDefinition): CollectionPresentationConfig {
  const fallback: ListCollectionPresentationConfig = {
    type: COLLECTION_PRESENTATION_LIST,
    sort: nullableString(definition.sort),
    properties: stringArray(definition.listPropertiesDisplay),
  }
  const raw = definition.presentation
  if (!isRecord(raw)) return fallback
  const list = listPresentation(raw, fallback)
  if (raw.type !== COLLECTION_PRESENTATION_LIST && raw.type !== COLLECTION_PRESENTATION_KANBAN) return fallback
  const kanban = kanbanSettings(raw.kanban)
  if (!kanban) return list
  if (raw.type === COLLECTION_PRESENTATION_KANBAN) return { ...list, type: raw.type, kanban }
  return raw.kanban === undefined ? list : { ...list, kanban }
}

export function effectiveSavedViewMode(
  view: ViewFile | null | undefined,
  runtime: { guardedSavedViewKanban: boolean; narrow: boolean },
): CollectionPresentationType {
  if (!view || runtime.narrow || !runtime.guardedSavedViewKanban) return COLLECTION_PRESENTATION_LIST
  return presentationFromViewDefinition(view.definition).type
}
