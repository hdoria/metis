import type { FilterGroup, SidebarSelection, VaultEntry, ViewFile } from '../types'

export const COLLECTION_PRESENTATION_LIST = 'list'

export const COLLECTION_PRESENTATION_KANBAN = 'kanban'
export type CollectionPresentationType = typeof COLLECTION_PRESENTATION_LIST | typeof COLLECTION_PRESENTATION_KANBAN

export interface KanbanSettings {
  property: string
  columnOrder: (string | null)[]
}

export interface ListCollectionPresentationConfig {
  type: typeof COLLECTION_PRESENTATION_LIST
  sort: string | null
  properties: string[]
  kanban?: KanbanSettings
}

export interface KanbanCollectionPresentationConfig extends Omit<ListCollectionPresentationConfig, 'type'> {
  type: typeof COLLECTION_PRESENTATION_KANBAN
  kanban: KanbanSettings
}

export type CollectionPresentationConfig = ListCollectionPresentationConfig | KanbanCollectionPresentationConfig

export type CollectionOrigin = 'builtin' | 'type' | 'folder' | 'saved-view' | 'neighborhood'

export interface CollectionDefinition {
  id: string
  label: string
  origin: CollectionOrigin
  selection: SidebarSelection
  presentation: CollectionPresentationConfig
  filter?: FilterGroup
  entry?: VaultEntry
  view?: ViewFile
}
