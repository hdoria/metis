import type { AiChatRequest, AiChatStreamEvent, AiProviderKind } from '../../../packages/protocol/src/index.ts'
import type { AiConfig } from './config.ts'
import { VaultError } from './errors.ts'

/**
 * Calls the operator's configured provider for one chat turn and relays the reply as the SSE
 * events `routes.ts` writes to `POST /v1/ai/chat` (TOL-423 adapted for a self-hosted server;
 * ADR 0020). Tool-free: the request never offers tools, so the provider cannot ask for one.
 *
 * Every provider is one of a fixed, hardcoded set of official endpoints (ADR 0020: "Providers.
 * Anthropic, OpenAI, Gemini and OpenRouter... Local and custom OpenAI-compatible endpoints are
 * not offered"); nothing the client sends can change where the request goes. Errors reaching the
 * client, and anything this module logs, are deliberately generic: the provider's response body
 * is never forwarded and never logged, since it is not this server's to disclose and could in
 * principle echo request details back.
 */

export interface AiChatLimits {
  /** Whole turn, provider connection included. */
  timeoutMs: number
  /** Decoded reply text; the provider is cut off past this, not refused outright. */
  maxResponseBytes: number
  maxMessageChars: number
  maxSystemPromptChars: number
}

export const DEFAULT_AI_CHAT_LIMITS: AiChatLimits = {
  timeoutMs: 120_000,
  maxResponseBytes: 400_000,
  maxMessageChars: 120_000,
  maxSystemPromptChars: 80_000,
}

export interface AiChatOptions {
  limits?: Partial<AiChatLimits>
  /** Test-only seam: the production path always uses the global `fetch`. */
  fetchImpl?: typeof fetch
}

function invalidRequest(message: string): VaultError {
  return new VaultError(400, 'invalid_request', message)
}

/** Refuses an oversized or empty turn before any provider is called or any SSE header is sent. */
export function validateAiChatRequest(request: AiChatRequest, limits: AiChatLimits): void {
  if (typeof request.message !== 'string' || request.message.trim() === '') {
    throw invalidRequest('message is required')
  }
  if (request.message.length > limits.maxMessageChars) {
    throw invalidRequest(`message must be at most ${limits.maxMessageChars} characters`)
  }
  if (request.systemPrompt !== undefined) {
    if (typeof request.systemPrompt !== 'string') throw invalidRequest('systemPrompt must be a string')
    if (request.systemPrompt.length > limits.maxSystemPromptChars) {
      throw invalidRequest(`systemPrompt must be at most ${limits.maxSystemPromptChars} characters`)
    }
  }
}

const OFFICIAL_ENDPOINTS: Record<AiProviderKind, string> = {
  anthropic: 'https://api.anthropic.com/v1/messages',
  open_ai: 'https://api.openai.com/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  open_router: 'https://openrouter.ai/api/v1/chat/completions',
}

const ANTHROPIC_VERSION = '2023-06-01'
const ANTHROPIC_MAX_TOKENS = 4096

interface ProviderCall {
  url: string
  headers: Record<string, string>
  body: unknown
}

function anthropicCall(config: AiConfig, request: AiChatRequest, url: string): ProviderCall {
  return {
    url,
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: {
      model: config.model,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      stream: true,
      ...(request.systemPrompt ? { system: request.systemPrompt } : {}),
      messages: [{ role: 'user', content: request.message }],
    },
  }
}

/** OpenAI's chat-completions wire shape: also what OpenAI, Gemini and OpenRouter speak (ADR 0020's provider list). */
function openAiCompatibleCall(config: AiConfig, request: AiChatRequest, url: string): ProviderCall {
  const messages = request.systemPrompt
    ? [{ role: 'system', content: request.systemPrompt }, { role: 'user', content: request.message }]
    : [{ role: 'user', content: request.message }]
  return {
    url,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
    body: { model: config.model, stream: true, messages },
  }
}

function providerCall(config: AiConfig, request: AiChatRequest, url: string): ProviderCall {
  return config.provider === 'anthropic' ? anthropicCall(config, request, url) : openAiCompatibleCall(config, request, url)
}

