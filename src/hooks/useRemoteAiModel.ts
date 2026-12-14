import { useEffect, useState } from 'react'
import type { AiModelProvider } from '../lib/aiTargets'
import { readRemoteAiModel, REMOTE_AI_MODEL_CHANGED } from '../lib/remoteAi'
import { remoteVaultConfig } from '../lib/vaultBackend/remoteConfig'
import { isTauri } from '../mock-tauri'

export function useRemoteAiModel(): AiModelProvider | null {
  const [model, setModel] = useState<AiModelProvider | null>(null)
  useEffect(() => {
    if (isTauri() || !remoteVaultConfig()) return
    let current: AbortController | null = null
    const update = () => {
      current?.abort()
      const request = new AbortController()
      current = request
      void readRemoteAiModel(request.signal).catch(() => null).then((available) => {
        if (!request.signal.aborted) setModel(available)
      })
    }
    update()
    window.addEventListener('online', update)
    window.addEventListener(REMOTE_AI_MODEL_CHANGED, update)
    return () => {
      current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener(REMOTE_AI_MODEL_CHANGED, update)
    }
  }, [])
  return model
}
