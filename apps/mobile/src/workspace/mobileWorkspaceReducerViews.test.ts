import { parse } from 'yaml'
import { parseMobileSavedViewFile } from './mobileSavedViews'
import { portableViewYaml, requiredView } from './mobileSavedViewsTestFixtures'
import { describe, expect, it } from 'vitest'
import { workspaceScenarioForId } from '../fixtures/workspaceFixtures'
import { applyMobileWorkspaceEditWithWrites } from './mobileWorkspaceEditing'
import { applyWorkspaceEditToWritableSnapshot } from '../screens/tabletWorkspacePersistence'
import { evaluateMobileSavedView } from './mobileSavedViews'
import type { MobileNote } from './mobileWorkspaceModel'

describe('applyMobileWorkspaceEdit', () => {
  it('creates saved-view YAML writes and updates the sidebar view section', () => {
    const result = applyMobileWorkspaceEditWithWrites(workspaceScenarioForId('default'), {
      definition: {
        color: 'purple',
        filters: { all: [{ field: 'type', op: 'equals', value: 'Procedure' }] },
        icon: 'star',
        name: 'Procedures',
        sort: 'modified:desc',
      },
      type: 'createView',
    })

    expect(result.writes).toContainEqual({
      content: expect.stringContaining('name: "Procedures"'),
      expectedSource: null,
      kind: 'saveView',
      path: 'views/procedures.yml',
    })
    expect(result.writes).toContainEqual(expect.objectContaining({
      content: expect.stringContaining('icon: "star"'),
      path: 'views/procedures.yml',
    }))
    expect(result.writes).toContainEqual(expect.objectContaining({
      content: expect.stringContaining('color: "purple"'),
      path: 'views/procedures.yml',
    }))
    expect(result.writes).toContainEqual(expect.objectContaining({
      content: expect.stringContaining('name: "Active Procedures"'),
      kind: 'saveView',
      path: 'views/active-procedures.yml',
    }))
    expect(result.writes).toContainEqual(expect.objectContaining({
      content: expect.stringContaining('order: 1'),
      path: 'views/procedures.yml',
    }))
    expect(result.snapshot.views?.map((view) => view.definition.name)).toContain('Procedures')
    expect(result.snapshot.views?.find((view) => view.filename === 'procedures.yml')?.definition.order).toBe(1)
    expect(result.snapshot.sidebarSections.find((section) => section.id === 'views')?.items).toContainEqual(
      expect.objectContaining({
        count: '1',
        icon: 'star',
        id: 'view-procedures',
        label: 'Procedures',
        tone: 'purple',
        viewId: 'view-procedures',
      }),
    )
  })

  it('keeps user-created saved views on desktop field semantics', () => {
    const base = workspaceScenarioForId('default')
    const customPropertyMatch: MobileNote = {
      ...base.notes[0],
      id: 'custom-property-match',
      organized: false,
      path: 'Actual/Location.md',
      properties: [
        { key: 'path', label: 'Path', value: 'Roadmap' },
        { key: 'organized', label: 'Organized', value: 'planned' },
      ],
      title: 'Custom property match',
    }
    const metadataOnlyMatch: MobileNote = {
      ...base.notes[1],
      id: 'metadata-only-match',
      organized: true,
      path: 'Roadmap',
      properties: [],
      title: 'Metadata-only match',
    }
    const result = applyMobileWorkspaceEditWithWrites({
      ...base,
      allNotes: [customPropertyMatch, metadataOnlyMatch],
      notes: [customPropertyMatch, metadataOnlyMatch],
    }, {
      definition: {
        color: null,
        filters: {
          all: [
            { field: 'path', op: 'equals', value: 'Roadmap' },
            { field: 'organized', op: 'equals', value: 'planned' },
          ],
        },
        icon: null,
        name: 'Roadmap',
        sort: null,
      },
      type: 'createView',
    })
    const view = result.snapshot.views?.find((candidate) => candidate.filename === 'roadmap.yml')
    if (!view) throw new Error('Missing created saved view')

    expect('evaluationMode' in view.definition).toBe(false)
    expect(evaluateMobileSavedView(view, result.snapshot.allNotes ?? [])).toEqual([customPropertyMatch])
  })

  it('updates saved-view YAML without changing the filename', () => {
    const result = updateActiveSavedView()

    expectUpdatedSavedViewWrite(result)
    expectUpdatedSavedViewSnapshot(result)
  })

  it('deletes saved views and keeps an empty sidebar section for creating the next view', () => {
    const result = applyMobileWorkspaceEditWithWrites(workspaceScenarioForId('default'), {
      type: 'deleteView',
      viewId: 'view-active-procedures',
    })

    expect(result.writes).toEqual([{
      kind: 'deleteView',
      path: 'views/active-procedures.yml',
      expectedSource: expect.stringContaining('name: "Active Procedures"'),
    }])
    expect(result.snapshot.views).toEqual([])
    expect(result.snapshot.sidebarSections.find((section) => section.id === 'views')).toMatchObject({
      id: 'views',
      items: [],
      label: 'Views',
    })
  })

  it('changes order only and restores the original desktop YAML after deletion', () => {
    const source = portableViewYaml('kanban-extras.yml')
    const view = requiredView(parseMobileSavedViewFile({ content: source, relativePath: 'views/projects.yml' }, 0))
    const second = requiredView(parseMobileSavedViewFile({
      content: 'name: Second\norder: 4\nfilters: { all: [] }\n',
      relativePath: 'views/second.yml',
    }, 1))
    const snapshot = { ...workspaceScenarioForId('default'), views: [view, second] }
    const moved = applyMobileWorkspaceEditWithWrites(snapshot, { direction: 'down', type: 'moveView', viewId: view.id })
    const movedWrite = moved.writes.find((write) => write.kind === 'saveView' && write.path === 'views/projects.yml')
    expect(movedWrite?.kind === 'saveView' && parse(movedWrite.content)).toEqual({ ...parse(source), order: 1 })

    const removed = applyMobileWorkspaceEditWithWrites(snapshot, { type: 'deleteView', viewId: view.id })
    const restored = applyMobileWorkspaceEditWithWrites(removed.snapshot, { type: 'restoreView', view })
    expect(restored.writes[0]).toMatchObject({ kind: 'saveView', path: 'views/projects.yml', content: source })
  })

  it('reorders a View while preserving unrelated shared metadata', () => {
    const content = 'name: First\norder: 0\nother: &flag true\nopaque: *flag\n'
    const first = requiredView(parseMobileSavedViewFile({ content, relativePath: 'views/first.yml' }, 0))
    const second = requiredView(parseMobileSavedViewFile({
      content: 'name: Second\norder: 1\n',
      relativePath: 'views/second.yml',
    }, 1))
    const snapshot = { ...workspaceScenarioForId('default'), views: [first, second] }
    const result = applyWorkspaceEditToWritableSnapshot(snapshot, {
      direction: 'down',
      type: 'moveView',
      viewId: first.id,
    })
    const write = result.writes.find((candidate) => candidate.kind === 'saveView' && candidate.path === 'views/first.yml')

    expect(write?.kind === 'saveView' && parse(write.content)).toEqual({ ...parse(content), order: 1 })
  })

  it('declines a reorder if changing a shared order scalar would rebind an opaque alias', () => {
    const first = requiredView(parseMobileSavedViewFile({
      content: 'name: First\nother: &rank 7\norder: &rank 0\nopaque: *rank\n',
      relativePath: 'views/first.yml',
    }, 0))
    const second = requiredView(parseMobileSavedViewFile({
      content: 'name: Second\norder: 1\n',
      relativePath: 'views/second.yml',
    }, 1))
    const snapshot = { ...workspaceScenarioForId('default'), views: [first, second] }
    const result = applyWorkspaceEditToWritableSnapshot(snapshot, {
      direction: 'down',
      type: 'moveView',
      viewId: first.id,
    })

    expect(result.snapshot.sync.kind).toBe('writeFailed')
    expect(result.snapshot.views).toBe(snapshot.views)
    expect(result.writes).toEqual([])
  })

  it('moves saved views and persists desktop-style dense order values', () => {
    const base = applyMobileWorkspaceEditWithWrites(workspaceScenarioForId('default'), {
      definition: {
        color: 'green',
        filters: { all: [{ field: 'type', op: 'equals', value: 'Essay' }] },
        icon: null,
        name: 'Essays',
        sort: 'modified:desc',
      },
      type: 'createView',
    }).snapshot
    const result = applyMobileWorkspaceEditWithWrites(base, {
      direction: 'up',
      type: 'moveView',
      viewId: 'view-essays',
    })

    expect(result.snapshot.views?.map((view) => view.filename)).toEqual(['essays.yml', 'active-procedures.yml'])
    expect(result.snapshot.views?.map((view) => view.definition.order)).toEqual([0, 1])
    expect(result.writes).toMatchObject([
      {
        content: expect.stringContaining('order: 0'),
        kind: 'saveView',
        path: 'views/essays.yml',
      },
      {
        content: expect.stringContaining('order: 1'),
        kind: 'saveView',
        path: 'views/active-procedures.yml',
      },
    ])
    expect(result.snapshot.sidebarSections.find((section) => section.id === 'views')?.items?.map((item) => item.label)).toEqual([
      'Essays',
      'Active Procedures',
    ])
  })
})

