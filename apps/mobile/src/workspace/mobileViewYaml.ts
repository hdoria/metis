import { isAlias, isMap, isNode, isScalar, isSeq, parseDocument, visit, type Alias, type Document, type Node, type YAMLMap } from 'yaml'
import type { FilterGroupEdit } from '../../../../src/utils/viewFilterDraft'
import type { MobileViewDefinition, MobileViewFilterGroup, MobileViewFilterNode, MobileViewFilterOp } from './mobileWorkspaceModel'

const filterOps = new Set<string>([
  'equals', 'not_equals', 'contains', 'not_contains', 'any_of', 'none_of',
  'is_empty', 'is_not_empty', 'before', 'after',
])

const documentOptions = { schema: 'core', prettyErrors: false, strict: true } as const
const maxSourceLength = 262_144
const maxAliasCount = 32

export function parseMobileViewDefinition(content: string, fallbackName: string): MobileViewDefinition | null {
  if (content.length > maxSourceLength) return null
  try {
    const document = parseDocument(content, documentOptions)
    if (document.errors.length || document.warnings.length) return null
    const value: unknown = document.toJS({ maxAliasCount })
    return viewDefinition(value, fallbackName)
  } catch {
    return null
  }
}

function viewDefinition(value: unknown, fallbackName: string): MobileViewDefinition | null {
  if (!isRecord(value)) return null
  const filters = Object.hasOwn(value, 'filters') ? filterGroup(value.filters, 0) : { all: [] }
  if (!filters) return null
  return {
    name: optionalText(value.name) ?? fallbackName,
    color: optionalText(value.color),
    icon: optionalText(value.icon),
    sort: optionalText(value.sort),
    order: finiteNumber(value.order),
    listPropertiesDisplay: textList(value.listPropertiesDisplay),
    filters,
    ...(Object.hasOwn(value, 'presentation') ? { presentation: acyclicYamlValue(value.presentation) } : {}),
  }
}

export class MobileViewYamlEditError extends Error {
  constructor(message = 'invalidMobileViewYaml') {
    super(message)
  }
}

export class MobileViewSharedAliasError extends MobileViewYamlEditError {
  constructor() {
    super('mobileViewSharedAlias')
  }
}

type AliasBindings = ReadonlyMap<Alias, Node | undefined>

type ViewYamlEdit = {
  document: Document
  originalAliases: AliasBindings
  changed: Set<Node>
  copiedFrom: Map<Node, Node>
}

const editableViewFields = ['name', 'color', 'icon', 'sort', 'order', 'listPropertiesDisplay'] as const

export function editMobileViewYaml(
  source: string,
  previous: MobileViewDefinition,
  next: MobileViewDefinition,
  filterPatch?: FilterGroupEdit,
): string {
  const fields = editableViewFields.filter((key) => !sameYamlValue(previous[key], next[key]))
  const replaceFilters = !filterPatch && previous.filters !== next.filters
  if (!fields.length && !filterPatch && !replaceFilters) return source

  // Keep exact integer scalars in the YAML tree even though the UI uses numbers.
  const document = parseDocument(source, { ...documentOptions, intAsBigInt: true })
  const map: unknown = document.contents
  if (source.length > maxSourceLength || !isMap(map) || document.errors.length || document.warnings.length) {
    throw new MobileViewYamlEditError()
  }
  const edit: ViewYamlEdit = {
    document,
    originalAliases: aliasBindings(document),
    changed: new Set([map]),
    copiedFrom: new Map(),
  }
  for (const field of fields) setYamlValue(document, map, field, next[field])
  if (replaceFilters || (filterPatch && !map.has('filters'))) {
    setYamlValue(document, map, 'filters', next.filters)
  } else if (filterPatch) {
    const filters = editableYamlNode(edit, map.get('filters', true))
    if (!isMap(filters)) throw new MobileViewYamlEditError()
    editFilterGroup(edit, filters, filterPatch)
    map.set('filters', filters)
  }
  if (edit.originalAliases.size) requireStableAliases(edit)
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
  try {
    return bom + document.toString({ lineWidth: 0 })
  } catch {
    throw new MobileViewYamlEditError()
  }
}

// YAML aliases bind to the nearest preceding anchor, even when a name is reused.
function aliasBindings(document: Document) {
  const anchors = new Map<string, Node>()
  const bindings = new Map<Alias, Node | undefined>()
  visit(document, {
    Node: (_key, node) => {
      if (isAlias(node)) bindings.set(node, anchors.get(node.source))
      else if (node.anchor) anchors.set(node.anchor, node)
    },
  })
  return bindings
}

function requireStableAliases(edit: ViewYamlEdit) {
  for (const [alias, target] of aliasBindings(edit.document)) {
    if (target && edit.changed.has(target)) throw new MobileViewSharedAliasError()
    const copiedAlias = edit.copiedFrom.get(alias)
    const originalAlias = isAlias(copiedAlias) ? copiedAlias : alias
    const originalTarget = copiedAlias && target ? edit.copiedFrom.get(target) ?? target : target
    if (edit.originalAliases.has(originalAlias) && edit.originalAliases.get(originalAlias) !== originalTarget) {
      throw new MobileViewSharedAliasError()
    }
  }
}

