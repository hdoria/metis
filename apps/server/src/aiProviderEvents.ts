import type { AiChatStreamEvent } from '../../../packages/protocol/src/index.ts'
import { parseSseObject } from '../../../packages/protocol/src/sse.ts'

type ProviderEvent = AiChatStreamEvent | { kind: 'TextDelta'; text: string; completesTurn: true }

function firstChoice(event: Record<string, unknown>): Record<string, unknown> | undefined {
  return (event.choices as Array<Record<string, unknown>> | undefined)?.[0]
}

function providerFailure(): AiChatStreamEvent {
  return { kind: 'Error', message: 'the configured provider reported an error' }
}

function anthropicDelta(event: Record<string, unknown>): AiChatStreamEvent | null {
  const delta = event.delta as Record<string, unknown> | undefined
  if (delta?.type !== 'text_delta') return null
  return textDelta(delta.text)
}

function textDelta(text: unknown): AiChatStreamEvent | null {
  return typeof text === 'string' ? { kind: 'TextDelta', text } : null
}

export function aiProviderEvent(data: string): ProviderEvent | null {
  if (data === '[DONE]') return { kind: 'Done' }
  const event = parseSseObject(data)
  if (!event) return null
  if (event.type === 'error' || event.error) return providerFailure()
  if (event.type === 'message_stop') return { kind: 'Done' }
  if (event.type === 'content_block_delta') return anthropicDelta(event)
  return completionEvent(firstChoice(event))
}

function completionEvent(choice?: Record<string, unknown>): ProviderEvent | null {
  if (!choice) return null
  if (choice.finish_reason === 'error') return providerFailure()
  const delta = choice.delta as Record<string, unknown> | undefined
  const text = delta?.content
  if (typeof choice.finish_reason !== 'string') return textDelta(text)
  return typeof text === 'string'
    ? { kind: 'TextDelta', text, completesTurn: true }
    : { kind: 'Done' }
}
