import type { PropertyDisplayMode } from '../utils/propertyTypes'

/** Exact physical property names, loaded for the UI root passed in this request. */
export type KanbanDisplayModeOverrides = Record<string, PropertyDisplayMode>

export type KanbanSource =
  | { kind: 'missing' }
  | { kind: 'null' }
  | { kind: 'blank'; value: string }
  | { kind: 'text'; value: string }
  | { kind: 'incompatible' }

export type KanbanFailure =
  | 'stale' | 'missing' | 'git_conflict' | 'busy'
  | 'read_only' | 'ineligible' | 'unavailable' | 'io'

export interface CardSnapshot {
  path: string
  vaultPath: string
  revision: string | null
  candidateTextKeys: string[]
  source: KanbanSource
  sourceKey: string | null
  displayModeOverride: PropertyDisplayMode | null
  eligible: boolean
  reason: KanbanFailure | null
}

interface KanbanPolicyRequest {
  vaultPath: string
  property: string
  displayModeOverrides: KanbanDisplayModeOverrides
}

export interface InspectKanbanCardsRequest extends KanbanPolicyRequest {
  paths: string[]
}

export interface MoveKanbanCardRequest extends KanbanPolicyRequest {
  path: string
  expectedRevision: string
  expectedSource: KanbanSource
  expectedDisplayModeOverride: PropertyDisplayMode | null
  destination: string | null
}

export interface MoveKanbanCardResult {
  outcome: 'written' | 'unchanged'
  revision: string
  content: string
}
