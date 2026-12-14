import { ROUTES, type AiChatRequest } from '../../packages/protocol/src/index'
import { parseSseObject, readSseData } from '../../packages/protocol/src/sse'
import type { AgentStreamCallbacks } from '../utils/streamAiAgent'
import { remoteAiRequest } from './remoteAi'

async function relayTurn(body: ReadableStream<Uint8Array>, onText: AgentStreamCallbacks['onText']): Promise<boolean> {
  let hasText = false
  for await (const data of readSseData(body, 600_000)) {
    const event = parseSseObject(data)
    if (event?.kind === 'Error') return false
    if (event?.kind === 'Done') return hasText
    if (event?.kind !== 'TextDelta') continue
    if (typeof event.text !== 'string') continue
    hasText ||= event.text.trim().length > 0
    onText(event.text)
  }
  return false
}

async function requestTurn(turn: AiChatRequest, callbacks: AgentStreamCallbacks, signal?: AbortSignal): Promise<boolean> {
  const response = await remoteAiRequest(ROUTES.aiChat, { method: 'POST', signal, body: JSON.stringify(turn) })
  if (!response.ok || !response.body) return false
  if (!response.headers.get('content-type')?.startsWith('text/event-stream')) return false
  return relayTurn(response.body, callbacks.onText)
}

export async function streamRemoteAi(turn: AiChatRequest, callbacks: AgentStreamCallbacks, errorMessage: string, signal?: AbortSignal): Promise<void> {
  const completed = await requestTurn(turn, callbacks, signal).catch(() => false)
  if (signal?.aborted) return
  if (completed) callbacks.onDone()
  else callbacks.onError(errorMessage)
}
