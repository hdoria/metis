import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import matter from 'gray-matter'
import type { CardSnapshot, InspectKanbanCardsRequest, KanbanSource, MoveKanbanCardRequest } from '../../src/collections/kanbanTypes'
import type { ViewPresentationPatch } from '../../src/utils/viewSchema'

interface FileTarget { vaultPath: string; path: string }
interface ViewTarget { vaultPath: string; filename: string }
interface ClassifierArgs { path: string; filename?: string; vaultPath?: string; candidateVaultPath?: string }
interface SaveViewArgs extends ViewTarget {
  mutation: { kind: string; expectedRevision: string; patch: ViewPresentationPatch }
}

function revision(content: string) {
  return createHash('sha256').update(content).digest('hex')
}

function receipt(content: string) {
  return { content, revision: revision(content) }
}

export function fixtureViewData(content: string) {
  return matter('---\n' + content + '\n---\n').data
}

function requireChild({ root, file }: { root: string; file: string }) {
  if (!file.startsWith(root + path.sep)) throw new Error('ineligible')
  return file
}

function validateClassifiedName(args: ClassifierArgs) {
  if (args.candidateVaultPath && !args.filename) throw new Error('ineligible')
  if (args.filename && args.filename !== path.basename(args.filename)) throw new Error('ineligible')
}

class FixtureDisk {
  constructor(readonly roots: string[]) {}

  owner({ vaultPath }: Pick<FileTarget, 'vaultPath'>) {
    if (!this.roots.includes(vaultPath)) throw new Error('ineligible')
    return fs.realpathSync(vaultPath)
  }

  file(target: FileTarget) {
    const owner = this.owner(target)
    const physical = requireChild({ root: owner, file: fs.realpathSync(path.resolve(target.vaultPath, target.path)) })
    if (!fs.statSync(physical).isFile()) throw new Error('ineligible')
    return physical
  }

  views(target: Pick<FileTarget, 'vaultPath'>) {
    const owner = this.owner(target)
    const directory = path.join(owner, 'views')
    return fs.existsSync(directory) ? requireChild({ root: owner, file: fs.realpathSync(directory) }) : null
  }

  isView(args: ClassifierArgs) {
    validateClassifiedName(args)
    const owner = args.vaultPath ?? this.roots[0]
    const file = this.file({ path: args.path, vaultPath: args.candidateVaultPath ?? owner })
    if (path.dirname(file) !== this.views({ vaultPath: owner })) return false
    if (args.filename) return path.basename(file) === args.filename && args.filename.endsWith('.yml')
    return file.endsWith('.yml')
  }

  readView(target: ViewTarget) {
    const location = path.join(target.vaultPath, 'views', target.filename)
    if (!this.isView({ ...target, path: location })) throw new Error('ineligible')
    const content = fs.readFileSync(location, 'utf8')
    return { filename: target.filename, sourceVaultPath: target.vaultPath, revision: revision(content), definition: fixtureViewData(content) }
  }

  listViews({ vaultPath }: Pick<ViewTarget, 'vaultPath'>) {
    const directory = this.views({ vaultPath })
    if (!directory) return []
    return fs.readdirSync(directory).filter(name => name.endsWith('.yml')).map(filename => this.readView({ vaultPath, filename }))
  }

  saveView(target: SaveViewArgs) {
    const current = this.readView(target)
    const { mutation } = target
    if (mutation.kind !== 'presentation' || mutation.expectedRevision !== current.revision) throw new Error('stale')
    const { type, ...settings } = mutation.patch
    const presentation = { ...current.definition.presentation }
    if (type) presentation.type = type
    if (Object.keys(settings).length) presentation.kanban = { ...presentation.kanban, ...settings }
    const yaml = matter.stringify('', { ...current.definition, presentation }).replace(/^---\n/, '').replace(/---\n+$/, '')
    fs.writeFileSync(path.join(target.vaultPath, 'views', target.filename), yaml)
    return receipt(yaml)
  }

