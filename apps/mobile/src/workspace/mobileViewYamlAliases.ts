import { isAlias, isNode, visit, type Alias, type Document, type Node } from 'yaml'

export class MobileViewYamlEditError extends Error {
  constructor(message = 'invalidMobileViewYaml') {
    super(message)
  }
}

class MobileViewSharedAliasError extends MobileViewYamlEditError {
  constructor() {
    super('mobileViewSharedAlias')
  }
}

type AliasBindings = ReadonlyMap<Alias, Node | undefined>

export type ViewYamlEdit = {
  document: Document
  originalAliases: AliasBindings
  changed: Set<Node>
  copiedFrom: Map<Node, Node>
}

export function createViewYamlEdit(document: Document, root: Node): ViewYamlEdit {
  return { document, originalAliases: aliasBindings(document), changed: new Set([root]), copiedFrom: new Map() }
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

export function requireStableViewAliases(edit: ViewYamlEdit) {
  if (!edit.originalAliases.size) return
  for (const [alias, target] of aliasBindings(edit.document)) {
    requireUnchangedAlias(edit, alias, target)
  }
}

function requireUnchangedAlias(edit: ViewYamlEdit, alias: Alias, target: Node | undefined) {
  if (target && edit.changed.has(target)) throw new MobileViewSharedAliasError()
  if (aliasWasRebound(edit, alias, target)) throw new MobileViewSharedAliasError()
}

function aliasWasRebound(edit: ViewYamlEdit, alias: Alias, target: Node | undefined) {
  const copiedAlias = edit.copiedFrom.get(alias)
  const original = isAlias(copiedAlias) ? copiedAlias : alias
  if (!edit.originalAliases.has(original)) return false
  const boundTarget = copiedAlias ? originalNode(edit, target) : target
  return edit.originalAliases.get(original) !== boundTarget
}

function originalNode(edit: ViewYamlEdit, node: Node | undefined) {
  return node && (edit.copiedFrom.get(node) ?? node)
}

export function originalAliasTarget(edit: ViewYamlEdit, alias: Alias) {
  const original = originalNode(edit, alias)
  return edit.originalAliases.get(isAlias(original) ? original : alias)
}

export function editableViewYamlNode(edit: ViewYamlEdit, node: unknown): unknown {
  if (!isAlias(node)) return node
  const source = originalAliasTarget(edit, node)
  if (!source) throw new MobileViewYamlEditError()
  if (edit.changed.has(source)) throw new MobileViewSharedAliasError()
  const copy = detachedNode(source)
  recordClonedNodes(edit, source, copy)
  return copy
}

function detachedNode(source: Node) {
  const copy = source.clone()
  if (!isNode(copy) || isAlias(copy)) throw new MobileViewYamlEditError()
  delete copy.anchor
  return copy
}

function recordClonedNodes(edit: ViewYamlEdit, source: Node, copy: Node) {
  // Keep the lexical origin of aliases inside the detached subtree.
  const sourceNodes: Node[] = []
  visit(source, { Node: (_key, node) => { sourceNodes.push(node) } })
  let index = 0
  visit(copy, {
    Node: (_key, node) => {
      const original = sourceNodes[index++]
      edit.copiedFrom.set(node, edit.copiedFrom.get(original) ?? original)
    },
  })
}

export function acyclicYamlValue(value: unknown, ancestors = new Set<object>()): unknown {
  if (!value || typeof value !== 'object') return value
  if (ancestors.has(value)) return null
  ancestors.add(value)
  const result = Array.isArray(value)
    ? value.map((child) => acyclicYamlValue(child, ancestors))
    : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, acyclicYamlValue(child, ancestors)]))
  ancestors.delete(value)
  return result
}
