import { isAlias, isMap, isScalar, isSeq, type Document, type Pair, type YAMLMap } from 'yaml'
import type { FilterGroupEdit } from '../../../../src/utils/viewFilterDraft'
import { editableViewYamlNode, MobileViewYamlEditError, originalAliasTarget, type ViewYamlEdit } from './mobileViewYamlAliases'

type FilterChildEdit = NonNullable<FilterGroupEdit['children']>[number]

export function setViewYamlValue(document: Document, map: YAMLMap, key: string, value: unknown) {
  if (value === undefined) map.delete(key)
  else map.set(key, document.createNode(value))
}

export function requireViewYamlMap(node: unknown): YAMLMap {
  if (isMap(node)) return node
  throw new MobileViewYamlEditError()
}

export function editViewFilterGroup(edit: ViewYamlEdit, node: YAMLMap, patch: FilterGroupEdit) {
  edit.changed.add(node)
  const pair = requireModePair(edit, node)
  if (patch.mode) setGroupMode(edit, pair, patch.mode)
  if (patch.children) setGroupChildren(edit, pair, patch.children)
}

function requireModePair(edit: ViewYamlEdit, node: YAMLMap) {
  const pairs = node.items.filter(({ key }) => isModeKey(edit, key))
  if (pairs.length !== 1) throw new MobileViewYamlEditError()
  return pairs[0]
}

function isModeKey(edit: ViewYamlEdit, key: unknown) {
  const node = isAlias(key) ? originalAliasTarget(edit, key) : key
  return isScalar(node) && (node.value === 'all' || node.value === 'any')
}

function setGroupMode(edit: ViewYamlEdit, pair: Pair, mode: 'all' | 'any') {
  if (isScalar(pair.key)) {
    edit.changed.add(pair.key)
    pair.key.value = mode
  } else {
    pair.key = edit.document.createNode(mode)
  }
}

function setGroupChildren(edit: ViewYamlEdit, pair: Pair, children: FilterChildEdit[]) {
  const sequence = editableSequence(edit, pair.value)
  edit.changed.add(sequence)
  sequence.items = children.map((child) => patchChild(edit, sequence.items, child))
  pair.value = sequence
}

function editableSequence(edit: ViewYamlEdit, value: unknown) {
  const current = editableViewYamlNode(edit, value)
  const sequence = isEmptySequence(current) ? edit.document.createNode([]) : current
  if (!isSeq(sequence)) throw new MobileViewYamlEditError()
  return sequence
}

function isEmptySequence(node: unknown) {
  return node == null || (isScalar(node) && node.value === null)
}

function patchChild(edit: ViewYamlEdit, children: unknown[], child: FilterChildEdit) {
  if (child.kind === 'new') return edit.document.createNode(child.node)
  const original = children[child.index]
  if (!child.edit) return original
  const edited = requireViewYamlMap(editableViewYamlNode(edit, original))
  if (child.edit.kind === 'group') editViewFilterGroup(edit, edited, child.edit.patch)
  else patchCondition(edit, edited, child.edit.patch)
  return edited
}

function patchCondition(edit: ViewYamlEdit, node: YAMLMap, patch: object) {
  edit.changed.add(node)
  for (const [key, value] of Object.entries(patch)) {
    setViewYamlValue(edit.document, node, key, conditionValue(key, value))
  }
}

function conditionValue(key: string, value: unknown) {
  return key === 'regex' && value === null ? undefined : value
}