function setYamlValue(document: Document, map: YAMLMap, key: string, value: unknown) {
  if (value === undefined) map.delete(key)
  else map.set(key, document.createNode(value))
}

function sameYamlValue(previous: unknown, next: unknown): boolean {
  if (Object.is(previous, next)) return true
  return Array.isArray(previous) && Array.isArray(next) &&
    previous.length === next.length && previous.every((value, index) => value === next[index])
}

function editableYamlNode(edit: ViewYamlEdit, node: unknown): unknown {
  if (!isAlias(node)) return node
  const source = originalAliasTarget(edit, node)
  if (source && edit.changed.has(source)) throw new MobileViewSharedAliasError()
  const copy = source?.clone()
  if (!source || !isNode(copy) || isAlias(copy)) throw new MobileViewYamlEditError()
  delete copy.anchor

  // A detached occurrence keeps the meaning of aliases inside the copied subtree.
  const sourceNodes: Node[] = []
  visit(source, { Node: (_key, child) => { sourceNodes.push(child) } })
  let index = 0
  visit(copy, {
    Node: (_key, child) => {
      const original = sourceNodes[index++]
      edit.copiedFrom.set(child, edit.copiedFrom.get(original) ?? original)
    },
  })
  return copy
}

function originalAliasTarget(edit: ViewYamlEdit, alias: Alias) {
  const copiedAlias = edit.copiedFrom.get(alias)
  return edit.originalAliases.get(isAlias(copiedAlias) ? copiedAlias : alias)
}

function isModeKey(edit: ViewYamlEdit, key: unknown) {
  const node = isAlias(key) ? originalAliasTarget(edit, key) : key
  return isScalar(node) && (node.value === 'all' || node.value === 'any')
}

function editFilterGroup(edit: ViewYamlEdit, node: YAMLMap, patch: FilterGroupEdit) {
  edit.changed.add(node)
  const pair = node.items.find(({ key }) => isModeKey(edit, key))
  if (!pair) throw new MobileViewYamlEditError()
  if (patch.mode) {
    if (isScalar(pair.key)) {
      edit.changed.add(pair.key)
      pair.key.value = patch.mode
    } else {
      pair.key = edit.document.createNode(patch.mode)
    }
  }
  if (!patch.children) return

  const current = editableYamlNode(edit, pair.value)
  const sequence = current == null || (isScalar(current) && current.value === null)
    ? edit.document.createNode([])
    : current
  if (!isSeq(sequence)) throw new MobileViewYamlEditError()
  edit.changed.add(sequence)
  sequence.items = patch.children.map((child) => {
    if (child.kind === 'new') return edit.document.createNode(child.node)

    const original = sequence.items[child.index]
    if (!child.edit) return original

    const edited = editableYamlNode(edit, original)
    if (!isMap(edited)) throw new MobileViewYamlEditError()
    if (child.edit.kind === 'group') {
      editFilterGroup(edit, edited, child.edit.patch)
    } else {
      edit.changed.add(edited)
      for (const [key, value] of Object.entries(child.edit.patch)) {
        setYamlValue(edit.document, edited, key, key === 'regex' && value === null ? undefined : value)
      }
    }
    return edited
  })
  pair.value = sequence
}

function filterGroup(value: unknown, depth: number): MobileViewFilterGroup | null {
  if (!isRecord(value) || depth > 32) return null
  const kind = filterGroupKind(value)
  if (!kind) return null
  const nodes = filterNodes(value[kind] ?? [], depth + 1)
  if (!nodes) return null
  return kind === 'all' ? { all: nodes } : { any: nodes }
}

function filterGroupKind(value: Record<string, unknown>) {
  if (Object.hasOwn(value, 'all') === Object.hasOwn(value, 'any')) return null
  return Object.hasOwn(value, 'all') ? 'all' : 'any'
}

function filterNodes(value: unknown, depth: number): MobileViewFilterNode[] | null {
  if (!Array.isArray(value)) return null
  const nodes: MobileViewFilterNode[] = []
  for (const item of value) {
    const node = filterNode(item, depth)
    if (!node) return null
    nodes.push(node)
  }
  return nodes
}

function filterNode(value: unknown, depth: number): MobileViewFilterNode | null {
  if (!isRecord(value)) return null
  if (Object.hasOwn(value, 'all') || Object.hasOwn(value, 'any')) return filterGroup(value, depth)
  const field = optionalText(value.field)
  if (!field || !isFilterOp(value.op)) return null
  return { field, op: value.op, value: acyclicYamlValue(value.value), regex: value.regex === true }
}

function acyclicYamlValue(value: unknown, ancestors = new Set<object>()): unknown {
  if (!value || typeof value !== 'object') return value
  if (ancestors.has(value)) return null
  ancestors.add(value)
  const result = Array.isArray(value)
    ? value.map((child) => acyclicYamlValue(child, ancestors))
    : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, acyclicYamlValue(child, ancestors)]))
  ancestors.delete(value)
  return result
}

function isFilterOp(value: unknown): value is MobileViewFilterOp {
  return typeof value === 'string' && filterOps.has(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function textList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.map(String)
}
