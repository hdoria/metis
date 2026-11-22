import type * as Sentry from '@sentry/react'
import type { CaptureResult } from 'posthog-js'

// Note windows open at `/?window=note&path=…&vault=…&title=…`, and the Sentry and PostHog SDKs
// record the page URL on their own. Cutting the query and the fragment from every URL they
// send keeps the note path, the vault path and the note title out of the reports.

const BREADCRUMB_URL_KEYS = ['url', 'from', 'to'] as const

export function stripUrlQuery(value: string): string {
  return value.split(/[?#]/, 1)[0]
}

function stripRequestUrls(request: NonNullable<Sentry.ErrorEvent['request']>): void {
  if (request.url) request.url = stripUrlQuery(request.url)
  delete request.query_string
  for (const [key, value] of Object.entries(request.headers ?? {})) {
    if (key.toLowerCase() === 'referer' && typeof value === 'string') request.headers![key] = stripUrlQuery(value)
  }
}

export function stripSentryEventUrls(event: Sentry.ErrorEvent): void {
  if (event.request) stripRequestUrls(event.request)
  for (const breadcrumb of event.breadcrumbs ?? []) {
    const data = breadcrumb.data
    if (!data) continue
    for (const key of BREADCRUMB_URL_KEYS) {
      const value = Reflect.get(data, key)
      if (typeof value === 'string') Reflect.set(data, key, stripUrlQuery(value))
    }
  }
}

function isUrlProperty(key: string): boolean {
  const name = key.toLowerCase()
  return name.includes('url') || name.includes('referrer')
}

function stripUrlProperties(properties: Record<string, unknown> | undefined): void {
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (typeof value === 'string' && isUrlProperty(key)) properties![key] = stripUrlQuery(value)
  }
}

/** PostHog `before_send`: `$current_url`, `$referrer` and their `$initial_*` twins lose the query. */
export function stripPostHogEventUrls(event: CaptureResult | null): CaptureResult | null {
  if (!event) return event
  stripUrlProperties(event.properties)
  stripUrlProperties(event.$set)
  stripUrlProperties(event.$set_once)
  return event
}
