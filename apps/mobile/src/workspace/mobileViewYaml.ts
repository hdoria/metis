import { parseDocument, type Document, type ScalarTag, type Tags, type YAMLMap } from 'yaml'
import type { FilterGroupEdit } from '../../../../src/utils/viewFilterDraft'
import { acyclicYamlValue, createViewYamlEdit, editableViewYamlNode, MobileViewYamlEditError, requireStableViewAliases, type ViewYamlEdit } from './mobileViewYamlAliases'
import { editViewFilterGroup, requireViewYamlMap, setViewYamlValue } from './mobileViewYamlFilters'

export { MobileViewYamlEditError } from './mobileViewYamlAliases'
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
    if (hasYamlDiagnostics(document)) return null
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

const editableViewFields = ['name', 'color', 'icon', 'sort', 'order', 'listPropertiesDisplay'] as const

export function editMobileViewYaml(
  source: string,
  previous: MobileViewDefinition,
  next: MobileViewDefinition,
  filterPatch?: FilterGroupEdit,
): string {
  const fields = editableViewFields.filter((key) => !sameYamlValue(previous[key], next[key]))
  const filtersChanged = previous.filters !== next.filters || filterPatch !== undefined
  if (!fields.length && !filtersChanged) return source

  const document = parseViewYamlForEdit(source)
  const map = requireViewYamlMap(document.contents)
  const edit = createViewYamlEdit(document, map)
  for (const field of fields) setViewYamlValue(document, map, field, next[field])
  if (filtersChanged) patchYamlFilters(edit, map, next.filters, filterPatch)
  requireStableViewAliases(edit)
  return renderViewYaml(document, source)
}

function parseViewYamlForEdit(source: string) {
  if (source.length > maxSourceLength) throw new MobileViewYamlEditError()
  const document = parseDocument(source, {
    ...documentOptions, intAsBigInt: true,
    customTags: tags => tags.map(preserveNumericSource),
  })
  if (hasYamlDiagnostics(document)) throw new MobileViewYamlEditError()
  return document
}

function preserveNumericSource(tag: Tags[number]): Tags[number] {
  if (typeof tag === 'string' || tag.collection || !tag.stringify) return tag
  if (!['tag:yaml.org,2002:float', 'tag:yaml.org,2002:int'].includes(tag.tag)) return tag
  return { ...tag, stringify: numericStringifier(tag.stringify) }
}

type StringifyScalar = NonNullable<ScalarTag['stringify']>

function numericStringifier(stringify: StringifyScalar): StringifyScalar {
  // Parsed nodes carry their original token. Edits create a fresh node.
  return (node, ...args) => {
    if (node.source === undefined) return stringify(node, ...args)
    // An explicit numeric tag can apply to quoted text. Keep that source a scalar.
    return node.tag ? JSON.stringify(node.source) : node.source
  }
}

function hasYamlDiagnostics(document: Document) {
  return document.errors.length > 0 || document.warnings.length > 0
}

function patchYamlFilters(edit: ViewYamlEdit, map: YAMLMap, filters: MobileViewFilterGroup, patch?: FilterGroupEdit) {
  if (!patch || !map.has('filters')) {
    setViewYamlValue(edit.document, map, 'filters', filters)
    return
  }
  const group = requireViewYamlMap(editableViewYamlNode(edit, map.get('filters', true)))
  editViewFilterGroup(edit, group, patch)
  map.set('filters', group)
}

function renderViewYaml(document: Document, source: string) {
  try {
    const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
    return bom + document.toString({ lineWidth: 0 })
  } catch {
    throw new MobileViewYamlEditError()
  }
}

function sameYamlValue(previous: unknown, next: unknown): boolean {
  if (Object.is(previous, next)) return true
  if (!Array.isArray(previous) || !Array.isArray(next)) return false
  return sameYamlList(previous, next)
}

function sameYamlList(previous: unknown[], next: unknown[]) {
  return previous.length === next.length && previous.every((value, index) => value === next[index])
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
