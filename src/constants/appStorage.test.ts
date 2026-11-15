import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_STORAGE_KEYS, getAppStorageItem } from './appStorage'

describe('getAppStorageItem', () => {
  let store: Record<string, string>

  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => store[key] ?? null),
    })
  })

  it('reads the Metis key', () => {
    store[APP_STORAGE_KEYS.viewMode] = 'editor-list'

    expect(getAppStorageItem('viewMode')).toBe('editor-list')
  })

  it('returns null when localStorage is restricted', () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => { throw new Error('SecurityError') }),
    })

    expect(getAppStorageItem('theme')).toBeNull()
  })
})
