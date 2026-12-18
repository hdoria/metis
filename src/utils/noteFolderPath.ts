import { isSafeVaultRelativePath, relativePathForVaultItem } from './deepLinks'

interface NoteFolderPathInput {
  notePath: string
  vaultPath?: string | null
  remote?: boolean
}

/** The folders from the vault root to the note: `[]` in the vault root, `null` when the note is outside a known vault. */
export function noteFolderSegments({ notePath, vaultPath, remote = false }: NoteFolderPathInput): string[] | null {
  if (remote) {
    if (notePath.startsWith('/') || !isSafeVaultRelativePath({ path: notePath })) return null
    return notePath.split('/').slice(0, -1)
  }
  if (!vaultPath) return null
  const relativePath = relativePathForVaultItem({ itemPath: notePath, vaultPath })
  return relativePath === null ? null : relativePath.split('/').slice(0, -1)
}
