import { parse } from 'yaml'
import { createFilterDraft, buildFilterGroupEdit, newFilterDraftChild, setGroupChildren } from '../../../../src/utils/viewFilterDraft'
import { applyWorkspaceEditToWritableSnapshot } from '../screens/tabletWorkspacePersistence'
import { applyMobileWorkspaceEditWithWrites } from './mobileWorkspaceEditing'
import { portableViewYaml, requiredView } from './mobileSavedViewsTestFixtures'
import { describe, expect, it } from 'vitest'
import { workspaceScenarioForId } from '../fixtures/workspaceFixtures'
import { evaluateMobileSavedView, parseMobileSavedViewFile } from './mobileSavedViews'
import { mobileKanbanPresentation } from './mobileKanbanModel'

describe('desktop YAML view interoperability', () => {
  it('preserves the Kanban presentation for a saved view', () => {
    const view = parseMobileSavedViewFile({
      relativePath: 'views/projects.yml',
      content: 'presentation:\n  type: kanban\n  groupBy: status\n  properties:\n    - priority\n  columnOrder:\n    - Active\n',
    }, 0)
    expect(view?.definition.presentation).toMatchObject({
      type: 'kanban',
      groupBy: 'status',
      properties: ['priority'],
      columnOrder: ['Active'],
    })
  })

  it('shares all common presentation fields with collection layout parsing', () => {
    const view = parseMobileSavedViewFile({
      relativePath: 'views/board.yml',
      content: 'presentation: { type: kanban, groupBy: status, properties: [priority], columnOrder: [Done], collapsedColumns: [Todo], hiddenColumns: [Archived] }\n',
    }, 0)
    expect(mobileKanbanPresentation(view?.definition.presentation)).toEqual({
      type: 'kanban',
      groupBy: 'status',
      properties: ['priority'],
      columnOrder: ['Done'],
      collapsedColumns: ['Todo'],
      hiddenColumns: ['Archived'],
    })
  })

  it.each([
    'filters:\n  all:\n  - field: type\n    op: equals\n    value: Essay\n',
    'filters: { all: [{ field: type, op: equals, value: Essay }] }\n',
    'filters:\n    all:\n        - field: type\n          op: equals\n          value: Essay\n',
  ])('evaluates valid YAML regardless of indentation and flow style', (filters) => {
    const notes = workspaceScenarioForId('default').notes
    const view = parseMobileSavedViewFile({ relativePath: 'views/essays.yml', content: `name: Essays\n${filters}` }, 0)
    expect(view).not.toBeNull()
    if (!view) throw new Error('Expected a valid saved view')
    expect(evaluateMobileSavedView(view, notes).map((note) => note.id))
      .toEqual(notes.filter((note) => note.type === 'Essay').map((note) => note.id))
  })

  it('retains unknown YAML values when saving a desktop View under a new name', () => {
    const source = portableViewYaml('kanban-extras.yml')
    const view = requiredView(parseMobileSavedViewFile({ content: source, relativePath: 'views/projects.yml' }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const update = applyMobileWorkspaceEditWithWrites(snapshot, {
      type: 'updateView',
      viewId: view.id,
      definition: { ...view.definition, name: 'New name' },
    })
    const write = update.writes.find((candidate) => candidate.kind === 'saveView')
    expect(write && parse(write.content)).toEqual({ ...parse(source), name: 'New name' })
  })

  it('preserves a quoted explicitly typed decimal through a rename', () => {
    const source = "name: Projects\nfilters: { all: [] }\nfuture: !!float '1.234567890123456789'\n"
    const view = requiredView(parseMobileSavedViewFile({ content: source, relativePath: 'views/projects.yml' }, 0))
    const update = applyMobileWorkspaceEditWithWrites({ ...workspaceScenarioForId('default'), views: [view] }, {
      type: 'updateView', viewId: view.id, definition: { ...view.definition, name: 'Renamed' },
    })
    const write = update.writes.find(item => item.kind === 'saveView')
    expect(write?.content).toContain('!!float "1.234567890123456789"')
  })

  it.each([
    'filters: { all: null }',
    'filters:\n  all:',
    'mode: &mode all\nfilters: { *mode : [] }',
  ])('adds the first filter to an accepted empty YAML group', (filters) => {
    const content = `name: Projects\n${filters}\n`
    const view = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/projects.yml' }, 0))
    const original = view.definition.filters
    const draft = createFilterDraft(original)
    const condition = { field: 'status', op: 'equals' as const, value: 'Todo' }
    const edited = setGroupChildren(draft, 'all', [newFilterDraftChild(draft, { ...condition })])
    const result = applyWorkspaceEditToWritableSnapshot({ ...workspaceScenarioForId('default'), views: [view] }, {
      type: 'updateView', viewId: view.id, base: view,
      definition: { ...view.definition, filters: edited },
      filterPatch: buildFilterGroupEdit(original, edited),
    })
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')
    expect(write && parse(write.content).filters).toEqual({ all: [condition] })
  })

  it('reports a save failure if a proposed output exceeds the accepted YAML limit', () => {
    const content = 'name: Projects\n'
    const view = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/projects.yml' }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const result = applyWorkspaceEditToWritableSnapshot(snapshot, {
      type: 'updateView', viewId: view.id, definition: { ...view.definition, name: 'x'.repeat(262_144) },
    })
    expect(result.writes).toEqual([])
    expect(result.snapshot.views).toBe(snapshot.views)
    expect(result.snapshot.sync.kind).toBe('writeFailed')
  })

  it.each([
    'filters: [',
    'filters: { all: [{ field: type, op: unknown, value: Essay }] }',
    'filters: { all: [{ op: equals, value: Essay }] }',
    'filters: { unsupported: [] }',
  ])('never converts malformed filters into an all-notes view', (filters) => {
    expect(parseMobileSavedViewFile({ relativePath: 'views/broken.yml', content: filters }, 0)).toBeNull()
  })
})
