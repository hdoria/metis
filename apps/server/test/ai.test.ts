import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ROUTES } from '../../../packages/protocol/src/index.ts'
import { streamAiChat } from '../src/ai.ts'
import { ChangeEmitter } from '../src/changeEmitter.ts'
import { loadConfig } from '../src/config.ts'
import { closeVaultServer, createVaultServer } from '../src/server.ts'
import { LocalDiskStore } from '../src/store.ts'
import { bearer, NOTE_VIEWER, OWNER_TICKET, TOKEN } from './accessHelpers.ts'
import { createFixture, type Fixture } from './helpers.ts'

const model = { provider: 'open_ai', model: 'fixture-model', apiKey: 'fixture-secret' } as const
const providerFetch = vi.fn<typeof fetch>()
let fixture: Fixture
let server: Server
let base: string

beforeEach(async () => {
  providerFetch.mockReset()
  fixture = await createFixture()
  server = await createVaultServer({
    vault: await fixture.openVault({ fetchIntervalMs: 0 }),
    store: new LocalDiskStore(join(fixture.root, 'state')),
    token: TOKEN,
    maxBodyBytes: 2_000_000,
    collab: false,
    changes: new ChangeEmitter(),
    ai: model,
    aiFetch: providerFetch,
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterEach(async () => {
  await closeVaultServer(server)
  await fixture.cleanup()
})

function chat(credential: string, body: object = { message: 'What was decided?' }): Promise<Response> {
  return fetch(`${base}${ROUTES.aiChat}`, {
    method: 'POST',
    headers: { ...bearer(credential), 'content-type': 'application/json' },
    body: JSON.stringify({ provider: model.provider, model: model.model, ...body }),
  })
}

it('exposes only provider and model to the server-token holder and excludes access tickets', async () => {
  const capabilities = (credential: string) => fetch(`${base}${ROUTES.aiCapabilities}`, { headers: bearer(credential) }).then(r => r.json())
  expect(await capabilities(TOKEN)).toEqual({ available: true, provider: model.provider, model: model.model })
  for (const ticket of [OWNER_TICKET(), NOTE_VIEWER()]) {
    expect(await capabilities(ticket)).toEqual({ available: false })
    expect((await chat(ticket)).status).toBe(404)
  }
  expect(providerFetch).not.toHaveBeenCalled()
})

it('streams text using only the configured provider and server credentials', async () => {
  providerFetch.mockResolvedValue(new Response([
    'data: {"choices":[{"delta":{"content":"See [[Plan]]."}}]}',
    'data: {"choices":[{"finish_reason":"stop"}]}',
    '',
  ].join('\r\n\r\n')))
  const response = await chat(TOKEN, { message: 'What was decided?', systemPrompt: 'Use this note.' })
  expect(response.headers.get('content-type')).toContain('text/event-stream')
  const output = await response.text()
  expect(output).toContain('"text":"See [[Plan]]."')
  expect(output).toContain('"kind":"Done"')
  expect(output).not.toContain(model.apiKey)
  const [url, init] = providerFetch.mock.calls[0]
  expect(url).toBe('https://api.openai.com/v1/chat/completions')
  expect(init).toMatchObject({ redirect: 'error', headers: { authorization: `Bearer ${model.apiKey}` } })
  expect(JSON.parse(String(init?.body))).toEqual({
    model: model.model,
    stream: true,
    messages: [{ role: 'system', content: 'Use this note.' }, { role: 'user', content: 'What was decided?' }],
  })
})

it('rejects a large request before calling the provider and reports incomplete and empty replies', async () => {
  expect((await chat(TOKEN, { model: 'older-model', message: 'Hello' })).status).toBe(412)
  expect((await chat(TOKEN, { message: 'x'.repeat(120_001) })).status).toBe(400)
  expect(providerFetch).not.toHaveBeenCalled()
  providerFetch.mockResolvedValueOnce(new Response('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n'))
  providerFetch.mockResolvedValueOnce(new Response('data: {"choices":[{"finish_reason":"stop"}]}\n\n'))
  for (let index = 0; index < 2; index += 1) {
    const output = await (await chat(TOKEN)).text()
    expect(output).toContain('"kind":"Error"')
    expect(output).not.toContain('"kind":"Done"')
  }
})

it('leaves AI disabled unless the operator set all three values', () => {
  const env = { METIS_SERVER_TOKEN: TOKEN, METIS_VAULT_REMOTE_URL: '/fixture/vault.git' }
  expect(loadConfig(env).ai).toBeNull()
  expect(() => loadConfig({ ...env, METIS_AI_PROVIDER: 'open_ai' })).toThrow(/must all be set/)
  expect(loadConfig({ ...env, METIS_AI_PROVIDER: model.provider, METIS_AI_MODEL: model.model, METIS_AI_API_KEY: model.apiKey }).ai).toEqual(model)
})

it('relays Anthropic text and cancels cleanly before contacting a provider if already aborted', async () => {
  const turn = { provider: 'anthropic', model: 'fixture-model', message: 'Question' } as const
  const config = { ...model, provider: turn.provider }
  const onEvent = vi.fn()
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response([
    'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Answer"}}',
    'data: {"type":"message_stop"}',
    '',
  ].join('\n\n')))
  await streamAiChat({ config, turn, onEvent, signal: AbortSignal.abort(), fetchImpl })
  expect(fetchImpl).not.toHaveBeenCalled()
  onEvent.mockClear()
  await streamAiChat({ config, turn, onEvent, fetchImpl })
  expect(fetchImpl.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/messages')
  expect(onEvent.mock.calls.flat()).toEqual([{ kind: 'TextDelta', text: 'Answer' }, { kind: 'Done' }])
})