/** One SSE event's `data:` lines, joined as the spec requires, decoded as JSON; a non-JSON or `[DONE]` payload is null. */
function parsedEventData(block: string): Record<string, unknown> | null {
  const lines = block.split('\n').filter((line) => line.startsWith('data:'))
  if (lines.length === 0) return null
  const data = lines.map((line) => line.slice(5).trimStart()).join('\n')
  if (data === '[DONE]') return null
  try {
    const parsed: unknown = JSON.parse(data)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Thrown by `sseEvents` when the provider's raw bytes, framing included, pass `maxBytes` before any event closes. */
export class StreamTooLarge extends Error {}

/**
 * Splits a decoded SSE byte stream into events on a blank line, carrying the remainder to the
 * next chunk. `\r\n` is normalized to `\n` first, so a provider that frames with CRLF (as the
 * SSE spec allows) still delimits correctly. Every byte read counts against `maxBytes`, not only
 * the bytes of an eventual text delta, so a provider cannot exhaust memory before producing one.
 */
async function* sseEvents(body: AsyncIterable<Uint8Array>, maxBytes: number): AsyncGenerator<Record<string, unknown>> {
  const decoder = new TextDecoder()
  let buffer = ''
  let total = 0
  for await (const chunk of body) {
    total += chunk.byteLength
    if (total > maxBytes) throw new StreamTooLarge()
    buffer += decoder.decode(chunk, { stream: true }).replaceAll('\r\n', '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const data = parsedEventData(buffer.slice(0, boundary))
      if (data) yield data
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf('\n\n')
    }
  }
}

/** Anthropic's `content_block_delta`/`message_stop`/`error` events, or an OpenAI-shaped `choices[0].delta.content`. */
function textDeltaOf(event: Record<string, unknown>): string | null {
  const anthropicDelta = event.delta as Record<string, unknown> | undefined
  if (event.type === 'content_block_delta' && anthropicDelta?.type === 'text_delta' && typeof anthropicDelta.text === 'string') {
    return anthropicDelta.text
  }
  const choices = event.choices as Array<Record<string, unknown>> | undefined
  const openAiDelta = choices?.[0]?.delta as Record<string, unknown> | undefined
  if (typeof openAiDelta?.content === 'string') return openAiDelta.content
  return null
}

function isDone(event: Record<string, unknown>): boolean {
  if (event.type === 'message_stop') return true
  const choices = event.choices as Array<Record<string, unknown>> | undefined
  return typeof choices?.[0]?.finish_reason === 'string'
}

function isProviderError(event: Record<string, unknown>): boolean {
  return event.type === 'error'
}

function tooLarge(): AiChatStreamEvent {
  return { kind: 'Error', message: 'the reply was too long and was cut off' }
}

function sanitizedProviderError(status: number): AiChatStreamEvent {
  if (status === 401 || status === 403) return { kind: 'Error', message: 'the configured provider credentials were refused' }
  if (status === 429) return { kind: 'Error', message: 'the configured provider is rate-limiting this server' }
  return { kind: 'Error', message: 'the configured provider is unavailable' }
}

function networkError(aborted: boolean): AiChatStreamEvent {
  return { kind: 'Error', message: aborted ? 'the provider took too long to answer' : 'the configured provider could not be reached' }
}

/**
 * Streams one chat turn. Never throws: a request or provider failure is reported as an `Error`
 * event, so the caller (already answering with SSE headers) can simply end the response after.
 * `log`, when given, is told only the provider kind and an HTTP status or generic failure kind —
 * never the message, the prompt or the key.
 */
function incomplete(): AiChatStreamEvent {
  return { kind: 'Error', message: 'the configured provider closed the connection early' }
}

export async function streamAiChat(
  config: AiConfig,
  request: AiChatRequest,
  onEvent: (event: AiChatStreamEvent) => void,
  options: AiChatOptions = {},
  externalSignal?: AbortSignal,
  log?: (message: string) => void,
): Promise<void> {
  // An already-aborted signal never fires its 'abort' event again, so it must be checked up
  // front: the turn was cancelled (or the connection already gone) before this ever started.
  if (externalSignal?.aborted) {
    onEvent(networkError(true))
    return
  }

  const limits = { ...DEFAULT_AI_CHAT_LIMITS, ...options.limits }
  const fetchImpl = options.fetchImpl ?? fetch
  const url = OFFICIAL_ENDPOINTS[config.provider]
  const call = providerCall(config, request, url)

  const controller = new AbortController()
  const forwardAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', forwardAbort, { once: true })
  const timeout = setTimeout(forwardAbort, limits.timeoutMs)

  let sawDone = false
  let sawText = false
  try {
    const response = await fetchImpl(call.url, {
      method: 'POST',
      headers: call.headers,
      body: JSON.stringify(call.body),
      signal: controller.signal,
      // Never follow a redirect: the destination is fixed (ADR 0020's four providers), and a
      // redirected request would carry the key to wherever the response pointed it.
      redirect: 'error',
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => undefined)
      log?.(`ai chat: ${config.provider} answered ${response.status}`)
      onEvent(sanitizedProviderError(response.status))
      return
    }
    for await (const event of sseEvents(response.body as unknown as AsyncIterable<Uint8Array>, limits.maxResponseBytes)) {
      if (isProviderError(event)) {
        log?.(`ai chat: ${config.provider} sent a stream error`)
        onEvent({ kind: 'Error', message: 'the configured provider reported an error' })
        return
      }
      const text = textDeltaOf(event)
      if (text) {
        sawText ||= text.trim().length > 0
        onEvent({ kind: 'TextDelta', text })
      }
      if (isDone(event)) {
        sawDone = true
        break
      }
    }
    onEvent(sawDone && sawText ? { kind: 'Done' } : incomplete())
  } catch (error) {
    if (error instanceof StreamTooLarge) {
      onEvent(tooLarge())
    } else {
      log?.(`ai chat: ${config.provider} request failed`)
      onEvent(networkError(controller.signal.aborted && error instanceof Error && error.name === 'AbortError'))
    }
  } finally {
    clearTimeout(timeout)
    externalSignal?.removeEventListener('abort', forwardAbort)
  }
}
