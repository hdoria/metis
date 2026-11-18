import { useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { VaultBackendKind } from '../lib/vaultBackend/types'
import { isTauri } from '../mock-tauri'

/** The backend is the one serving the selected vault, even inside a desktop shell. */
export function useGuardedSavedViewKanban(backend: VaultBackendKind): boolean {
  const native = backend === 'tauri' && isTauri()
  const context = useMemo(() => ({ native }), [native])
  const [confirmed, setConfirmed] = useState<typeof context | null>(null)
  useEffect(() => {
    if (!context.native) return
    let active = true
    async function probe() {
      try {
        const supported = await invoke<unknown>('supports_guarded_saved_view_kanban')
        if (active && supported === true) setConfirmed(context)
      } catch {
        // Older runtimes have no such command.
      }
    }
    void probe()
    return () => { active = false }
  }, [context])
  return context === confirmed
}
