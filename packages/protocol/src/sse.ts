export class SseLimitError extends Error {}

function frameData(frame: string): string | null {
  const lines = frame.split('\n').filter((line) => line.startsWith('data:'))
  return lines.length ? lines.map((line) => line.slice(5).replace(/^ /, '')).join('\n') : null
}

/** Reads data frames across network chunk boundaries and cancels on early exit. */
export async function* readSseData(body: ReadableStream<Uint8Array>, maxBytes: number): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let bytes = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return
      bytes += value.byteLength
      if (bytes > maxBytes) throw new SseLimitError('response limit exceeded')
      const frames = (pending + decoder.decode(value, { stream: true })).replaceAll('\r\n', '\n').split('\n\n')
      pending = frames.pop() ?? ''
      for (const frame of frames) {
        const data = frameData(frame)
        if (data !== null) yield data
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export function parseSseObject(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data)
    return value instanceof Object ? value as Record<string, unknown> : null
  } catch {
    return null
  }
}
