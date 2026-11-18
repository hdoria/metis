import { readWorkspaceTextFile } from './expoWorkspaceFileSystem'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { parse } from 'yaml'
import { persistWorkspaceWrites } from '../screens/mobileWorkspaceWritePersistence'
import { withWorkspaceOperation } from './git/workspaceOperationQueue'
import { applyMobileWorkspaceEditWithWrites } from './mobileWorkspaceEditing'
import { portableViewYaml, requiredView } from './mobileSavedViewsTestFixtures'
import { describe, expect, it } from 'vitest'
import { createFileSystemWorkspaceRepository, normalizedWorkspaceRelativePath, type WorkspaceFileSystem } from './fileSystemWorkspaceRepository'
import { mobileFileKindForPath, type LocalVaultFile } from './localVaultSnapshot'
import type { MobileVaultConfig } from './mobileWorkspaceModel'

type RelativePath = string
type MovePathInput = {
  fromRelativePath: RelativePath
  path: RelativePath
  toRelativePath: RelativePath
}

describe('createFileSystemWorkspaceRepository', () => {
  it.each(['changed', 'deleted'] as const)('reports a %s View in a queued reorder without applying any stale writes', async (mutation) => {
    const vault = disposableViewVault()
    try {
      const repository = createFileSystemWorkspaceRepository(vault.fileSystem)
      const request = { source: 'native' as const, vaultRootUri: vault.root }
      const before = repository.readSnapshot(request)
      const reorder = applyMobileWorkspaceEditWithWrites(before, { direction: 'down', type: 'moveView', viewId: 'view-projects' })
      let releaseQueue!: () => void
      const waiting = new Promise<void>((resolve) => { releaseQueue = resolve })
      const blocker = withWorkspaceOperation(vault.root, () => waiting)
      const snapshotRef = { current: reorder.snapshot }
      const persisted = persistWorkspaceWrites({
        isCurrentWrite: () => true,
        onSaved: () => {},
        repository,
        repositoryRequest: request,
        setFailedWrite: () => {},
        setWorkspaceSnapshot: (update) => {
          snapshotRef.current = typeof update === 'function' ? update(snapshotRef.current) : update
        },
        workspaceSnapshotRef: snapshotRef,
        writes: reorder.writes,
      })

      const newer = vault.source.replace('futureLayout: compact', 'futureLayout: spacious')
      if (mutation === 'changed') vault.write('views/projects.yml', newer)
      else vault.remove('views/projects.yml')
      releaseQueue()
      await blocker
      await persisted

      expect(snapshotRef.current.sync.kind).toBe('writeFailed')
      expect(vault.read('views/projects.yml')).toBe(mutation === 'changed' ? newer : null)
      expect(vault.read('views/second.yml')).toBe(vault.second)
      await expect(repository.persistWrites([{ kind: 'saveNote', path: 'Unrelated.md', content: '# Still writable' }], request))
        .resolves.toBeUndefined()
    } finally {
      vault.close()
    }
  })

  it('creates only new View paths and chains two saves from the optimistic snapshot', async () => {
    const vault = disposableViewVault()
    try {
      const repository = createFileSystemWorkspaceRepository(vault.fileSystem)
      const request = { source: 'native' as const, vaultRootUri: vault.root }
      const before = repository.readSnapshot(request)
      const view = requiredView(before.views?.find((candidate) => candidate.id === 'view-projects') ?? null)
      const rename = applyMobileWorkspaceEditWithWrites(before, {
        type: 'updateView', viewId: view.id, definition: { ...view.definition, name: 'First edit' },
      })
      const reorder = applyMobileWorkspaceEditWithWrites(rename.snapshot, { direction: 'down', type: 'moveView', viewId: view.id })
      await Promise.all([repository.persistWrites(rename.writes, request), repository.persistWrites(reorder.writes, request)])
      const published = vault.read('views/projects.yml')
      expect(parse(published ?? '')).toEqual({ ...parse(vault.source), name: 'First edit', order: 1 })
      expect(published).toBe(portableViewYaml('kanban-mobile-edit.yml').replaceAll('\r\n', '\n'))

      const creation = applyMobileWorkspaceEditWithWrites(reorder.snapshot, {
        type: 'createView', definition: { name: 'A new view', icon: null, color: null, sort: null, filters: { all: [] } },
      })
      const existing = 'name: Created on desktop\nfilters: { all: [] }\n'
      vault.write('views/a-new-view.yml', existing)
      await expect(repository.persistWrites(creation.writes, request)).rejects.toThrow()
      expect(vault.read('views/a-new-view.yml')).toBe(existing)
    } finally {
      vault.close()
    }
  })

  it('restores exact desktop YAML without replacing a different file created after deletion', async () => {
    const vault = disposableViewVault()
    try {
      const repository = createFileSystemWorkspaceRepository(vault.fileSystem)
      const request = { source: 'native' as const, vaultRootUri: vault.root }
      const before = repository.readSnapshot(request)
      const view = requiredView(before.views?.find((candidate) => candidate.id === 'view-projects') ?? null)
      const deletion = applyMobileWorkspaceEditWithWrites(before, { type: 'deleteView', viewId: view.id })
      await repository.persistWrites(deletion.writes, request)
      const restore = applyMobileWorkspaceEditWithWrites(deletion.snapshot, { type: 'restoreView', view })
      await repository.persistWrites(restore.writes, request)
      expect(vault.read('views/projects.yml')).toBe(vault.source)

      const newer = 'name: Replacement\nfilters: { all: [] }\n'
      vault.write('views/projects.yml', newer)
      await expect(repository.persistWrites(restore.writes, request)).rejects.toThrow()
      expect(vault.read('views/projects.yml')).toBe(newer)
    } finally {
      vault.close()
    }
  })

  it('drops a View guard mismatch on invalid UTF-8 and leaves unrelated note writes available', async () => {
    const vault = disposableViewVault()
    try {
      const fileSystem = {
        ...vault.fileSystem,
        readTextFile: (_root: string, path: string) => readWorkspaceTextFile({
          exists: true,
          bytesSync: () => readFileSync(join(vault.root, path)),
          textSync: () => vault.read(path) ?? '',
        }, path),
      }
      const repository = createFileSystemWorkspaceRepository(fileSystem)
      const request = { source: 'native' as const, vaultRootUri: vault.root }
      const before = repository.readSnapshot(request)
      const view = requiredView(before.views?.find((candidate) => candidate.id === 'view-projects') ?? null)
      const edit = applyMobileWorkspaceEditWithWrites(before, {
        type: 'updateView', viewId: view.id, definition: { ...view.definition, name: 'Mobile edit' },
      })
      const external = Buffer.from([0xff, 0xfe, 0xff])
      writeFileSync(join(vault.root, 'views/projects.yml'), external)
      await expect(repository.persistWrites(edit.writes, request)).rejects.toThrow('workspaceViewSourceChanged')
      await expect(repository.persistWrites([{ kind: 'saveNote', path: 'Unrelated.md', content: '# Saved' }], request))
        .resolves.toBeUndefined()
      expect(readFileSync(join(vault.root, 'views/projects.yml'))).toEqual(external)
      expect(vault.read('Unrelated.md')).toBe('# Saved')
    } finally {
      vault.close()
    }
  })

  it('requires an explicitly selected native vault root', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Hidden QA Note.md': '# Hidden QA Note\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    const snapshot = repository.readSnapshot({ source: 'native' })
    await expect(repository.persistWrites([{
      content: '# Phantom Note\n',
      kind: 'createNote',
      path: 'Phantom Note.md',
    }], { source: 'native' })).rejects.toThrow('workspaceNotSelected')

    expect(snapshot).toMatchObject({
      notes: [],
      source: { totalNotes: 0, vaultPath: '' },
      sync: { kind: 'noVault' },
    })
    expect(fileSystem.files()).toEqual({
      'Hidden QA Note.md': '# Hidden QA Note\n',
    })
  })

  it('builds snapshots from markdown and saved-view files in the selected native vault root', () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'views/active-essays.yml': 'name: Active Essays\nfilters:\n  all:\n    - field: type\n      op: equals\n      value: Essay\n',
      'Writing/Workflow.md': `---
type: Essay
status: Active
belongs_to:
  - "[[Projects/Metis MVP]]"
tags:
  - Design
---
# Workflow

Body with [[Projects/Metis MVP]].
`,
      'Projects/Metis MVP.md': `---
type: Project
---
# Metis MVP
`,
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    const snapshot = repository.readSnapshot({
      source: 'native',
      vaultAlias: 'sumi',
      vaultLabel: 'Sumi',
      vaultRootUri: 'file:///vault',
    })
    const workflow = snapshot.allNotes?.find((note) => note.path === 'Writing/Workflow.md')

    expect(snapshot.folderPaths).toEqual(expect.arrayContaining(['Projects', 'Writing']))
    expect(snapshot.source).toMatchObject({ alias: 'sumi', kind: 'localVault', label: 'Sumi', totalNotes: 3 })
    expect(workflow).toMatchObject({
      path: 'Writing/Workflow.md',
      relationships: [expect.objectContaining({ key: 'belongs_to' })],
      title: 'Workflow',
      workspaceAlias: 'sumi',
    })
    expect(snapshot.notes.find((note) => note.path === 'Writing/Workflow.md')?.rawContent).toContain('# Workflow')
    expect(snapshot.sidebarSections.find((section) => section.id === 'views')?.items?.[0]).toMatchObject({
      icon: 'view',
      label: 'Active Essays',
      count: '1',
    })
    expect(snapshot.allNotes?.find((note) => note.path === 'views/active-essays.yml')).toMatchObject({
      fileKind: 'text',
      title: 'Active Essays',
      type: 'File',
    })
  })

  it('persists vault-scoped note-list config outside the vault file list', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Writing/Workflow.md': '# Workflow\n\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)
    const request = { source: 'native' as const, vaultLabel: 'Sumi', vaultRootUri: 'file:///vault' }

    await repository.persistWrites([{
      config: {
        allNotes: {
          fileVisibility: { images: true, pdfs: true, unsupported: false },
          noteListProperties: ['status', 'belongs_to'],
        },
        defaultNoteWidth: 'wide',
        inbox: { explicitOrganization: true, noteListProperties: ['tags'] },
      },
      kind: 'saveVaultConfig',
    }], request)

    expect(fileSystem.files()).toEqual({
      'Writing/Workflow.md': '# Workflow\n\n',
    })
    expect(fileSystem.vaultConfigs()).toEqual({
      'file:///vault': {
        allNotes: {
          fileVisibility: { images: true, pdfs: true, unsupported: false },
          noteListProperties: ['status', 'belongs_to'],
        },
        defaultNoteWidth: 'wide',
        inbox: { explicitOrganization: true, noteListProperties: ['tags'] },
      },
    })
    expect(repository.readSnapshot(request)).toMatchObject({
      noteListPropertyOverrides: {
        allNotes: ['status', 'belongs_to'],
        inbox: ['tags'],
      },
      vaultConfig: {
        allNotes: {
          fileVisibility: { images: true, pdfs: true, unsupported: false },
          noteListProperties: ['status', 'belongs_to'],
        },
        defaultNoteWidth: 'wide',
        inbox: { explicitOrganization: true, noteListProperties: ['tags'] },
      },
    })
  })

  it('keeps binary vault files as metadata-only entries for folder navigation', () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Assets/logo.png': '',
      'Writing/Workflow.md': '# Workflow\n\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    const snapshot = repository.readSnapshot({ source: 'native', vaultLabel: 'Sumi', vaultRootUri: 'file:///vault' })

    expect(snapshot.sidebarSections.find((section) => section.id === 'primary')?.items).toEqual([
      expect.objectContaining({ count: '1', id: 'inbox' }),
      expect.objectContaining({ count: '1', id: 'all-notes' }),
      expect.objectContaining({ count: '0', id: 'archive' }),
    ])
    expect(snapshot.allNotes?.find((note) => note.path === 'Assets/logo.png')).toMatchObject({
      fileKind: 'binary',
      rawContent: undefined,
      title: 'logo.png',
      type: 'File',
    })
  })

  it('counts optional file entries in All Notes when vault config enables desktop visibility', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Assets/logo.png': '',
      'Docs/brief.pdf': '',
      'Docs/config.yml': 'name: Metis\n',
      'Writing/Workflow.md': '# Workflow\n\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)
    const request = { source: 'native' as const, vaultLabel: 'Sumi', vaultRootUri: 'file:///vault' }

    await repository.persistWrites([{
      config: {
        allNotes: {
          fileVisibility: { images: true, pdfs: true, unsupported: false },
        },
      },
      kind: 'saveVaultConfig',
    }], request)

    const snapshot = repository.readSnapshot(request)

    expect(snapshot.sidebarSections.find((section) => section.id === 'primary')?.items).toEqual([
      expect.objectContaining({ count: '1', id: 'inbox' }),
      expect.objectContaining({ count: '3', id: 'all-notes' }),
      expect.objectContaining({ count: '0', id: 'archive' }),
    ])
  })

  it('hydrates and persists note content through relative vault paths', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Writing/Workflow.md': '# Workflow\n\nOriginal body.\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await expect(repository.readNoteContent({
      created: '-',
      date: '-',
      favorite: false,
      id: 'Writing/Workflow.md',
      links: 0,
      modified: '-',
      path: 'Writing/Workflow.md',
      relationships: [],
      snippet: '',
      status: '',
      tags: [],
      title: 'Workflow',
      type: 'Note',
      typeTone: 'gray',
      workspace: 'Sumi',
    }, { source: 'native', vaultRootUri: 'file:///vault' })).resolves.toBe('# Workflow\n\nOriginal body.\n')

    await repository.persistWrites([{
      content: '# Workflow\n\nUpdated body.\n',
      kind: 'saveNote',
      path: 'Writing/Workflow.md',
    }, {
      content: '# New Note\n\n',
      kind: 'createNote',
      path: 'New Note.md',
    }, {
      content: 'name: Mobile View\nfilters:\n  all: []\n',
      expectedSource: null,
      kind: 'saveView',
      path: 'views/mobile-view.yml',
    }], { source: 'native', vaultRootUri: 'file:///vault' })

    expect(fileSystem.files()).toMatchObject({
      'New Note.md': '# New Note\n\n',
      'Writing/Workflow.md': '# Workflow\n\nUpdated body.\n',
      'views/mobile-view.yml': 'name: Mobile View\nfilters:\n  all: []\n',
    })
  })

  it('prefers the asynchronous file-provider read path for selected notes', async () => {
    const fileSystem = fakeWorkspaceFileSystem({ 'Writing/Workflow.md': '' })
    const readTextFileAsync = async (_rootUri: string, relativePath: string) =>
      relativePath === 'Writing/Workflow.md' ? '# Loaded asynchronously\n' : null
    const repository = createFileSystemWorkspaceRepository({
      ...fileSystem,
      readTextFile: () => null,
      readTextFileAsync,
    })

    await expect(repository.readNoteContent({
      created: '-', date: '-', favorite: false, id: 'Writing/Workflow.md', links: 0,
      modified: '-', path: 'Writing/Workflow.md', relationships: [], snippet: '', status: '', tags: [],
      title: 'Workflow', type: 'Note', typeTone: 'gray', workspace: 'Sumi',
    }, { source: 'native', vaultRootUri: 'file:///vault' })).resolves.toBe('# Loaded asynchronously\n')
  })

  it('moves note files through relative vault paths without rewriting content', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Writing/Workflow.md': '# Workflow\n\nOriginal body.\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await repository.persistWrites([{
      kind: 'moveNote',
      path: 'Writing/Workflow.md',
      toPath: 'Research/Workflow.md',
    }], { source: 'native', vaultRootUri: 'file:///vault' })

    expect(fileSystem.files()).toEqual({
      'Research/Workflow.md': '# Workflow\n\nOriginal body.\n',
    })
    expect(fileSystem.directories()).toEqual(['Research', 'Writing'])
  })

  it('does not overwrite an existing file when moving a note', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Research/Workflow.md': '# Existing\n\n',
      'Writing/Workflow.md': '# Workflow\n\nOriginal body.\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await repository.persistWrites([{
      kind: 'moveNote',
      path: 'Writing/Workflow.md',
      toPath: 'Research/Workflow.md',
    }], { source: 'native', vaultRootUri: 'file:///vault' })

    expect(fileSystem.files()).toEqual({
      'Research/Workflow.md': '# Existing\n\n',
      'Writing/Workflow.md': '# Workflow\n\nOriginal body.\n',
    })
  })

  it('deletes note and saved-view files through relative vault paths', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Writing/Workflow.md': '# Workflow\n\n',
      'views/mobile-view.yml': 'name: Mobile View\nfilters:\n  all: []\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await repository.persistWrites([{
      kind: 'deleteNote',
      path: 'Writing/Workflow.md',
    }, {
      kind: 'deleteView',
      path: 'views/mobile-view.yml',
      expectedSource: 'name: Mobile View\nfilters:\n  all: []\n',
    }], { source: 'native', vaultRootUri: 'file:///vault' })

    expect(fileSystem.files()).toEqual({})
  })

  it('persists folder create, rename, and delete writes through relative vault paths', async () => {
    const fileSystem = fakeWorkspaceFileSystem({
      'Writing/Workflow.md': '# Workflow\n\n',
    })
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await repository.persistWrites([{
      kind: 'createFolder',
      path: 'Writing/Drafts',
    }, {
      kind: 'renameFolder',
      path: 'Writing',
      toPath: 'Research',
    }, {
      kind: 'deleteFolder',
      path: 'Research/Drafts',
    }], { source: 'native', vaultRootUri: 'file:///vault' })

    expect(fileSystem.files()).toEqual({
      'Research/Workflow.md': '# Workflow\n\n',
    })
    expect(fileSystem.directories()).toEqual(['Research'])
  })

  it('rejects absolute and parent-traversal write paths', async () => {
    const fileSystem = fakeWorkspaceFileSystem({})
    const repository = createFileSystemWorkspaceRepository(fileSystem)

    await expect(repository.persistWrites([{
      content: 'nope',
      kind: 'saveNote',
      path: '../outside.md',
    }, {
      content: 'nope',
      kind: 'saveNote',
      path: 'file:///outside.md',
    }], { source: 'native', vaultRootUri: 'file:///vault' })).rejects.toThrow('invalidWorkspacePath')

    expect(fileSystem.files()).toEqual({})
    expect(normalizedWorkspaceRelativePath('Folder\\Note.md')).toBe('Folder/Note.md')
    expect(normalizedWorkspaceRelativePath('/absolute.md')).toBeNull()
  })
})

