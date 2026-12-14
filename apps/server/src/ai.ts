import type { AiChatRequest, AiChatStreamEvent, AiProviderKind } from '../../../packages/protocol/src/index.ts'
import { readSseData, SseLimitError } from '../../../packages/protocol/src/sse.ts'
import { aiProviderEvent } from './aiProviderEvents.ts'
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

function invalidRequest(message: string): VaultError {
  return new VaultError(400, 'invalid_request', message)
}

/** The route has checked the JSON field types before these limits are evaluated. */
export function validateAiChatRequest(turn: AiChatRequest, limits: AiChatLimits): void {
  if (turn.message.trim() === '') throw invalidRequest('message is required')
  if (turn.message.length > limits.maxMessageChars) {
    throw invalidRequest(`message must be at most ${limits.maxMessageChars} characters`)
  }
  if ((turn.systemPrompt?.length ?? 0) > limits.maxSystemPromptChars) {
    throw invalidRequest(`systemPrompt must be at most ${limits.maxSystemPromptChars} characters`)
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

type EmitAiEvent = (event: AiChatStreamEvent) => void

interface AiChatStreamOptions {
  config: AiConfig
  turn: AiChatRequest
  onEvent: EmitAiEvent
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  log?: (message: string) => void
}

function incomplete(): AiChatStreamEvent {
  return { kind: 'Error', message: 'the configured provider did not complete a reply' }
}

const RESPONSE_ERRORS = new Map([
  [401, 'the configured provider credentials were refused'],
  [403, 'the configured provider credentials were refused'],
  [429, 'the configured provider is rate-limiting this server'],
])

async function forwardReply(body: ReadableStream<Uint8Array>, emit: EmitAiEvent): Promise<void> {
  let answered = false
  for await (const data of readSseData(body, DEFAULT_AI_CHAT_LIMITS.maxResponseBytes)) {
    const event = aiProviderEvent(data)
    if (!event) continue
    if (event.kind === 'TextDelta') {
      answered ||= event.text.trim().length > 0
      emit({ kind: 'TextDelta', text: event.text })
      if (!('completesTurn' in event)) continue
    }
    emit(event.kind === 'Error' ? event : finishedReply(answered))
    return
  }
  emit(incomplete())
}

function finishedReply(answered: boolean): AiChatStreamEvent {
  return answered
    ? { kind: 'Done' }
    : { kind: 'Error', message: 'the configured provider returned an empty reply' }
}

function turnSignal(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(DEFAULT_AI_CHAT_LIMITS.timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

function streamFailure(error: unknown, signal: AbortSignal): AiChatStreamEvent {
  if (error instanceof SseLimitError) return { kind: 'Error', message: 'the provider reply exceeded the response limit' }
  if (signal.aborted) return { kind: 'Error', message: 'the provider took too long to answer' }
  return { kind: 'Error', message: 'the configured provider could not be reached' }
}

async function providerResponse(options: AiChatStreamOptions, signal: AbortSignal): Promise<Response> {
  const { config, turn, fetchImpl = fetch } = options
  const call = providerCall(config, turn, OFFICIAL_ENDPOINTS[config.provider])
  return fetchImpl(call.url, {
    method: 'POST',
    headers: call.headers,
    body: JSON.stringify(call.body),
    signal,
    redirect: 'error',
  })
}

async function rejectProviderResponse(response: Response, options: AiChatStreamOptions): Promise<void> {
  await response.body?.cancel().catch(() => undefined)
  options.log?.(`ai chat: ${options.config.provider} answered ${response.status}`)
  options.onEvent({ kind: 'Error', message: RESPONSE_ERRORS.get(response.status) ?? 'the configured provider is unavailable' })
}

export async function streamAiChat(options: AiChatStreamOptions): Promise<void> {
  const signal = turnSignal(options.signal)
  try {
    signal.throwIfAborted()
    const response = await providerResponse(options, signal)
    if (!response.ok) return await rejectProviderResponse(response, options)
    if (!response.body) return options.onEvent(incomplete())
    await forwardReply(response.body, options.onEvent)
  } catch (error) {
    options.log?.(`ai chat: ${options.config.provider} request failed`)
    options.onEvent(streamFailure(error, signal))
  }
}
