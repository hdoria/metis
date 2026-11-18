import { captureDocumentLineage, type DocumentBase } from '../lib/vaultBackend/contentRevision'
import { persistContent } from '../hooks/useSaveNote'

export interface FlushDeps {
  getDocumentBase?: (path: string) => DocumentBase | undefined
  onContentConfirmed?: (path: string, content: string) => void
  savePendingForPath: (path: string) => Promise<boolean>
  getTabContent: (path: string) => string | undefined
  isUnsaved: (path: string) => boolean
  onSaved?: (path: string, content: string) => void
}

async function persistTabFallback(path: string, content: string, deps: FlushDeps) {
  const base = deps.getDocumentBase?.(path)
  const sameLineage = captureDocumentLineage(base)
  await persistContent(path, content, base)
  deps.onContentConfirmed?.(path, content)
  if (sameLineage(deps.getDocumentBase?.(path))) deps.onSaved?.(path, content)
}

/**
 * Flush unsaved editor content to disk for a given path before a destructive action.
 *
 * 1. Try flushing the pending content ref (handles the currently-editing note).
 * 2. If nothing was pending, check if the tab has unsaved content (either newly
 *    created or modified in the editor) and persist it directly.
 */
export async function flushEditorContent(path: string, deps: FlushDeps): Promise<void> {
  const flushed = await deps.savePendingForPath(path)
  if (flushed) return

  const tabContent = deps.getTabContent(path)
  if (tabContent === undefined) return

  if (deps.isUnsaved(path)) await persistTabFallback(path, tabContent, deps)
}