function disposableViewVault() {
  const root = mkdtempSync(join(tmpdir(), 'metis-view-'))
  const source = portableViewYaml('kanban-extras.yml')
  const second = 'name: Second\norder: 4\nfilters: { all: [] }\n'
  const paths = ['views/projects.yml', 'views/second.yml']
  const read = (path: string): string | null => {
    try {
      return readFileSync(join(root, path), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }
  const write = (path: string, content: string) => {
    const destination = join(root, path)
    mkdirSync(dirname(destination), { recursive: true })
    writeFileSync(destination, content, 'utf8')
  }
  const remove = (path: string) => rmSync(join(root, path))
  write(paths[0], source)
  write(paths[1], second)
  const fileSystem: WorkspaceFileSystem = {
    ...fakeWorkspaceFileSystem({}),
    deleteTextFile: (_root, path) => remove(path),
    readTextFile: (_root, path) => read(path),
    readVaultDirectories: () => ['views'],
    readVaultFiles: () => paths.flatMap((path, index) => {
      const content = read(path)
      return content === null ? [] : [localVaultFile(root, path, content, index)]
    }),
    writeTextFile: (_root, path, content) => write(path, content),
    writeTextBatch: (_root, changes) => {
      for (const change of changes) write(change.path, change.content)
    },
  }
  return { root, source, second, read, write, remove, fileSystem, close: () => rmSync(root, { recursive: true, force: true }) }
}

function fakeWorkspaceFileSystem(initialFiles: Record<string, string>): WorkspaceFileSystem & {
  directories: () => string[]
  files: () => Record<string, string>
  vaultConfigs: () => Record<string, MobileVaultConfig>
} {
  const files = new Map(Object.entries(initialFiles))
  const directories = new Set<string>(folderPathsForFiles(Object.keys(initialFiles)))
  const vaultConfigs = new Map<string, MobileVaultConfig>()

  return {
    createDirectory: (_rootUri, relativePath) => {
      directories.add(relativePath)
    },
    deleteDirectory: (_rootUri, relativePath) => {
      for (const path of [...directories]) {
        if (path === relativePath || path.startsWith(`${relativePath}/`)) directories.delete(path)
      }
      for (const path of [...files.keys()]) {
        if (path.startsWith(`${relativePath}/`)) files.delete(path)
      }
    },
    deleteTextFile: (_rootUri, relativePath) => {
      files.delete(relativePath)
    },
    directories: () => [...directories].sort(),
    files: () => Object.fromEntries(files),
    moveDirectory: (_rootUri, fromRelativePath, toRelativePath) => {
      for (const path of [...directories]) {
        const movedPath = movedDirectoryPath({ fromRelativePath, path, toRelativePath })
        if (!movedPath) continue

        directories.delete(path)
        directories.add(movedPath)
      }
      for (const [path, content] of [...files.entries()]) {
        const movedPath = movedFilePath({ fromRelativePath, path, toRelativePath })
        if (!movedPath) continue

        files.delete(path)
        files.set(movedPath, content)
      }
    },
    moveTextFile: (_rootUri, fromRelativePath, toRelativePath) => {
      const content = files.get(fromRelativePath)
      if (content === undefined || files.has(toRelativePath)) return

      files.delete(fromRelativePath)
      for (const path of folderPathsForFiles([toRelativePath])) directories.add(path)
      files.set(toRelativePath, content)
    },
    readVaultConfig: (rootUri) => vaultConfigs.get(rootUri) ?? null,
    readTextFile: (_rootUri, relativePath) => files.get(relativePath) ?? null,
    readVaultDirectories: () => [...directories],
    readVaultFiles: (rootUri) => [...files.entries()].map(([relativePath, content], index) => localVaultFile(rootUri, relativePath, content, index)),
    vaultConfigs: () => Object.fromEntries(vaultConfigs),
    writeVaultConfig: (rootUri, config) => {
      vaultConfigs.set(rootUri, config)
    },
    writeTextFile: (_rootUri, relativePath, content) => {
      for (const path of folderPathsForFiles([relativePath])) directories.add(path)
      files.set(relativePath, content)
    },
  }
}

function movedDirectoryPath({ fromRelativePath, path, toRelativePath }: MovePathInput): RelativePath | null {
  if (path !== fromRelativePath && !path.startsWith(`${fromRelativePath}/`)) return null
  return `${toRelativePath}${path.slice(fromRelativePath.length)}`
}

function movedFilePath({ fromRelativePath, path, toRelativePath }: MovePathInput): RelativePath | null {
  if (!path.startsWith(`${fromRelativePath}/`)) return null
  return `${toRelativePath}${path.slice(fromRelativePath.length)}`
}

function folderPathsForFiles(paths: string[]): string[] {
  const folders = new Set<string>()
  for (const path of paths) {
    const parts = path.split('/').slice(0, -1)
    for (let index = 1; index <= parts.length; index += 1) folders.add(parts.slice(0, index).join('/'))
  }
  return [...folders].filter(Boolean)
}

function localVaultFile(rootUri: string, relativePath: string, content: string, index: number): LocalVaultFile {
  const fileKind = mobileFileKindForPath(relativePath)
  return {
    absolutePath: `${rootUri}/${relativePath}`,
    content: fileKind === 'binary' ? '' : content,
    createdAt: 1_700_000_000_000 + index,
    fileKind,
    modifiedAt: 1_700_000_000_000 + index,
    relativePath,
    size: content.length,
  }
}
