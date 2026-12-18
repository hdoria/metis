import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../SingleEditorView.testUtils'
import { FolderCrumb } from './FolderCrumb'

const remoteVault = vi.hoisted(() => ({ value: false }))

vi.mock('../../lib/vaultBackend', () => ({
  hasRemoteVault: () => remoteVault.value,
}))

afterEach(() => {
  remoteVault.value = false
})

function folderLabel() {
  return screen.getByTestId('breadcrumb-folder-path').textContent
}

describe('FolderCrumb', () => {
  it('shows the folders from the vault root to the open note', () => {
    render(<FolderCrumb entry={makeEntry({ path: '/vault/Projects/2026/plan.md', filename: 'plan.md' })} vaultPath="/vault" />)

    expect(folderLabel()).toBe('Projects / 2026')
  })

  it('shows that a note in the vault root is in the vault root', () => {
    render(<FolderCrumb entry={makeEntry({ path: '/vault/plan.md', filename: 'plan.md' })} vaultPath="/vault" />)

    expect(folderLabel()).toBe('Vault root')
  })

  it('follows the open note to another folder', () => {
    const { rerender } = render(<FolderCrumb entry={makeEntry({ path: '/vault/Projects/2026/plan.md' })} vaultPath="/vault" />)
    rerender(<FolderCrumb entry={makeEntry({ path: '/vault/Notes/todo.md', filename: 'todo.md' })} vaultPath="/vault" />)

    expect(folderLabel()).toBe('Notes')
    expect(screen.queryByText('Projects / 2026')).not.toBeInTheDocument()
  })

  it('uses the vault of the note when several vaults are open', () => {
    const entry = makeEntry({ path: '/other/Ideas/idea.md' })
    render(<FolderCrumb entry={{ ...entry, workspace: { path: '/other' } as NonNullable<typeof entry.workspace> }} vaultPath="/vault" />)

    expect(folderLabel()).toBe('Ideas')
  })

  it('names the full folder path for assistive technology', () => {
    render(<FolderCrumb entry={makeEntry({ path: '/vault/Projects/2026/plan.md' })} vaultPath="/vault" />)

    expect(screen.getByTestId('breadcrumb-folder-path')).toHaveAttribute('title', 'Folder: Projects / 2026')
  })

  it('shows nothing when the vault is unknown', () => {
    render(<FolderCrumb entry={makeEntry({ path: '/vault/plan.md' })} />)

    expect(screen.queryByTestId('breadcrumb-folder-path')).not.toBeInTheDocument()
  })

  it('uses a server-relative note path in the web app', () => {
    remoteVault.value = true
    render(<FolderCrumb entry={makeEntry({ path: 'Projects/2026/plan.md' })} />)

    expect(folderLabel()).toBe('Projects / 2026')
  })
})
