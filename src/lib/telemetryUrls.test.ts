import type * as Sentry from '@sentry/react'
import type { CaptureResult } from 'posthog-js'
import { describe, expect, it } from 'vitest'
import { stripPostHogEventUrls, stripSentryEventUrls, stripUrlQuery } from './telemetryUrls'

const NOTE_WINDOW = 'tauri://localhost/?window=note&path=%2FUsers%2Fsumi%2FAcervo%2Fprojeto-lins.md&vault=%2FUsers%2Fsumi%2FAcervo&title=Projeto%20Lins'

describe('stripUrlQuery', () => {
  it('drops the query and the fragment', () => {
    expect(stripUrlQuery(NOTE_WINDOW)).toBe('tauri://localhost/')
    expect(stripUrlQuery('http://localhost:5173/#nota-secreta')).toBe('http://localhost:5173/')
    expect(stripUrlQuery('/?path=x')).toBe('/')
  })

  it('keeps a URL without query as it is', () => {
    expect(stripUrlQuery('tauri://localhost/')).toBe('tauri://localhost/')
  })
})

describe('stripSentryEventUrls', () => {
  it('removes the note window query from the request and the breadcrumbs', () => {
    const event = {
      request: { url: NOTE_WINDOW, query_string: 'window=note&path=x', headers: { Referer: NOTE_WINDOW, 'User-Agent': 'Metis' } },
      breadcrumbs: [
        { category: 'navigation', data: { from: NOTE_WINDOW, to: 'tauri://localhost/?window=note&title=Outra' } },
        { category: 'fetch', data: { url: 'ipc://localhost/read_note?path=%2FUsers%2Fsumi', method: 'POST' } },
        { category: 'console', message: 'sem dados' },
      ],
    } as unknown as Sentry.ErrorEvent

    stripSentryEventUrls(event)

    expect(event.request).toEqual({ url: 'tauri://localhost/', headers: { Referer: 'tauri://localhost/', 'User-Agent': 'Metis' } })
    expect(event.breadcrumbs![0].data).toEqual({ from: 'tauri://localhost/', to: 'tauri://localhost/' })
    expect(event.breadcrumbs![1].data).toEqual({ url: 'ipc://localhost/read_note', method: 'POST' })
    expect(JSON.stringify(event)).not.toMatch(/sumi|Lins|Outra/)
  })
})

describe('stripPostHogEventUrls', () => {
  it('removes the query from URL properties, including person properties', () => {
    const event = {
      uuid: '1',
      event: 'note_created',
      properties: { $current_url: NOTE_WINDOW, $referrer: NOTE_WINDOW, $pathname: '/', $screen_width: 1440, source: 'inbox' },
      $set: { $current_url: NOTE_WINDOW },
      $set_once: { $initial_current_url: NOTE_WINDOW, $initial_referrer: '$direct' },
    } as unknown as CaptureResult

    const result = stripPostHogEventUrls(event)!

    expect(result.properties).toEqual({ $current_url: 'tauri://localhost/', $referrer: 'tauri://localhost/', $pathname: '/', $screen_width: 1440, source: 'inbox' })
    expect(result.$set).toEqual({ $current_url: 'tauri://localhost/' })
    expect(result.$set_once).toEqual({ $initial_current_url: 'tauri://localhost/', $initial_referrer: '$direct' })
    expect(JSON.stringify(result)).not.toMatch(/sumi|Lins/)
  })

  it('passes a dropped event through', () => {
    expect(stripPostHogEventUrls(null)).toBeNull()
  })
})