  saveObserved(args: FileTarget & { expectedRevision: string; content: string }) {
    const file = this.file({ ...args, vaultPath: args.vaultPath ?? this.roots[0] })
    if (revision(fs.readFileSync(file, 'utf8')) !== args.expectedRevision) throw new Error('stale')
    fs.writeFileSync(file, args.content)
  }
}

// Flat fixture scalars only. The Rust suite covers the complete YAML dialect and file locking.
function classifyScalar({ mode, value }: { mode: string | null; value: unknown }): KanbanSource {
  if (mode && !['status', 'text'].includes(mode)) return { kind: 'incompatible' }
  if (value === undefined) return { kind: 'missing' }
  if (value === null) return { kind: 'null' }
  if (typeof value !== 'string') return { kind: 'incompatible' }
  return { kind: value.trim() ? 'text' : 'blank', value }
}

function cardFailure(source: KanbanSource, file: string) {
  if (source.kind === 'incompatible') return 'ineligible'
  return fs.statSync(file).mode & 0o222 ? null : 'read_only'
}

function inspect(disk: FixtureDisk, request: InspectKanbanCardsRequest, note: string): CardSnapshot {
  const file = disk.file({ vaultPath: request.vaultPath, path: note })
  const content = fs.readFileSync(file, 'utf8')
  const fields = matter(content).data
  const key = request.property === 'status' && 'Status' in fields ? 'Status' : request.property
  const value: unknown = fields[key]
  const displayModeOverride = request.displayModeOverrides[key] ?? null
  const source = classifyScalar({ value, mode: displayModeOverride })
  const reason = cardFailure(source, file)
  return { path: note, vaultPath: request.vaultPath, revision: revision(content), source,
    sourceKey: value === undefined ? null : key, displayModeOverride, eligible: reason === null, reason,
    candidateTextKeys: Object.keys(fields).filter(key => ['Stage', 'Status', 'status'].includes(key) && typeof fields[key] === 'string') }
}

function validateMove(request: MoveKanbanCardRequest, current: CardSnapshot) {
  if (current.reason) throw new Error(current.reason)
  const expected = [request.expectedRevision, request.expectedSource, request.expectedDisplayModeOverride]
  const observed = [current.revision, current.source, current.displayModeOverride]
  if (JSON.stringify(expected) !== JSON.stringify(observed)) throw new Error('stale')
}

function move(disk: FixtureDisk, request: MoveKanbanCardRequest) {
  const current = inspect(disk, { ...request, paths: [request.path] }, request.path)
  validateMove(request, current)
  const file = disk.file(request)
  const original = fs.readFileSync(file, 'utf8')
  const prior = current.source.kind === 'text' ? current.source.value : null
  if (prior === request.destination) return { outcome: 'unchanged', ...receipt(original) }
  const key = current.sourceKey ?? request.property
  if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)) throw new Error('ineligible')
  const line = new RegExp('^' + key + ':.*\\n', 'm')
  const replacement = request.destination === null ? '' : key + ': ' + JSON.stringify(request.destination) + '\n'
  const content = current.sourceKey ? original.replace(line, () => replacement) : original.replace('---\n', '---\n' + replacement)
  fs.writeFileSync(file, content)
  return { outcome: 'written', ...receipt(content) }
}

export function fixtureKanbanCommands(roots: string[]) {
  const disk = new FixtureDisk(roots)
  return {
    list_views: disk.listViews.bind(disk),
    inspect_kanban_cards: (request: InspectKanbanCardsRequest) => request.paths.map(note => inspect(disk, request, note)),
    move_kanban_card: (request: MoveKanbanCardRequest) => move(disk, request),
    save_view_cmd: disk.saveView.bind(disk),
    is_saved_view_file: disk.isView.bind(disk),
    save_observed_fixture_content: disk.saveObserved.bind(disk),
  }
}
