import { invoke } from '@tauri-apps/api/core'
import { createHash } from 'node:crypto'
import { persistContent } from './useSaveNote'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri, mockInvoke } from '../mock-tauri'
import type { VaultEntry } from '../types'
import { type NoteActionsConfig, useNoteActions } from './useNoteActions'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))

function makeEntry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    path: '/vault/old-name.md',
    filename: 'old-name.md',
    title: 'Old Name',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: 'Active',
    archived: false,
    modifiedAt: 1700000000,
    createdAt: 1700000000,
    fileSize: 100,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    outgoingLinks: [],
    template: null,
    sort: null,
    sidebarLabel: null,
    view: null,
    visible: null,
    properties: {},
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    hasH1: false,
    ...overrides,
  }
}

function makeConfig(
  entry: VaultEntry,
  overrides: Partial<NoteActionsConfig> = {},
): NoteActionsConfig {
  return {
    addEntry: vi.fn(),
    removeEntry: vi.fn(),
    entries: [entry],
    setToastMessage: vi.fn(),
    updateEntry: vi.fn(),
    vaultPath: '/vault',
    ...overrides,
  }
}

function expectOldDraftToConflict(args: unknown) {
  const { expectedRevision } = args as { expectedRevision: string }
  if (expectedRevision !== createHash('sha256').update('different disk content').digest('hex')) throw new Error('stale')
}

function mockNativeCompletion(kind: string, renamed: string, diskRead: Promise<string>, start: () => void) {
    vi.mocked(invoke).mockImplementation(async (cmd, args) => {
      if (cmd.startsWith('rename_note')) return { new_path: renamed, updated_files: 0 }
      if (cmd === 'update_frontmatter' && kind === 'title') return 'title acknowledged'
      if (cmd === 'get_note_content' || cmd === 'update_frontmatter') { start(); return diskRead }
      if (cmd === 'save_note_content') expectOldDraftToConflict(args)

    })
}

describe('useNoteActions title rename guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  it('flushes pending editor work before renaming through the title property', async () => {
    const entry = makeEntry()
    const events: string[] = []
    const flushBeforeNoteMutation = vi.fn(async (path: string) => {
      events.push(`flush:${path}`)
    })

    vi.mocked(mockInvoke).mockImplementation(async (command: string) => {
      if (command === 'rename_note') {
        events.push('rename')
        return { new_path: '/vault/new-name.md', updated_files: 0 }
      }
      if (command === 'get_note_content') return '---\ntitle: New Name\n---\n# New Name\n'
      return ''
    })

    const { result } = renderHook(() => useNoteActions(makeConfig(entry, { flushBeforeNoteMutation })))

    await act(async () => {
      result.current.handleSelectNote(entry)
    })

    await act(async () => {
      await result.current.handleUpdateFrontmatter(entry.path, 'title', 'New Name')
    })

    expect(flushBeforeNoteMutation).toHaveBeenCalledTimes(1)
    expect(flushBeforeNoteMutation).toHaveBeenCalledWith(entry.path)
    expect(events).toEqual([`flush:${entry.path}`, 'rename'])
  })

  it('stops the title rename flow when pending editor work fails to flush', async () => {
    const entry = makeEntry()
    const flushBeforeNoteMutation = vi.fn().mockRejectedValue(new Error('disk full'))
    const updateEntry = vi.fn()

    const { result } = renderHook(() => useNoteActions(makeConfig(entry, {
      flushBeforeNoteMutation,
      updateEntry,
    })))

    await act(async () => {
      await result.current.handleUpdateFrontmatter(entry.path, 'title', 'New Name')
    })

    expect(mockInvoke).not.toHaveBeenCalledWith('rename_note', expect.anything())
    expect(updateEntry).not.toHaveBeenCalledWith(entry.path, expect.objectContaining({ title: 'New Name' }))
  })
  it.each(['filename', 'title', 'property', 'missing property'])('preserves an edit during %s completion and its acknowledged baseline', async kind => {
    vi.mocked(isTauri).mockReturnValue(true)
    const entry = makeEntry()
    const renamed = '/vault/new-name.md'
    let release!: (content: string) => void
    let reject!: (reason: Error) => void
    let start!: () => void
    let dirty = false
    const started = new Promise<void>(resolve => { start = resolve })
    const diskRead = new Promise<string>((resolve, fail) => { release = resolve; reject = fail })
    mockNativeCompletion(kind, renamed, diskRead, start)
    const { result } = renderHook(() => useNoteActions(makeConfig(entry, { hasEditorDraft: () => dirty })))
    act(() => result.current.openTabWithContent(entry, 'original'))
    let operation!: Promise<unknown>
    await act(async () => {
      operation = kind === 'filename' ? result.current.handleRenameFilename(entry.path, 'new-name', '/vault', vi.fn())
        : result.current.handleUpdateFrontmatter(entry.path, kind === 'title' ? 'title' : 'status', 'New Name')
      await started
    })
    const base = result.current.tabs[0].base!
    dirty = true
    act(() => result.current.setTabs(tabs => tabs.map(tab => ({ ...tab, content: 'my later draft' }))))
    await act(async () => {
      if (kind === 'missing property') reject(new Error('File does not exist'))
      else release('different disk content')
      await operation
    })
    const tab = result.current.tabs[0]
    expect(tab.content).toBe('my later draft')
    expect(tab.base).toBe(base)
    expect(tab.entry.path).toBe(kind === 'filename' || kind === 'title' ? renamed : entry.path)
    await expect(persistContent(tab.entry.path, tab.content, tab.base)).rejects.toThrow('stale')
  })

})
