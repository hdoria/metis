import { parse } from 'yaml'
import { workspaceScenarioForId } from '../fixtures/workspaceFixtures'
import { parseMobileSavedViewFile } from '../workspace/mobileSavedViews'
import { portableViewYaml, requiredView } from '../workspace/mobileSavedViewsTestFixtures'
import { applyMobileWorkspaceEditWithWrites } from '../workspace/mobileWorkspaceEditing'
import { openViewActions } from './tabletWorkspaceActionOpeners'
import { emptyReadOnlyForm } from './tabletWorkspaceActionForms'
import { applyWorkspaceEditToWritableSnapshot } from './tabletWorkspacePersistence'
import { describe, expect, it, vi } from 'vitest'
import { requiredFixture } from '../fixtures/requiredFixture'
import { workspaceScenarios } from '../fixtures/workspaceFixtures'
import type { MobileViewFilterGroup } from '../workspace/mobileWorkspaceModel'
import {
  viewDefinitionCreateEdit,
  viewDefinitionSaveEdit,
} from './tabletWorkspaceViewDefinitionSave'

vi.mock('expo-clipboard', () => ({ setStringAsync: async () => true }))

describe('tablet workspace view definition save', () => {
  it('creates saved-view metadata, filters, display columns, and sort as a desktop create edit', () => {
    const filters: MobileViewFilterGroup = {
      all: [
        { field: 'type', op: 'equals', value: 'Procedure' },
        { field: 'status', op: 'equals', value: 'Active' },
      ],
    }
    const edit = viewDefinitionCreateEdit({
      viewDisplayProperties: ['belongs_to', 'tags', 'belongs_to'],
      viewFilters: filters,
      viewIcon: 'view',
      viewName: '  Active Procedures  ',
      viewSort: 'modified:desc',
      viewTone: 'purple',
    })

    expect(edit).toEqual({
      definition: {
        color: 'purple',
        filters,
        icon: 'view',
        listPropertiesDisplay: ['belongs_to', 'tags'],
        name: 'Active Procedures',
        sort: 'modified:desc',
      },
      type: 'createView',
    })
    expect(edit?.definition.filters).not.toBe(filters)
  })

  it('saves edited saved-view metadata, filters, display columns, and sort as a desktop update edit', () => {
    const views = workspaceScenarios.default.views ?? []
    const filters: MobileViewFilterGroup = {
      all: [
        { field: 'type', op: 'equals', value: 'Essay' },
        { field: 'tags', op: 'any_of', value: ['Design', 'AI'] },
      ],
    }
    const edit = viewDefinitionSaveEdit({
      viewDisplayProperties: ['Status', 'Priority', 'Status', ''],
      viewFilters: filters,
      viewIcon: 'tag',
      viewName: '  Active Essays  ',
      viewSort: 'property:Priority:asc',
      viewTone: 'green',
    }, 'view-active-procedures', views)

    expect(edit).toEqual({
      definition: {
        ...requiredFixture(views[0]).definition,
        color: 'green',
        filters,
        icon: 'tag',
        listPropertiesDisplay: ['Status', 'Priority'],
        name: 'Active Essays',
        sort: 'property:Priority:asc',
      },
      type: 'updateView',
      viewId: 'view-active-procedures',
    })
    expect(edit?.definition.filters).not.toBe(filters)
    const savedEdit = requiredFixture(edit)
    if ('all' in savedEdit.definition.filters && 'all' in filters) {
      const editedTagFilter = savedEdit.definition.filters.all[1]
      const originalTagFilter = filters.all[1]
      if (!('value' in editedTagFilter) || !('value' in originalTagFilter)) {
        throw new Error('Expected condition filters')
      }
      expect(editedTagFilter.value).not.toBe(originalTagFilter.value)
    } else {
      throw new Error('Expected all-filter saved-view edit')
    }
  })

  it('preserves desktop saved-view icon keys that mobile renders with a fallback glyph', () => {
    const [view] = workspaceScenarios.default.views ?? []
    const views = view
      ? [{ ...view, definition: { ...view.definition, icon: 'rocket' } }]
      : []

    const edit = viewDefinitionSaveEdit({
      viewDisplayProperties: [],
      viewFilters: { all: [] },
      viewIcon: 'rocket',
      viewName: 'Rocket View',
      viewSort: '',
      viewTone: null,
    }, 'view-active-procedures', views)

    expect(edit?.definition.icon).toBe('rocket')
  })

  it('preserves desktop saved-view colors outside the mobile swatch shortcuts', () => {
    const [view] = workspaceScenarios.default.views ?? []
    const views = view
      ? [{ ...view, definition: { ...view.definition, color: 'cyan' } }]
      : []

    const edit = viewDefinitionSaveEdit({
      viewDisplayProperties: [],
      viewFilters: { all: [] },
      viewIcon: 'view',
      viewName: 'Custom Color View',
      viewSort: '',
      viewTone: 'cyan',
    }, 'view-active-procedures', views)

    expect(edit?.definition.color).toBe('cyan')
  })

  it('normalizes saved-view filter value shapes before writing desktop YAML edits', () => {
    const filters: MobileViewFilterGroup = {
      all: [
        { field: 'tags', op: 'is_empty', regex: true, value: 'Design' },
        { field: 'tags', op: 'any_of', regex: true, value: 'Design, AI' },
        { field: 'tags', op: 'equals', regex: true, value: ['Design', 'AI, UX'] },
        {
          any: [
            { field: 'status', op: 'is_not_empty', value: 'Draft' },
            { field: 'type', op: 'none_of', value: ['Type'] },
          ],
        },
      ],
    }

    expect(viewDefinitionCreateEdit({
      viewDisplayProperties: [],
      viewFilters: filters,
      viewIcon: '',
      viewName: 'Filter parity',
      viewSort: '',
      viewTone: null,
    })).toMatchObject({
      definition: {
        filters: {
          all: [
            { field: 'tags', op: 'is_empty' },
            { field: 'tags', op: 'any_of', value: ['Design', 'AI'] },
            { field: 'tags', op: 'equals', regex: true, value: 'Design, "AI, UX"' },
            {
              any: [
                { field: 'status', op: 'is_not_empty' },
                { field: 'type', op: 'none_of', value: ['Type'] },
              ],
            },
          ],
        },
      },
    })
  })

  it('edits duplicate filter fields in place while preserving their metadata and the exact untouched integer', () => {
    const relativePath = 'views/projects.yml'
    const view = requiredView(parseMobileSavedViewFile({
      content: portableViewYaml('filter-origin-edit.yml'),
      relativePath,
    }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const form = { ...emptyReadOnlyForm }
    openViewActions({
      snapshot,
      selection: { id: view.id, label: 'Projects', sectionId: 'views' },
      setOpenAction: () => {},
      updateReadOnlyForm: (key, value) => { form[key] = value },
    })
    const filters = form.viewFilters
    if (!('all' in filters)) throw new Error('Expected all filters')
    const [id, first, second] = filters.all
    form.viewFilters = { ...filters, all: [id, { ...first, value: 'Done' }, { ...second, value: 'Todo' }] }
    const edit = requiredFixture(viewDefinitionSaveEdit(form, view.id, [view]))
    const result = applyMobileWorkspaceEditWithWrites(snapshot, edit)
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')

    expect(write && parse(write.content, { intAsBigInt: true })).toEqual({
      name: 'Projects',
      filters: {
        all: [
          { field: 'id', op: 'equals', value: 9007199254740993n },
          { field: 'status', op: 'equals', value: 'Done', extra: 'first' },
          { field: 'status', op: 'equals', value: 'Todo', extra: 'second' },
        ],
      },
    })
  })

  it('leaves loaded metadata intact when the tablet editor changes only color', () => {
    const view = requiredView(parseMobileSavedViewFile({
      content: "name: ' Projects '\nicon: ' star '\nsort: ' modified:desc '\nlistPropertiesDisplay: [Status, Status]\n",
      relativePath: 'views/projects.yml',
    }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const form = { ...emptyReadOnlyForm }
    openViewActions({
      snapshot,
      selection: { id: view.id, label: view.definition.name, sectionId: 'views' },
      setOpenAction: () => {},
      updateReadOnlyForm: (key, value) => { form[key] = value },
    })
    form.viewTone = 'blue'
    const edit = requiredFixture(viewDefinitionSaveEdit(form, view.id, [view]))
    const result = applyMobileWorkspaceEditWithWrites(snapshot, edit)
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')

    expect(write && parse(write.content)).toEqual({
      name: ' Projects ',
      icon: ' star ',
      color: 'blue',
      sort: ' modified:desc ',
      listPropertiesDisplay: ['Status', 'Status'],
    })
  })

  it('updates one alias-backed filter while preserving the source and its other alias', () => {
    const content = 'name: Projects\nshared: &condition { field: status, op: equals, value: Todo, extra: keep }\nfilters: { all: [*condition, *condition] }\n'
    const view = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/projects.yml' }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const form = { ...emptyReadOnlyForm }
    openViewActions({
      snapshot,
      selection: { id: view.id, label: view.definition.name, sectionId: 'views' },
      setOpenAction: () => {},
      updateReadOnlyForm: (key, value) => { form[key] = value },
    })
    const filters = form.viewFilters
    if (!('all' in filters)) throw new Error('Expected all filters')
    const [first, second] = filters.all
    form.viewFilters = { ...filters, all: [{ ...first, value: 'Done' }, second] }
    const edit = requiredFixture(viewDefinitionSaveEdit(form, view.id, [view]))
    const result = applyMobileWorkspaceEditWithWrites(snapshot, edit)
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')

    const unchanged = { field: 'status', op: 'equals', value: 'Todo', extra: 'keep' }
    expect(write && parse(write.content)).toEqual({
      name: 'Projects',
      shared: unchanged,
      filters: { all: [{ ...unchanged, value: 'Done' }, unchanged] },
    })
  })

  it.each([
    ['condition', sharedFilterViewYaml('  - any: [&shared { field: status, op: equals, value: Todo, extra: keep }]')],
    ['enclosing group', sharedFilterViewYaml('  - &shared { any: [{ field: status, op: equals, value: Todo, extra: keep }] }')],
    ['enclosing sequence', sharedFilterViewYaml('  - { any: &shared [{ field: status, op: equals, value: Todo, extra: keep }] }')],
    ['condition inside a detached alias group', `name: Projects
template: &group
  any: [&shared { field: status, op: equals, value: Todo, extra: keep }]
  future: *shared
filters: { all: [*group] }
`],
    ['group with an alias shadowed at the detached occurrence', `name: Projects
first: &shared Original
template: &group
  any: [{ field: status, op: equals, value: Todo }]
  future: *shared
second: &shared Later
filters: { all: [*group] }
`],
  ])('reports a shared %s when the edit would change opaque data', (_kind, content) => {
    const { snapshot, result } = editFirstNestedFilterValue(content)

    expect(result.snapshot.sync.kind).toBe('writeFailed')
    expect(result.writes).toEqual([])
    expect(result.snapshot.views).toBe(snapshot.views)
    expect(result.snapshot.views?.[0]?.sourceYaml).toBe(content)
  })

  it('uses the original condition for an alias nested in a detached group', () => {
    const content = `name: Projects
first: &shared { field: status, op: equals, value: Todo, extra: original }
template: &group { any: [*shared] }
later: &shared { field: type, op: equals, value: Project, extra: later }
filters: { all: [*group] }
`
    const { result } = editFirstNestedFilterValue(content)
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')

    expect(write && parse(write.content)).toEqual({
      ...parse(content),
      filters: { all: [{ any: [{ field: 'status', op: 'equals', value: 'Done', extra: 'original' }] }] },
    })
  })

  it('preserves a shared condition when changing a sibling filter and the View name', () => {
    const content = `name: Projects
filters:
  all:
    - &shared { field: status, op: equals, value: Todo, extra: keep }
    - { field: type, op: equals, value: Project }
presentation: { type: kanban, future: *shared }
`
    const view = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/projects.yml' }, 0))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
    const form = { ...emptyReadOnlyForm }
    openViewActions({
      snapshot,
      selection: { id: view.id, label: view.definition.name, sectionId: 'views' },
      setOpenAction: () => {},
      updateReadOnlyForm: (key, value) => { form[key] = value },
    })
    const filters = form.viewFilters
    if (!('all' in filters)) throw new Error('Expected all filters')
    const [shared, sibling] = filters.all
    form.viewFilters = { ...filters, all: [shared, { ...sibling, value: 'Program' }] }
    form.viewName = 'Programs'
    const edit = requiredFixture(viewDefinitionSaveEdit(form, view.id, [view]))
    const result = applyWorkspaceEditToWritableSnapshot(snapshot, edit)
    const write = result.writes.find((candidate) => candidate.kind === 'saveView')

    expect(write && parse(write.content)).toEqual({
      name: 'Programs',
      filters: { all: [
        { field: 'status', op: 'equals', value: 'Todo', extra: 'keep' },
        { field: 'type', op: 'equals', value: 'Program' },
      ] },
      presentation: { type: 'kanban', future: { field: 'status', op: 'equals', value: 'Todo', extra: 'keep' } },
    })
  })

  it('rejects blank names and missing desktop saved views', () => {
    const views = workspaceScenarios.default.views ?? []

    expect(viewDefinitionCreateEdit({
      viewDisplayProperties: [],
      viewFilters: { all: [] },
      viewIcon: '',
      viewName: '   ',
      viewSort: '',
      viewTone: null,
    })).toBeNull()
    expect(viewDefinitionSaveEdit({
      viewDisplayProperties: [],
      viewFilters: { all: [] },
      viewIcon: '',
      viewName: '   ',
      viewSort: '',
      viewTone: null,
    }, 'view-active-procedures', views)).toBeNull()
    expect(viewDefinitionSaveEdit({
      viewDisplayProperties: [],
      viewFilters: { all: [] },
      viewIcon: '',
      viewName: 'Missing',
      viewSort: '',
      viewTone: null,
    }, 'missing-view', views)).toBeNull()
  })
})

function sharedFilterViewYaml(nestedFilter: string) {
  return `name: Projects
filters:
  all:
${nestedFilter}
presentation: { type: kanban, future: *shared }
`
}

function editFirstNestedFilterValue(content: string) {
  const view = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/projects.yml' }, 0))
  const snapshot = { ...workspaceScenarioForId('default'), views: [view] }
  const form = { ...emptyReadOnlyForm }
  openViewActions({
    snapshot,
    selection: { id: view.id, label: view.definition.name, sectionId: 'views' },
    setOpenAction: () => {},
    updateReadOnlyForm: (key, value) => { form[key] = value },
  })
  const filters = form.viewFilters
  if (!('all' in filters)) throw new Error('Expected all filters')
  const [group] = filters.all
  if (!('any' in group)) throw new Error('Expected any group')
  form.viewFilters = { ...filters, all: [{ ...group, any: [{ ...group.any[0], value: 'Done' }] }] }
  const edit = requiredFixture(viewDefinitionSaveEdit(form, view.id, [view]))
  const result = applyWorkspaceEditToWritableSnapshot(snapshot, edit)
  return { snapshot, result }
}
