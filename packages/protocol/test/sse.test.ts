import { expect, it, vi } from 'vitest'
import { parseSseObject, readSseData, SseLimitError } from '../src/sse.ts'

const encoder = new TextEncoder()

function chunked(parts: string[], cancel = vi.fn()) {
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = parts.shift()
      if (next === undefined) controller.close()
      else controller.enqueue(encoder.encode(next))
    },
    cancel,
  })
}

async function collect(stream: AsyncIterable<string>): Promise<string[]> {
  const data: string[] = []
  for await (const event of stream) data.push(event)
  return data
}

it('reads CRLF, split fields and multiline frames without finishing an incomplete frame', async () => {
  const stream = chunked([': keep-alive\r\n\r\n', 'data: {"message":\r', '\ndata: "ok"}\r\n\r', '\ndata: discarded'])
  const messages = await collect(readSseData(stream, 256))
  expect(messages.map(parseSseObject)).toEqual([{ message: 'ok' }])
  expect(parseSseObject('not JSON')).toBeNull()
})

it('bounds bytes before waiting for a frame and cancels the source on early termination', async () => {
  const cancel = vi.fn()
  const stream = chunked(['data: first\n\n', 'ignored'], cancel)
  const frames = readSseData(stream, 256)
  await expect(frames.next()).resolves.toMatchObject({ value: 'first' })
  await frames.return(undefined)
  expect(cancel).toHaveBeenCalledOnce()
  const oversized = chunked(['x'.repeat(257)])
  await expect(collect(readSseData(oversized, 256))).rejects.toBeInstanceOf(SseLimitError)
})
