import type { FilterCondition, FilterGroup, FilterNode } from './viewSchema'

type FilterMode = 'all' | 'any'
type ConditionEdit = Partial<Pick<FilterCondition, 'field' | 'op' | 'value'>> & { regex?: boolean | null }
type FilterNodeEdit = { kind: 'group'; patch: FilterGroupEdit } | { kind: 'condition'; patch: ConditionEdit }
type FilterChildEdit = { kind: 'existing'; index: number; edit?: FilterNodeEdit } | { kind: 'new'; node: FilterNode }

export interface FilterGroupEdit {
  mode?: FilterMode
  children?: FilterChildEdit[]
}

// The source reference belongs to this dialog draft and is omitted by JSON serialization.
const filterSource = Symbol('filterSource')
type DraftNode = FilterNode & { [filterSource]?: FilterNode | null }

export function isFilterGroup(node: FilterNode): node is FilterGroup {
  return 'all' in node || 'any' in node
}

export function getGroupMode(group: FilterGroup): FilterMode {
  return 'all' in group ? 'all' : 'any'
}

export function getGroupChildren(group: FilterGroup): FilterNode[] {
  return 'all' in group ? group.all : group.any
}

export function setGroupChildren(group: FilterGroup, mode: FilterMode, children: FilterNode[]): FilterGroup {
  const updated: Partial<Record<FilterMode, FilterNode[]>> = { ...group, [mode]: children }
  delete updated[mode === 'all' ? 'any' : 'all']
  return updated as FilterGroup
}

export function newFilterDraftChild(parent: FilterGroup, node: FilterNode): FilterNode {
  if ((parent as DraftNode)[filterSource] === undefined) return node
  return Object.assign(node, { [filterSource]: null })
}

export function plainFilterDraft(group: FilterGroup): FilterGroup {
  return (group as DraftNode)[filterSource] === undefined
    ? group
    : JSON.parse(JSON.stringify(group)) as FilterGroup
}

function draftFilterNode(node: FilterNode): FilterNode {
  if (isFilterGroup(node)) return createFilterDraft(node)
  const value = typeof node.value === 'object' && node.value !== null
    ? JSON.parse(JSON.stringify(node.value)) as unknown
    : node.value
  return { ...node, value, [filterSource]: node } as DraftNode
}

export function createFilterDraft(group: FilterGroup): FilterGroup {
  const draft = setGroupChildren(group, getGroupMode(group), getGroupChildren(group).map(draftFilterNode))
  return Object.assign(draft, { [filterSource]: group })
}

function conditionEdit(before: FilterCondition, after: FilterCondition): ConditionEdit | undefined {
  const patch: ConditionEdit = {}
  if (after.field !== before.field) patch.field = after.field
  if (after.op !== before.op) patch.op = after.op
  if (after.regex !== before.regex) patch.regex = after.regex ?? null
  if (JSON.stringify(after.value) !== JSON.stringify(before.value)) patch.value = after.value ?? null
  return Object.keys(patch).length ? patch : undefined
}

function editFilterNode(before: FilterNode, after: FilterNode): FilterNodeEdit | undefined {
  if (isFilterGroup(before) && isFilterGroup(after)) {
    const patch = buildFilterGroupEdit(before, after)
    return patch ? { kind: 'group', patch } : undefined
  }
  if (isFilterGroup(before) || isFilterGroup(after)) throw new Error('ambiguous_filters')
  const patch = conditionEdit(before, after)
  return patch ? { kind: 'condition', patch } : undefined
}

function draftChildrenEdit(original: FilterNode[], current: FilterNode[]): FilterChildEdit[] {
  const seen = new Set<number>()
  return current.map((node) => {
    const source = (node as DraftNode)[filterSource]
    if (source === null) return { kind: 'new', node }
    if (source === undefined) throw new Error('ambiguous_filters')
    const index = original.indexOf(source)
    if (index === -1 || seen.has(index)) throw new Error('ambiguous_filters')
    seen.add(index)
    const edit = editFilterNode(source, node)
    return edit ? { kind: 'existing', index, edit } : { kind: 'existing', index }
  })
}

function retainsFilterChild(child: FilterChildEdit, index: number): boolean {
  return child.kind === 'existing' && child.index === index && child.edit === undefined
}

export function buildFilterGroupEdit(original: FilterGroup, draft: FilterGroup): FilterGroupEdit | undefined {
  if (draft === original) return undefined
  if ((draft as DraftNode)[filterSource] !== original) throw new Error('ambiguous_filters')
  const previousChildren = getGroupChildren(original)
  const children = draftChildrenEdit(previousChildren, getGroupChildren(draft))
  const patch: FilterGroupEdit = {}
  const mode = getGroupMode(draft)
  if (mode !== getGroupMode(original)) patch.mode = mode
  if (children.length !== previousChildren.length || !children.every(retainsFilterChild)) patch.children = children
  return Object.keys(patch).length ? patch : undefined
}
