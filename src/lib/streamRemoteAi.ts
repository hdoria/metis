import { released } from '../../packages/collab-client/src/remoteHttp'
import { ROUTES, type AiChatRequest } from '../../packages/protocol/src/index'
import { parseSseObject, readSseData } from '../../packages/protocol/src/sse'
import type { AgentStreamCallbacks } from '../utils/streamAiAgent'
import { remoteAiRequest, REMOTE_AI_MODEL_CHANGED } from './remoteAi'

async function relayTurn(
  body: ReadableStream<Uint8Array>,
  onText: AgentStreamCallbacks['onText'],
  failure: string,
): Promise<string | null> {
  let hasText = false
  for await (const data of readSseData(body, 600_000)) {
    const event = parseSseObject(data)
    if (event?.kind === 'Error') return typeof event.message === 'string' ? event.message : failure
    if (event?.kind === 'Done') return hasText ? null : failure
    if (event?.kind !== 'TextDelta' || typeof event.text !== 'string') continue
    hasText ||= event.text.trim().length > 0
    onText(event.text)
  }
  return failure
}

async function responseError(response: Response, failure: string): Promise<string> {
  if (response.status === 429) {
    const reply = await response.json().catch(() => null) as { error?: { message?: unknown } } | null
    return typeof reply?.error?.message === 'string' ? reply.error.message : failure
  }
  await released(response)
  if (response.status === 412) window.dispatchEvent(new Event(REMOTE_AI_MODEL_CHANGED))
  return failure
}

async function requestTurn(turn: AiChatRequest, callbacks: AgentStreamCallbacks, failure: string, signal?: AbortSignal): Promise<string | null> {
  const response = await remoteAiRequest(ROUTES.aiChat, { method: 'POST', signal, body: JSON.stringify(turn) })
  if (!response.ok) return responseError(response, failure)
  const { body } = response
  const contentType = response.headers.get('content-type') ?? ''
  if (!body || !contentType.startsWith('text/event-stream')) return responseError(response, failure)
  return relayTurn(body, callbacks.onText, failure)
}

export async function streamRemoteAi(turn: AiChatRequest, callbacks: AgentStreamCallbacks, errorMessage: string, signal?: AbortSignal): Promise<void> {
  const error = await requestTurn(turn, callbacks, errorMessage, signal).catch(() => errorMessage)
  if (signal?.aborted) return
  if (error === null) callbacks.onDone()
  else callbacks.onError(error)
}