function updateActiveSavedView() {
  return applyMobileWorkspaceEditWithWrites(workspaceScenarioForId('default'), {
    definition: {
      color: 'purple',
      filters: { all: [{ field: 'status', op: 'equals', value: 'Active' }] },
      icon: 'folder',
      listPropertiesDisplay: ['belongs_to', 'status'],
      name: 'Active Workflows',
      sort: 'property:Priority:asc',
    },
    type: 'updateView',
    viewId: 'view-active-procedures',
  })
}

function expectUpdatedSavedViewWrite(
  result: ReturnType<typeof applyMobileWorkspaceEditWithWrites>,
) {
  const savedViewWrite = result.writes.find((write) => write.kind === 'saveView')

  expect(result.writes).toHaveLength(1)
  expect(savedViewWrite).toMatchObject({
    kind: 'saveView',
    path: 'views/active-procedures.yml',
  })
  expect(savedViewWrite?.content).toContain('name: "Active Workflows"')
  expect(savedViewWrite?.content).toContain('icon: "folder"')
  expect(savedViewWrite?.content).toContain('color: "purple"')
  expect(savedViewWrite?.content).toContain('value: "Active"')
  expect(savedViewWrite?.content).toContain('sort: "property:Priority:asc"')
  expect(savedViewWrite?.content).toContain('listPropertiesDisplay:\n  - "belongs_to"\n  - "status"')
}

function expectUpdatedSavedViewSnapshot(
  result: ReturnType<typeof applyMobileWorkspaceEditWithWrites>,
) {
  expect(result.snapshot.views?.[0]?.definition).toMatchObject({
    color: 'purple',
    icon: 'folder',
    listPropertiesDisplay: ['belongs_to', 'status'],
    name: 'Active Workflows',
    sort: 'property:Priority:asc',
  })
  expect(result.snapshot.sidebarSections.find((section) => section.id === 'views')?.items?.[0]).toMatchObject({
    icon: 'folder',
    id: 'view-active-procedures',
    label: 'Active Workflows',
    tone: 'purple',
  })
}
