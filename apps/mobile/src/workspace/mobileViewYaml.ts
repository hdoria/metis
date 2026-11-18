import { isAlias, isMap, isScalar, isSeq, parseDocument, type Document, type YAMLMap } from 'yaml'
import { getGroupMode, type FilterGroupEdit } from '../../../../src/utils/viewFilterDraft'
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
    ...(Object.hasOwn(value, 'presentation') ? { presentation: value.presentation } : {}),
  }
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
    throw new Error('invalidMobileViewYaml')
  }
  for (const field of fields) setYamlValue(document, map, field, next[field])
  if (replaceFilters || (filterPatch && !map.has('filters'))) {
    setYamlValue(document, map, 'filters', next.filters)
  } else if (filterPatch) {
    const filters = editableYamlNode(document, map.get('filters', true))
    if (!isMap(filters)) throw new Error('invalidMobileViewYaml')
    editFilterGroup(document, filters, getGroupMode(previous.filters), filterPatch)
    map.set('filters', filters)
  }
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
  return bom + document.toString({ lineWidth: 0 })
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

function editableYamlNode(document: Document, node: unknown): unknown {
  if (!isAlias(node)) return node
  const copy = node.resolve(document)?.clone()
  if (!copy) throw new Error('invalidMobileViewYaml')
  if (isMap(copy) || isSeq(copy) || isScalar(copy)) delete copy.anchor
  return copy
}

function editFilterGroup(document: Document, node: YAMLMap, mode: 'all' | 'any', patch: FilterGroupEdit) {
  const pair = node.items.find(({ key }) => isScalar(key) && key.value === mode)
  if (!pair || !isScalar(pair.key)) throw new Error('invalidMobileViewYaml')
  if (patch.mode) pair.key.value = patch.mode
  if (!patch.children) return

  const sequence = editableYamlNode(document, pair.value) ?? document.createNode([])
  if (!isSeq(sequence)) throw new Error('invalidMobileViewYaml')
  sequence.items = patch.children.map((child) => {
    if (child.kind === 'new') return document.createNode(child.node)

    const original = sequence.items[child.index]
    if (!child.edit) return original

    const edited = editableYamlNode(document, original)
    if (!isMap(edited)) throw new Error('invalidMobileViewYaml')
    if (child.edit.kind === 'group') {
      editFilterGroup(document, edited, edited.has('all') ? 'all' : 'any', child.edit.patch)
    } else {
      for (const [key, value] of Object.entries(child.edit.patch)) {
        setYamlValue(document, edited, key, key === 'regex' && value === null ? undefined : value)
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
  return { field, op: value.op, value: value.value, regex: value.regex === true }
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
